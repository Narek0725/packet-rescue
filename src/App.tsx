import { type ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import type { Packet } from './transports/types';
import { packetsFromSample, RECORDED_LED_LOG, SAMPLES } from './transports/sampleReplay';
import { analyzeDiff } from './engine/diff';
import type { ByteRole } from './engine/diff';
import { decodeSlice, formatNumber } from './engine/inspector';
import type { ByteSpan } from './engine/inspector';
import { parseHexLines } from './engine/importText';
import { appendPacketCapped, LIVE_CAPTURE_PACKET_CAP } from './engine/captureBuffer';
import {
  hexLinesFromPackets,
  packetsFromSession,
  parseSavedSession,
  serializeSession,
} from './engine/session';
import { ByteCoach } from './components/ByteCoach';
import { ChecksumPanel } from './components/ChecksumPanel';
import { DecodeStage } from './components/DecodeStage';
import { DecodeVerdict } from './components/DecodeVerdict';
import { GadgetProof } from './components/GadgetProof';
import { Faq } from './components/Faq';
import { FindingsPanel } from './components/FindingsPanel';
import { Hero } from './components/Hero';
import { HowItWorks } from './components/HowItWorks';
import { ImpactStrip } from './components/ImpactStrip';
import { PacketTheater } from './components/PacketTheater';
import { SpecRail } from './components/SpecRail';
import type { TheaterBeat } from './engine/theater';
import { LiveCapturePanel, type LiveCaptureState } from './components/LiveCapturePanel';
import { RemoteBuilder } from './components/RemoteBuilder';
import { SampleCards } from './components/SampleCards';
import { Toast } from './components/Toast';
import { WorkbenchRail } from './components/WorkbenchRail';
import type { ChecksumMatch } from './engine/checksums';
import { buildProtocolFindings, formatLabNotes } from './engine/findings';
import { formatHexBytes } from './engine/hex';
import { resolveSampleRequest } from './engine/sampleUrl';

const ROLE_STYLES: Record<ByteRole, { label: string; cell: string; badge: string }> = {
  static: {
    label: 'Same both times',
    cell: 'text-slate-500 border-slate-800/70 bg-slate-900/30',
    badge: 'bg-slate-800 text-slate-400',
  },
  changed: {
    label: 'Changed · likely the value',
    cell: 'text-amber-200 border-amber-500/50 bg-amber-500/15 font-semibold',
    badge: 'bg-amber-500/20 text-amber-300 border border-amber-500/40',
  },
  counter: {
    label: 'Counter · goes up each message',
    cell: 'text-cyan-200 border-cyan-500/50 border-dashed bg-cyan-500/10',
    badge: 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40',
  },
  tail: {
    label: 'Tail · usually the checksum',
    cell: 'text-violet-200 border-violet-500/50 bg-violet-500/15 font-semibold',
    badge: 'bg-violet-500/20 text-violet-300 border border-violet-500/40',
  },
};

const toHex = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');
const toBin = (n: number) => n.toString(2).padStart(8, '0');
const sliceHex = (bytes: Uint8Array) => Array.from(bytes).map(toHex).join(' ');

function getUniqueSlices(packets: Packet[], start: number, span: ByteSpan): Uint8Array[] {
  const seen = new Set<string>();
  const out: Uint8Array[] = [];
  for (const pkt of packets) {
    if (start + span > pkt.bytes.length) continue;
    const slice = pkt.bytes.slice(start, start + span);
    const key = Array.from(slice).map(toHex).join('');
    if (!seen.has(key)) {
      seen.add(key);
      out.push(slice);
    }
  }
  return out;
}

function parseNumericInput(raw: string, fallback: number): { value: number; valid: boolean } {
  if (raw.trim() === '') return { value: fallback, valid: true };
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return { value: fallback, valid: false };
  return { value: parsed, valid: true };
}

function readSampleRequestFromUrl() {
  if (typeof window === 'undefined') {
    return { id: SAMPLES[0].id, unknown: null as string | null };
  }
  const requested = new URLSearchParams(window.location.search).get('sample');
  return resolveSampleRequest(
    requested,
    SAMPLES.map((sample) => sample.id),
    SAMPLES[0].id,
  );
}

function writeSampleIdToUrl(sampleId: string): void {
  const url = new URL(window.location.href);
  url.searchParams.set('sample', sampleId);
  window.history.replaceState({}, '', url);
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function PacketTicker({ frames }: { frames: string[] }) {
  if (frames.length === 0) return null;
  const loop = [...frames, ...frames];
  return (
    <div className="packet-ticker hidden sm:block" aria-hidden="true">
      <div className="packet-ticker-track">
        {loop.map((frame, index) => (
          <span
            key={`${frame}-${index}`}
            className="font-mono text-[11px] text-slate-500 px-2 py-1 rounded-full border border-slate-200 bg-white/80"
          >
            {frame}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const initialSampleRequest = readSampleRequestFromUrl();
  const [sourceMode, setSourceMode] = useState<'sample' | 'custom' | 'live'>('sample');
  const [sampleId, setSampleId] = useState(initialSampleRequest.id);
  const [unknownSample, setUnknownSample] = useState<string | null>(initialSampleRequest.unknown);
  const [checksumSettled, setChecksumSettled] = useState(false);
  const [copiedNotes, setCopiedNotes] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [capturedPackets, setCapturedPackets] = useState<Packet[]>([]);
  const [liveLabelA, setLiveLabelA] = useState('Live A');
  const [liveLabelB, setLiveLabelB] = useState('Live B');
  const [liveConfig, setLiveConfig] = useState<LiveCaptureState | undefined>(undefined);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [storyStep, setStoryStep] = useState<1 | 2 | 3>(1);
  const [theaterBeat, setTheaterBeat] = useState<TheaterBeat>(0);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [hoveredOffset, setHoveredOffset] = useState<number | null>(null);
  const sessionFileRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [selectedOffset, setSelectedOffset] = useState<number | null>(null);
  const [seenCaptureIdentity, setSeenCaptureIdentity] = useState('');
  const [recordedLogActive, setRecordedLogActive] = useState(false);
  const [activeChecksum, setActiveChecksum] = useState<ChecksumMatch | null>(null);
  const [span, setSpan] = useState<ByteSpan>(1);
  const [scaleInput, setScaleInput] = useState('1');
  const [offsetInput, setOffsetInput] = useState('0');
  const [unitInput, setUnitInput] = useState('');

  const [rawA, setRawA] = useState('AA 03 00 00 55 FC\nAA 03 00 00 55 FC');
  const [rawB, setRawB] = useState('AA 03 80 00 55 7C\nAA 03 FF 00 55 03');
  const importErrorsA = useMemo(
    () => (sourceMode === 'custom' ? parseHexLines(rawA).errors : []),
    [rawA, sourceMode],
  );
  const importErrorsB = useMemo(
    () => (sourceMode === 'custom' ? parseHexLines(rawB).errors : []),
    [rawB, sourceMode],
  );

  const activeSample = useMemo(
    () => SAMPLES.find((s) => s.id === sampleId) ?? SAMPLES[0],
    [sampleId],
  );

  const samplePackets = useMemo(() => packetsFromSample(activeSample), [activeSample]);
  const packets = sourceMode === 'sample' ? samplePackets : capturedPackets;

  const packetsFromHexText = (textA: string, textB: string): Packet[] => {
    const parsedA = parseHexLines(textA);
    const parsedB = parseHexLines(textB);
    const baseTs = performance.now();
    let seq = 0;
    return [
      ...parsedA.frames.map((bytes) => ({
        id: `custom-A-${seq++}`,
        ts: baseTs + seq * 10,
        dir: 'rx' as const,
        bytes,
        label: 'A' as const,
      })),
      ...parsedB.frames.map((bytes) => ({
        id: `custom-B-${seq++}`,
        ts: baseTs + seq * 10,
        dir: 'rx' as const,
        bytes,
        label: 'B' as const,
      })),
    ];
  };

  const handleAnalyzeCustom = () => {
    setRecordedLogActive(false);
    setSelectedOffset(null);
    setCapturedPackets(packetsFromHexText(rawA, rawB));
  };

  const loadRecordedGadgetLog = () => {
    setSourceMode('custom');
    setRecordedLogActive(true);
    setRawA(RECORDED_LED_LOG.rawA);
    setRawB(RECORDED_LED_LOG.rawB);
    setSelectedOffset(null);
    setCapturedPackets(packetsFromHexText(RECORDED_LED_LOG.rawA, RECORDED_LED_LOG.rawB));
  };

  const handleFileUpload = async (
    event: ChangeEvent<HTMLInputElement>,
    target: 'A' | 'B',
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    if (target === 'A') {
      setRawA(text);
    } else {
      setRawB(text);
    }
    event.target.value = '';
  };

  const handleSaveSession = () => {
    const session = serializeSession({
      sourceMode,
      sampleId,
      liveLabelA,
      liveLabelB,
      rawA,
      rawB,
      packets,
    });
    const blob = new Blob([JSON.stringify(session, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'packet-rescue-session.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setSessionError(null);
    showToast('Session saved');
  };

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 1800);
  };

  const handleLoadSession = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      const parsedJson: unknown = JSON.parse(await file.text());
      const parsed = parseSavedSession(parsedJson);
      if (!parsed.session) {
        setSessionError(parsed.error ?? 'Could not read session file.');
        return;
      }

      const restored = packetsFromSession(parsed.session);
      setCapturedPackets(restored);
      setLiveLabelA(parsed.session.liveLabelA);
      setLiveLabelB(parsed.session.liveLabelB);
      setRawA(parsed.session.rawA || hexLinesFromPackets(restored, 'A'));
      setRawB(parsed.session.rawB || hexLinesFromPackets(restored, 'B'));
      setSampleId(parsed.session.sampleId || SAMPLES[0].id);
      setSelectedOffset(null);
      setSessionError(null);

      // Sample mode derives packets from the built-in replay, so restore captured
      // work into Paste/Import unless the file was saved from a live capture.
      setSourceMode(parsed.session.sourceMode === 'live' ? 'live' : 'custom');
      showToast('Session loaded');
    } catch {
      setSessionError('Session file is not valid JSON.');
    }
  };

  const report = useMemo(() => analyzeDiff(packets), [packets]);
  const findings = useMemo(
    () => buildProtocolFindings(report, activeChecksum),
    [report, activeChecksum],
  );
  const alignedFrames = useMemo(
    () => (report ? [...report.packetsA, ...report.packetsB].map((p) => p.bytes) : []),
    [report],
  );

  const effectiveSpan: ByteSpan = useMemo(() => {
    if (!report || selectedOffset === null) return span;
    if (selectedOffset + span <= report.frameLength) return span;
    if (selectedOffset + 2 <= report.frameLength) return 2;
    return 1;
  }, [report, selectedOffset, span]);

  const selectedCol =
    report && selectedOffset !== null ? report.columns[selectedOffset] ?? null : null;

  const scaleState = useMemo(() => parseNumericInput(scaleInput, 1), [scaleInput]);
  const offsetState = useMemo(() => parseNumericInput(offsetInput, 0), [offsetInput]);
  const showScaled = scaleState.value !== 1 || offsetState.value !== 0;
  const trimmedUnit = unitInput.trim();

  const slicesA = useMemo(() => {
    if (!report || selectedOffset === null) return [];
    return getUniqueSlices(report.packetsA, selectedOffset, effectiveSpan);
  }, [report, selectedOffset, effectiveSpan]);

  const slicesB = useMemo(() => {
    if (!report || selectedOffset === null) return [];
    return getUniqueSlices(report.packetsB, selectedOffset, effectiveSpan);
  }, [report, selectedOffset, effectiveSpan]);

  const isInSelection = (index: number) =>
    selectedOffset !== null && index >= selectedOffset && index < selectedOffset + effectiveSpan;

  const isInChecksumInput = (index: number) =>
    activeChecksum !== null &&
    index >= activeChecksum.sliceStart &&
    index < activeChecksum.sliceEnd;

  const isInChecksumOutput = (index: number) =>
    activeChecksum !== null &&
    index >= activeChecksum.outOffset &&
    index < activeChecksum.outOffset + activeChecksum.widthBytes;

  const selectedUniqueRoles: ByteRole[] = useMemo(() => {
    if (!report || selectedOffset === null) return [];
    const seen = new Set<ByteRole>();
    for (let i = selectedOffset; i < selectedOffset + effectiveSpan; i++) {
      const col = report.columns[i];
      if (col) seen.add(col.role);
    }
    return Array.from(seen);
  }, [report, selectedOffset, effectiveSpan]);

  useEffect(() => {
    if (sourceMode === 'sample' && !unknownSample) writeSampleIdToUrl(sampleId);
  }, [sourceMode, sampleId, unknownSample]);

  useEffect(() => {
    const id = window.location.hash.replace(/^#/, '');
    if (!id) return;
    const scrollToHash = () => {
      document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'auto' });
    };
    const timers = [0, 80, 240, 520].map((delay) => window.setTimeout(scrollToHash, delay));
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const updateScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setScrollProgress(max <= 0 ? 0 : Math.min(1, window.scrollY / max));
    };
    updateScroll();
    window.addEventListener('scroll', updateScroll, { passive: true });
    window.addEventListener('resize', updateScroll);
    return () => {
      window.removeEventListener('scroll', updateScroll);
      window.removeEventListener('resize', updateScroll);
    };
  }, []);

  useEffect(() => {
    const nodes = document.querySelectorAll('.reveal');
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) entry.target.classList.add('is-visible');
        }
      },
      { threshold: 0.16 },
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target) || !report) return;
      if (event.key === 'Escape') {
        setSelectedOffset(null);
        return;
      }
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        setSelectedOffset((prev) => {
          const current = prev ?? (event.key === 'ArrowRight' ? -1 : report.frameLength);
          const next = event.key === 'ArrowRight' ? current + 1 : current - 1;
          if (next < 0 || next >= report.frameLength) return prev;
          return next;
        });
        return;
      }
      if (event.key === '1' || event.key === '2' || event.key === '4') {
        const nextSpan = Number(event.key) as ByteSpan;
        if (selectedOffset !== null && selectedOffset + nextSpan <= report.frameLength) {
          setSpan(nextSpan);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [report, selectedOffset]);

  const handleCopyNotes = async () => {
    if (!findings || !report) return;
    const title =
      sourceMode === 'sample'
        ? activeSample.name
        : sourceMode === 'live'
          ? 'Live Capture'
          : 'Imported Capture';
    const notes = formatLabNotes(
      title,
      findings,
      report.packetsA.map((pkt) => pkt.bytes),
      report.packetsB.map((pkt) => pkt.bytes),
      formatHexBytes,
    );
    try {
      await navigator.clipboard.writeText(notes);
      setCopiedNotes(true);
      showToast('Lab notes copied');
      window.setTimeout(() => setCopiedNotes(false), 1600);
    } catch {
      setCopiedNotes(false);
    }
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedShare(true);
      showToast('Demo link copied');
      window.setTimeout(() => setCopiedShare(false), 1600);
    } catch {
      setCopiedShare(false);
    }
  };

  const labelA =
    sourceMode === 'sample'
      ? activeSample.actionALabel
      : sourceMode === 'live'
        ? liveLabelA
        : recordedLogActive
          ? RECORDED_LED_LOG.labelA
          : 'Imported A';
  const labelB =
    sourceMode === 'sample'
      ? activeSample.actionBLabel
      : sourceMode === 'live'
        ? liveLabelB
        : recordedLogActive
          ? RECORDED_LED_LOG.labelB
          : 'Imported B';

  const tickerFrames = packets.slice(0, 10).map((pkt) => formatHexBytes(pkt.bytes));
  const firstInterestingOffset =
    report?.columns.find((col) => col.role === 'changed')?.index ??
    report?.columns.find((col) => col.role !== 'static')?.index ??
    0;
  const activeStoryStep: 1 | 2 | 3 =
    storyStep === 3 ? 3 : selectedOffset !== null ? 2 : storyStep;
  const railStep: 1 | 2 | 3 | 4 | 5 =
    storyStep === 3 ? 5 : selectedOffset !== null ? (report?.columns[selectedOffset]?.role === 'tail' ? 4 : 3) : 2;
  const selectedColumn = selectedOffset !== null ? report?.columns[selectedOffset] : undefined;
  const decodeBytesA = report?.packetsA[0] ? Array.from(report.packetsA[0].bytes) : [];
  const decodeBytesB = report?.packetsB[0] ? Array.from(report.packetsB[0].bytes) : [];
  const captureIdentity =
    sourceMode === 'sample'
      ? `sample:${sampleId}`
      : `${sourceMode}:${recordedLogActive ? 'log' : 'own'}:${packets.length}:${packets[0]?.id ?? 'empty'}`;

  if (!report && seenCaptureIdentity !== '') {
    setSeenCaptureIdentity('');
  } else if (report && captureIdentity !== seenCaptureIdentity) {
    setSeenCaptureIdentity(captureIdentity);
    setSelectedOffset(firstInterestingOffset);
  }

  const scrollToId = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const changedColumn = report?.columns.find((column) => column.role === 'changed') ?? null;
  const toSpecHex = (value: number | undefined) =>
    value === undefined ? '—' : value.toString(16).toUpperCase().padStart(2, '0');

  const handleStoryStep = (step: 1 | 2 | 3) => {
    setStoryStep(step);
    if (step === 1) {
      setSourceMode('sample');
      scrollToId('workbench');
      return;
    }
    if (step === 2) {
      setSelectedOffset(firstInterestingOffset);
      scrollToId('diff');
      return;
    }
    scrollToId('remote');
  };

  return (
    <div className="site-shell min-h-screen text-slate-900">
      <div
        className="scroll-progress"
        style={{ ['--scroll' as string]: scrollProgress }}
        aria-hidden="true"
      />
      <a className="skip-link" href="#workbench">
        Skip to workbench
      </a>
      <div className="sticky-bar">
        <header className="site-header">
          <div className="brand-lockup header-pill">
            <span className="brand-mark" aria-hidden="true" />
            <p>Packet Rescue</p>
          </div>
          <nav className="header-pill header-nav" aria-label="Page sections">
            {[
              ['#how', 'How it works'],
              ['#diff', 'Bytes'],
              ['#checksum', 'Checksum'],
              ['#remote', 'Remote'],
              ['#faq', 'FAQ'],
            ].map(([href, label]) => (
              <a key={href} href={href} className="nav-link">
                {label}
              </a>
            ))}
          </nav>
          <div className="header-pill header-tools">
            <button type="button" onClick={handleSaveSession} className="header-action">
              Save
            </button>
            <button
              type="button"
              onClick={() => sessionFileRef.current?.click()}
              className="header-action"
            >
              Load
            </button>
            <button type="button" onClick={handleCopyShareLink} className="header-action">
              {copiedShare ? 'Copied' : 'Copy link'}
            </button>
            <a href="https://github.com/Narek0725/packet-rescue" className="header-action">
              GitHub
            </a>
            <input
              ref={sessionFileRef}
              type="file"
              accept="application/json,.json"
              onChange={handleLoadSession}
              className="hidden"
            />
            <span className="local-pill">Local-first</span>
          </div>
        </header>
      </div>

      <section className="cinema-hero">
        <div className="cinema-frame">
          <Hero
            lead={
              sourceMode === 'sample'
                ? `${activeSample.name} is already loaded. Watch the two messages assemble, then see the byte that changed.`
                : sourceMode === 'live'
                  ? 'Connect a gadget, record two actions, and the same decode runs on those frames.'
                  : recordedLogActive
                    ? 'A recorded serial-monitor dump is loaded. The same compare runs on those frames.'
                    : 'Paste Action A and Action B, then analyze the frames in this browser.'
            }
            onWatch={() => scrollToId('decode')}
            onHow={() => scrollToId('how')}
          />
          <SpecRail
            changedIndex={changedColumn?.index ?? selectedOffset}
            valueA={toSpecHex(changedColumn?.valuesA[0])}
            valueB={toSpecHex(changedColumn?.valuesB[0])}
            checksumName={activeChecksum?.name ?? null}
            checksumOffset={activeChecksum?.outOffset ?? null}
            checksumReady={checksumSettled}
            beat={theaterBeat}
            onChanged={() => {
              if (changedColumn) setSelectedOffset(changedColumn.index);
              scrollToId('decode');
            }}
            onChecksum={() => scrollToId('checksum')}
            onGadget={() => {
              loadRecordedGadgetLog();
              window.setTimeout(() => scrollToId('decode'), 40);
            }}
          />
          <PacketTheater
            actionA={labelA}
            actionB={labelB}
            bytesA={decodeBytesA}
            bytesB={decodeBytesB}
            columns={report?.columns ?? []}
            checksumName={activeChecksum?.name ?? null}
            checksumOffset={activeChecksum?.outOffset ?? null}
            checksumReady={checksumSettled}
            identity={captureIdentity}
            onBeat={setTheaterBeat}
            onSelect={(offset) => {
              setSelectedOffset(offset);
              scrollToId('decode');
            }}
          />
        </div>
      </section>

      <main id="workbench" className="max-w-6xl mx-auto px-4 sm:px-6 pb-8">
        <div className="workbench-stage rounded-[2rem] p-4 sm:p-5 space-y-3">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-white">Live workbench</h2>
          <p className="text-sm text-slate-300">
            {sourceMode === 'sample'
              ? `${activeSample.name} is loaded. The changed byte is selected.`
              : sourceMode === 'live'
                ? 'Connect a device, record Action A, then Action B. The same decode runs on those frames.'
                : recordedLogActive
                  ? 'Recorded USB-serial dump loaded. Timestamps were stripped, then the same byte compare ran.'
                  : 'Paste Action A and Action B, then analyze the frames.'}
          </p>
          {unknownSample && (
            <p className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/40 rounded-lg px-3 py-2">
              Unknown sample “{unknownSample}”. Showing LED lights.
            </p>
          )}
        </div>

        {sessionError && (
          <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/40 rounded-lg px-3 py-2">
            {sessionError}
          </p>
        )}

        <SampleCards
          activeId={activeSample.id}
          sampleMode={sourceMode === 'sample'}
          customActive={sourceMode === 'custom' && !recordedLogActive}
          liveActive={sourceMode === 'live'}
          onSample={(id) => {
            setSourceMode('sample');
            setSampleId(id);
            setUnknownSample(null);
            setRecordedLogActive(false);
            setSelectedOffset(null);
            setStoryStep(1);
          }}
          onCustom={() => {
            setSourceMode('custom');
            setRecordedLogActive(false);
            setCapturedPackets([]);
            setSelectedOffset(null);
          }}
          onLive={() => {
            setSourceMode('live');
            setRecordedLogActive(false);
            setCapturedPackets([]);
            setSelectedOffset(null);
          }}
        />

        {report && decodeBytesA.length > 0 && decodeBytesB.length > 0 && (
          <DecodeVerdict
            actionA={labelA}
            actionB={labelB}
            columns={report.columns}
            selectedOffset={selectedOffset}
            checksum={activeChecksum}
            checksumReady={checksumSettled}
            onSelect={(offset) => setSelectedOffset(offset)}
          />
        )}

        {report && decodeBytesA.length > 0 && decodeBytesB.length > 0 && (
          <DecodeStage
            actionA={labelA}
            actionB={labelB}
            bytesA={decodeBytesA}
            bytesB={decodeBytesB}
            columns={report.columns}
            selectedOffset={selectedOffset}
            onSelect={(offset) => setSelectedOffset(offset)}
            onPlayDone={() => setSelectedOffset(firstInterestingOffset)}
          />
        )}

        <GadgetProof
          recordedActive={recordedLogActive}
          liveActive={sourceMode === 'live'}
          onRecordedLog={loadRecordedGadgetLog}
          onLive={() => {
            setSourceMode('live');
            setRecordedLogActive(false);
            setCapturedPackets([]);
            setSelectedOffset(null);
            window.setTimeout(() => scrollToId('live-capture'), 40);
          }}
        />

        {/* Live Hardware Capture Panel */}
        {sourceMode === 'live' && (
          <LiveCapturePanel
            packets={packets}
            labelA={liveLabelA}
            labelB={liveLabelB}
            onLabelAChange={setLiveLabelA}
            onLabelBChange={setLiveLabelB}
            onPacket={(pkt) => setCapturedPackets((prev) => appendPacketCapped(prev, pkt))}
            onClear={() => {
              setCapturedPackets([]);
              setSelectedOffset(null);
            }}
            onConfigChange={setLiveConfig}
            onBackToSamples={() => {
              setSourceMode('sample');
              setRecordedLogActive(false);
            }}
          />
        )}

        {/* Custom Import Panel */}
        {sourceMode === 'custom' && (
          <section className="panel rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-4">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-slate-100">
                Paste or Load Hex Frames (Local Only)
              </h2>
              <p className="text-xs text-slate-400">
                One frame per line. Spaces, commas, semicolons, <code className="font-mono">0x</code>{' '}
                prefixes, serial timestamps, <code className="font-mono">RX</code> prefixes, and{' '}
                <code className="font-mono">#</code> / <code className="font-mono">//</code> comments
                are accepted.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-sky-300">Action A Frames</label>
                  <label className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer underline">
                    Load file
                    <input
                      type="file"
                      accept=".hex,.csv,.txt,.log"
                      onChange={(e) => handleFileUpload(e, 'A')}
                      className="hidden"
                    />
                  </label>
                </div>
                <textarea
                  value={rawA}
                  onChange={(e) => setRawA(e.target.value)}
                  rows={5}
                  spellCheck={false}
                  placeholder="AA 03 00 00 55 FC"
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 p-3 font-mono text-xs text-slate-200 focus:outline-none focus:border-sky-500/60"
                />
                {importErrorsA.length > 0 && (
                  <ul className="text-xs text-rose-300 space-y-0.5">
                    {importErrorsA.map((err, idx) => (
                      <li key={idx}>{err}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-orange-300">Action B Frames</label>
                  <label className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer underline">
                    Load file
                    <input
                      type="file"
                      accept=".hex,.csv,.txt,.log"
                      onChange={(e) => handleFileUpload(e, 'B')}
                      className="hidden"
                    />
                  </label>
                </div>
                <textarea
                  value={rawB}
                  onChange={(e) => setRawB(e.target.value)}
                  rows={5}
                  spellCheck={false}
                  placeholder="AA 03 80 00 55 7C"
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 p-3 font-mono text-xs text-slate-200 focus:outline-none focus:border-orange-500/60"
                />
                {importErrorsB.length > 0 && (
                  <ul className="text-xs text-rose-300 space-y-0.5">
                    {importErrorsB.map((err, idx) => (
                      <li key={idx}>{err}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleAnalyzeCustom}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-emerald-400 text-slate-950 hover:bg-emerald-300 transition cursor-pointer"
              >
                Analyze Frames
              </button>
              <button
                onClick={() => {
                  setRawA('');
                  setRawB('');
                  setCapturedPackets([]);
                  setSelectedOffset(null);
                }}
                className="px-3 py-2 rounded-lg text-sm text-slate-400 hover:text-slate-200 border border-slate-800 cursor-pointer"
              >
                Clear
              </button>
            </div>
          </section>
        )}

        <WorkbenchRail active={railStep} onJump={scrollToId} />

        <ByteCoach
          actionA={labelA}
          actionB={labelB}
          selectedOffset={selectedOffset}
          role={selectedColumn?.role ?? null}
          valueA={selectedColumn?.valuesA[0] ?? null}
          valueB={selectedColumn?.valuesB[0] ?? null}
          checksumName={activeChecksum?.name ?? null}
          onInspect={() => setSelectedOffset(firstInterestingOffset)}
        />

        {/* Description + Legend */}
        <section className="panel panel-delay-2 rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-4">
          <div className="space-y-1">
            <p className="coach-kicker">Step 3 · Read the colored bytes</p>
            <h3 className="text-lg font-semibold text-white">Every row is one message. Every column is one byte.</h3>
          </div>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm text-slate-200">
              {sourceMode === 'sample'
                ? activeSample.description
                : report
                  ? `Aligned ${report.packetsA.length + report.packetsB.length} frame(s) at ${report.frameLength} bytes.`
                  : 'Paste frames above and click Analyze Frames to diff bytes.'}
            </p>
            <p className="text-xs text-slate-400">
              Click any byte below. Gray stayed the same, amber changed, cyan counts up, violet is usually the checksum.
              Then switch span to 1, 2, or 4 bytes if you want endianness and scaling.
            </p>
            {report && selectedOffset === null && (
              <button
                type="button"
                onClick={() => setSelectedOffset(firstInterestingOffset)}
                className="mt-2 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-400 text-slate-950 hover:bg-emerald-300 cursor-pointer"
              >
                Inspect first changed byte
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(ROLE_STYLES) as ByteRole[]).map((role) => (
              <span
                key={role}
                className={`text-xs px-2.5 py-1 rounded-full ${ROLE_STYLES[role].badge}`}
              >
                {ROLE_STYLES[role].label}
              </span>
            ))}
          </div>
          </div>
        </section>

        {/* Alignment Warnings */}
        {sourceMode === 'live' && capturedPackets.length >= LIVE_CAPTURE_PACKET_CAP && (
          <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
            Live capture keeps the latest {LIVE_CAPTURE_PACKET_CAP} frames so long sessions stay
            responsive. Older packets are dropped first.
          </p>
        )}
        {report && report.skippedCount > 0 && (
          <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
            Skipped {report.skippedCount} frame(s) whose length did not match the dominant{' '}
            {report.frameLength}-byte frame length.
          </p>
        )}
        {report && (report.packetsA.length === 0 || report.packetsB.length === 0) && (
          <p className="text-xs text-sky-300 bg-sky-500/10 border border-sky-500/30 rounded-lg px-3 py-2">
            Add frames to both Action A and Action B to highlight cross-action differences.
          </p>
        )}

        <div className="space-y-2">
          <p className="text-xs text-slate-400">Messages in this capture</p>
          <PacketTicker frames={tickerFrames} />
        </div>

        {/* Byte Diff Matrix */}
        {report ? (
          <section
            id="diff"
            key={`${sourceMode}-${sampleId}-${report.frameLength}`}
            className="panel panel-delay-2 rounded-xl border border-slate-800 bg-slate-900/40 overflow-x-auto"
          >
            <p className="md:hidden px-4 pt-3 text-xs text-slate-400">Swipe sideways to see every byte.</p>
            <table className="w-full text-left border-collapse font-mono text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-3 px-4 w-44 font-sans font-medium">Group / Frame</th>
                  {report.columns.map((col) => {
                    const selected = isInSelection(col.index);
                    const inChecksumIn = isInChecksumInput(col.index);
                    const inChecksumOut = isInChecksumOutput(col.index);
                    const hovered = hoveredOffset === col.index;
                    return (
                      <th
                        key={col.index}
                        className={`py-2 px-1.5 text-center ${hovered ? 'col-hover' : ''}`}
                        onMouseEnter={() => setHoveredOffset(col.index)}
                        onMouseLeave={() => setHoveredOffset(null)}
                      >
                        <button
                          onClick={() =>
                            setSelectedOffset(selectedOffset === col.index ? null : col.index)
                          }
                          title={
                            inChecksumOut
                              ? `Checksum output (${activeChecksum?.name})`
                              : inChecksumIn
                                ? `Checksum input (${activeChecksum?.name})`
                                : `Offset ${col.index}`
                          }
                          className={`byte-cell w-12 py-1 rounded-md cursor-pointer border ${
                            selected ? 'is-selected ' : ''
                          }${
                            selected
                              ? 'bg-white text-slate-950 border-white font-bold'
                              : inChecksumOut
                                ? 'bg-violet-500/25 text-violet-200 border-violet-400/70'
                                : inChecksumIn
                                  ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/50'
                                  : 'hover:bg-slate-800 border-transparent text-slate-400'
                          }`}
                        >
                          [{col.index}]
                          {(inChecksumIn || inChecksumOut) && (
                            <span
                              className={`block text-[9px] leading-tight font-sans font-semibold tracking-wider uppercase ${
                                selected
                                  ? 'text-slate-700'
                                  : inChecksumOut
                                    ? 'text-violet-300'
                                    : 'text-emerald-300'
                              }`}
                            >
                              {inChecksumOut ? 'CHK' : 'IN'}
                            </span>
                          )}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {report.packetsA.map((pkt, rowIdx) => (
                  <tr
                    key={pkt.id}
                    className="frame-row hover:bg-slate-800/30"
                    style={{ ['--row' as string]: rowIdx }}
                  >
                    <td className="py-2.5 px-4 font-sans text-xs text-sky-300">
                      A #{rowIdx + 1} <span className="text-slate-500">· {labelA}</span>
                    </td>
                    {report.columns.map((col) => {
                      const selected = isInSelection(col.index);
                      const hovered = hoveredOffset === col.index;
                      return (
                        <td
                          key={col.index}
                          className={`py-2 px-1.5 text-center ${hovered ? 'col-hover' : ''}`}
                          onMouseEnter={() => setHoveredOffset(col.index)}
                          onMouseLeave={() => setHoveredOffset(null)}
                        >
                          <button
                            onClick={() =>
                              setSelectedOffset(selectedOffset === col.index ? null : col.index)
                            }
                            aria-label={`Action A frame ${rowIdx + 1}, byte ${col.index}, ${toHex(pkt.bytes[col.index])}`}
                            className={`byte-cell w-12 py-1.5 rounded-md border cursor-pointer ${
                              ROLE_STYLES[col.role].cell
                            } ${selected ? 'is-selected ring-2 ring-white/80' : ''} ${
                              col.role === 'changed' || col.role === 'tail' ? 'is-hot' : ''
                            }`}
                          >
                            {toHex(pkt.bytes[col.index])}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}

                {report.packetsB.map((pkt, rowIdx) => (
                  <tr
                    key={pkt.id}
                    className="frame-row hover:bg-slate-800/30"
                    style={{ ['--row' as string]: report.packetsA.length + rowIdx }}
                  >
                    <td className="py-2.5 px-4 font-sans text-xs text-orange-300">
                      B #{rowIdx + 1} <span className="text-slate-500">· {labelB}</span>
                    </td>
                    {report.columns.map((col) => {
                      const selected = isInSelection(col.index);
                      const hovered = hoveredOffset === col.index;
                      return (
                        <td
                          key={col.index}
                          className={`py-2 px-1.5 text-center ${hovered ? 'col-hover' : ''}`}
                          onMouseEnter={() => setHoveredOffset(col.index)}
                          onMouseLeave={() => setHoveredOffset(null)}
                        >
                          <button
                            onClick={() =>
                              setSelectedOffset(selectedOffset === col.index ? null : col.index)
                            }
                            aria-label={`Action B frame ${rowIdx + 1}, byte ${col.index}, ${toHex(pkt.bytes[col.index])}`}
                            className={`byte-cell w-12 py-1.5 rounded-md border cursor-pointer ${
                              ROLE_STYLES[col.role].cell
                            } ${selected ? 'is-selected ring-2 ring-white/80' : ''} ${
                              col.role === 'changed' || col.role === 'tail' ? 'is-hot' : ''
                            }`}
                          >
                            {toHex(pkt.bytes[col.index])}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : (
          <section
            id="diff"
            className="panel rounded-xl border border-dashed border-slate-700 bg-slate-900/40 p-6 text-center space-y-2"
          >
            <p className="text-sm text-slate-200">No aligned frames yet</p>
            <p className="text-xs text-slate-400">
              Paste Action A and Action B frames, or start a live capture, then analyze to light up
              the byte matrix.
            </p>
          </section>
        )}

        {/* Checksum & CRC Solver */}
        <ChecksumPanel
          frames={alignedFrames}
          activeMatch={activeChecksum}
          onSelectMatch={setActiveChecksum}
          onScanSettled={setChecksumSettled}
        />

        {findings && (
          <FindingsPanel findings={findings} onCopyNotes={handleCopyNotes} copied={copiedNotes} />
        )}

        {/* Multi-Byte & Scaling Inspector */}
        {report && selectedCol && selectedOffset !== null ? (
          <section
            id="inspector"
            className="panel rounded-xl border border-slate-700 bg-slate-900 p-5 space-y-5"
          >
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="font-semibold text-base">
                  Offset{' '}
                  <span className="font-mono">
                    {effectiveSpan === 1
                      ? `[${selectedOffset}]`
                      : `[${selectedOffset}..${selectedOffset + effectiveSpan - 1}]`}
                  </span>
                </h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedUniqueRoles.map((role) => (
                    <span
                      key={role}
                      className={`text-xs px-2.5 py-1 rounded-full ${ROLE_STYLES[role].badge}`}
                    >
                      {ROLE_STYLES[role].label}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-400 mr-1">Span:</span>
                {([1, 2, 4] as const).map((s) => {
                  const disabled = selectedOffset + s > report.frameLength;
                  const active = effectiveSpan === s;
                  return (
                    <button
                      key={s}
                      disabled={disabled}
                      onClick={() => setSpan(s)}
                      className={`px-2.5 py-1 rounded-md text-xs font-mono border transition ${
                        active
                          ? 'bg-white text-slate-950 border-white font-bold cursor-pointer'
                          : disabled
                            ? 'bg-slate-950 text-slate-600 border-slate-800 cursor-not-allowed'
                            : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500 cursor-pointer'
                      }`}
                    >
                      {s}B
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Linear Scaling Controls */}
            <div className="flex flex-wrap items-end gap-3 rounded-lg bg-slate-950 border border-slate-800 p-3">
              <span className="text-xs text-slate-400 pb-1.5 font-mono">
                value = raw × scale + offset
              </span>
              <label className="flex flex-col gap-1 text-xs text-slate-400">
                Scale
                <input
                  type="text"
                  value={scaleInput}
                  onChange={(e) => setScaleInput(e.target.value)}
                  className={`w-24 rounded-md bg-slate-900 border px-2 py-1 font-mono text-xs text-slate-100 focus:outline-none ${
                    scaleState.valid ? 'border-slate-700' : 'border-rose-500'
                  }`}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-slate-400">
                Offset
                <input
                  type="text"
                  value={offsetInput}
                  onChange={(e) => setOffsetInput(e.target.value)}
                  className={`w-24 rounded-md bg-slate-900 border px-2 py-1 font-mono text-xs text-slate-100 focus:outline-none ${
                    offsetState.valid ? 'border-slate-700' : 'border-rose-500'
                  }`}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-slate-400">
                Unit
                <input
                  type="text"
                  value={unitInput}
                  onChange={(e) => setUnitInput(e.target.value)}
                  placeholder="km/h, °C, V"
                  className="w-28 rounded-md bg-slate-900 border border-slate-700 px-2 py-1 font-mono text-xs text-slate-100 focus:outline-none"
                />
              </label>
              {showScaled && (
                <button
                  onClick={() => {
                    setScaleInput('1');
                    setOffsetInput('0');
                    setUnitInput('');
                  }}
                  className="text-xs text-slate-400 hover:text-slate-200 underline pb-1.5 cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-mono text-xs">
              {[
                { title: `Action A · ${labelA}`, color: 'text-sky-300', slices: slicesA },
                { title: `Action B · ${labelB}`, color: 'text-orange-300', slices: slicesB },
              ].map((group) => (
                <div
                  key={group.title}
                  className="rounded-lg bg-slate-950 border border-slate-800 p-3 space-y-3"
                >
                  <div className={`font-sans font-medium ${group.color}`}>{group.title}</div>
                  {group.slices.length === 0 ? (
                    <p className="text-slate-500 font-sans">No frames in this group.</p>
                  ) : (
                    group.slices.map((slice) => {
                      const decoded = decodeSlice(slice, 0, effectiveSpan);
                      return (
                        <div
                          key={sliceHex(slice)}
                          className="border-t border-slate-800/80 pt-2.5 first:border-t-0 first:pt-0 space-y-1.5"
                        >
                          <div className="flex items-center justify-between text-slate-200">
                            <span>0x{sliceHex(slice)}</span>
                            {effectiveSpan === 1 && (
                              <span className="text-slate-500">0b{toBin(slice[0])}</span>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-slate-400">
                            {decoded.map((field) => {
                              const scaled =
                                showScaled && field.numericValue !== null
                                  ? formatNumber(
                                      field.numericValue * scaleState.value + offsetState.value,
                                    )
                                  : null;
                              return (
                                <div key={field.label} className="flex justify-between gap-2">
                                  <span className="text-slate-500">{field.label}</span>
                                  <span className="text-slate-200 text-right">
                                    {scaled !== null ? (
                                      <>
                                        {scaled}
                                        {trimmedUnit ? ` ${trimmedUnit}` : ''}{' '}
                                        <span className="text-slate-500">({field.display})</span>
                                      </>
                                    ) : (
                                      field.display
                                    )}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              ))}
            </div>
          </section>
        ) : (
          sourceMode === 'sample' && (
            <p className="panel text-xs text-slate-400 rounded-xl border border-slate-800 bg-slate-900/50 px-4 py-3">
              Hint for <span className="text-slate-200">{activeSample.name}</span>:{' '}
              {activeSample.hint}
            </p>
          )
        )}

        {/* Remote Builder & Standalone Exporter */}
        <RemoteBuilder
          report={report}
          activeChecksum={activeChecksum}
          sourceTitle={
            sourceMode === 'sample'
              ? activeSample.name
              : sourceMode === 'live'
                ? 'Live Capture'
                : 'Imported Capture'
          }
          liveConfig={sourceMode === 'live' ? liveConfig : undefined}
          captureKey={`${sourceMode}:${sampleId}:${report?.frameLength ?? 0}:${report?.packetsA.length ?? 0}:${report?.packetsB.length ?? 0}`}
          checksumReady={checksumSettled}
        />

        </div>
      </main>

      <ImpactStrip />

      <HowItWorks activeStep={activeStoryStep} onSelectStep={handleStoryStep} />

      <Faq />

      <footer className="site-footer">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <p>Local-first · no servers · no analytics · MIT license</p>
          <p>
            <a className="text-slate-700 hover:text-teal-800" href="https://github.com/Narek0725/packet-rescue">
              Source on GitHub
            </a>
            {' · '}
            Keyboard: ← → bytes, 1/2/4 span, Esc clear
          </p>
        </div>
      </footer>
      <Toast message={toast} />
    </div>
  );
}