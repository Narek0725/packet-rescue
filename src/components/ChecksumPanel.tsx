import { useEffect, useRef, useState } from 'react';
import type { ChecksumMatch } from '../engine/checksums';
import type { CrcWorkerRequest, CrcWorkerResponse } from '../engine/crc.worker';

interface ChecksumPanelProps {
  frames: Uint8Array[];
  activeMatch: ChecksumMatch | null;
  onSelectMatch: (match: ChecksumMatch | null) => void;
  onScanSettled?: (settled: boolean) => void;
  onMatchesChange?: (matches: ChecksumMatch[]) => void;
}

const CONFIDENCE_STYLES: Record<ChecksumMatch['confidence'], string> = {
  high: 'bg-emerald-500/10 text-emerald-800 border border-emerald-500/25',
  medium: 'bg-amber-500/10 text-amber-800 border border-amber-500/25',
  low: 'bg-stone-100 text-stone-500 border border-stone-200',
};

const matchKey = (m: ChecksumMatch) => `${m.algoId}:${m.endian}:${m.sliceStart}:${m.outOffset}`;

const CHECKSUM_SCAN_DEBOUNCE_MS = 280;

function framesSignature(frames: Uint8Array[]): string {
  return frames.map((frame) => Array.from(frame).join(',')).join('|');
}

export function ChecksumPanel({
  frames,
  activeMatch,
  onSelectMatch,
  onScanSettled,
  onMatchesChange,
}: ChecksumPanelProps) {
  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);
  const onSelectRef = useRef(onSelectMatch);
  const activeMatchRef = useRef(activeMatch);
  const lastScannedSignatureRef = useRef<string>('');

  const [scanning, setScanning] = useState(false);
  const [matches, setMatches] = useState<ChecksumMatch[]>([]);
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [scannedSignature, setScannedSignature] = useState('');
  const [cancelledSignature, setCancelledSignature] = useState<string | null>(null);
  const [scanNonce, setScanNonce] = useState(0);
  const onScanSettledRef = useRef(onScanSettled);
  const onMatchesChangeRef = useRef(onMatchesChange);

  const canScan = frames.length >= 2;
  const signature = framesSignature(frames);
  const cancelled = cancelledSignature === signature;
  const resultsAreCurrent = canScan && scannedSignature === signature;
  const visibleMatches = resultsAreCurrent ? matches : [];

  useEffect(() => {
    onSelectRef.current = onSelectMatch;
  }, [onSelectMatch]);

  useEffect(() => {
    onScanSettledRef.current = onScanSettled;
  }, [onScanSettled]);

  useEffect(() => {
    onMatchesChangeRef.current = onMatchesChange;
  }, [onMatchesChange]);

  useEffect(() => {
    activeMatchRef.current = activeMatch;
  }, [activeMatch]);

  useEffect(() => {
    const worker = new Worker(new URL('../engine/crc.worker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<CrcWorkerResponse>) => {
      if (event.data.requestId !== requestIdRef.current) return;
      setMatches(event.data.matches);
      setDurationMs(event.data.durationMs);
      setScannedSignature(lastScannedSignatureRef.current);
      setScanning(false);
      setCancelledSignature(null);
      onMatchesChangeRef.current?.(event.data.matches);
      onScanSettledRef.current?.(true);

      const current = activeMatchRef.current;
      const preserved =
        current && event.data.matches.find((match) => matchKey(match) === matchKey(current));
      onSelectRef.current(preserved ?? event.data.matches[0] ?? null);
    };

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!canScan) {
      requestIdRef.current += 1;
      lastScannedSignatureRef.current = '';
      onSelectRef.current(null);
      onMatchesChangeRef.current?.([]);
      onScanSettledRef.current?.(true);
      return;
    }

    if (signature === lastScannedSignatureRef.current) return;

    // Drop the previous capture's checksum immediately so findings cannot linger.
    onScanSettledRef.current?.(false);
    onSelectRef.current(null);
    onMatchesChangeRef.current?.([]);

    const handle = window.setTimeout(() => {
      const worker = workerRef.current;
      if (!worker) {
        window.setTimeout(() => setScanNonce((value) => value + 1), 40);
        return;
      }
      if (signature === lastScannedSignatureRef.current) return;

      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;
      lastScannedSignatureRef.current = signature;
      setScanning(true);

      const payload: CrcWorkerRequest = { requestId, frames };
      worker.postMessage(payload);
    }, CHECKSUM_SCAN_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(handle);
    };
  }, [canScan, frames, signature, scanNonce]);

  const handleCancel = () => {
    requestIdRef.current += 1;
    lastScannedSignatureRef.current = signature;
    setScanning(false);
    setCancelledSignature(signature);
    setMatches([]);
    setDurationMs(null);
    setScannedSignature(signature);
    onSelectRef.current(null);
    onMatchesChangeRef.current?.([]);
    onScanSettledRef.current?.(true);
  };

  const handleRescan = () => {
    lastScannedSignatureRef.current = '';
    setCancelledSignature(null);
    setScannedSignature('');
    setScanNonce((value) => value + 1);
    onMatchesChangeRef.current?.([]);
    onScanSettledRef.current?.(false);
  };

  const handleCopy = async (match: ChecksumMatch) => {
    const key = matchKey(match);
    const rule = JSON.stringify(
      {
        algo: match.algoId,
        endian: match.endian === 'NA' ? undefined : match.endian,
        sliceStart: match.sliceStart,
        sliceEnd: match.sliceEnd,
        outOffset: match.outOffset,
      },
      null,
      2,
    );
    try {
      await navigator.clipboard.writeText(rule);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      setCopiedKey(null);
    }
  };

  return (
    <section id="checksum" className="panel checksum-panel panel-delay-2 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="coach-kicker">Step 4 · Find the checksum</p>
          <h2 className="text-base font-medium tracking-tight">
            Checksum finder
          </h2>
          <p className="text-xs wb-muted">
            A checksum is a safety number at the end of a message. This solver tries XOR, sums, and
            14 CRC presets across every aligned frame, in a background worker.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`scan-pill text-xs font-mono px-2.5 py-1 rounded-full border ${
              scanning || (canScan && !resultsAreCurrent && !cancelled) ? 'is-scanning' : ''
            }`}
          >
            {!canScan
              ? 'Need ≥ 2 frames'
              : cancelled
                ? 'Scan cancelled'
                : scanning || !resultsAreCurrent
                  ? 'Scanning checksums…'
                  : durationMs !== null
                    ? `${visibleMatches.length} match${visibleMatches.length === 1 ? '' : 'es'} · ${durationMs.toFixed(2)} ms`
                    : 'Need ≥ 2 frames'}
          </span>
          {(scanning || (canScan && !resultsAreCurrent && !cancelled)) && (
            <button
              type="button"
              onClick={handleCancel}
              className="wb-btn"
            >
              Cancel
            </button>
          )}
          {cancelled && (
            <button
              type="button"
              onClick={handleRescan}
              className="wb-btn"
            >
              Scan again
            </button>
          )}
        </div>
      </div>

      {cancelled && (
        <p className="wb-alert wb-alert-info">
          Checksum scan cancelled. Scan again when you want Packet Rescue to retry the built-in formulas.
        </p>
      )}

      {resultsAreCurrent && !scanning && !cancelled && visibleMatches.length === 0 && durationMs !== null && (
        <p className="wb-alert wb-alert-info">
          No built-in checksum matched every aligned frame. Check for a custom CRC, a non-trailing
          byte, or a damaged frame.
        </p>
      )}

      {visibleMatches.length > 0 && (
        <div className="space-y-2">
          {visibleMatches.map((match) => {
            const key = matchKey(match);
            const isSelected = activeMatch !== null && matchKey(activeMatch) === key;
            const outLabel =
              match.widthBytes === 1
                ? `[${match.outOffset}]`
                : `[${match.outOffset}..${match.outOffset + match.widthBytes - 1}]`;

            return (
              <div
                key={key}
                className={`checksum-match panel flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border px-3 py-2.5 ${
                  isSelected ? 'is-selected' : ''
                }`}
                style={{ animationDelay: `${visibleMatches.indexOf(match) * 70}ms` }}
              >
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-semibold">
                    {match.name}
                    {match.endian !== 'NA' ? ` (${match.endian})` : ''}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full ${CONFIDENCE_STYLES[match.confidence]}`}>
                    {match.confidence} · {match.distinctValues}/{match.frameCount} distinct
                  </span>
                  <span className="font-mono wb-muted">
                    input [{match.sliceStart}..{match.sliceEnd - 1}] → output {outLabel}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onSelectMatch(match)}
                    className={`wb-btn ${isSelected ? 'wb-btn-primary' : ''}`}
                  >
                    {isSelected ? 'Highlighted' : 'Highlight'}
                  </button>
                  <button
                    onClick={() => handleCopy(match)}
                    className="wb-btn"
                  >
                    {copiedKey === key ? 'Copied' : 'Copy JSON'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
