import { useCallback, useMemo, useState } from 'react';
import { CRC_PRESETS, type ChecksumAlgoId, type ChecksumMatch } from '../engine/checksums';
import type { DiffReport } from '../engine/diff';
import type { LiveCaptureState } from './LiveCapturePanel';
import { canDownloadRemote } from './remoteBuilderState';
import {
  buildControlFrame,
  buildRemoteHtml,
  fitChecksumToFrame,
  formatHexBytes,
  parseHexTemplate,
  validateRemoteControls,
  type PayloadEncoding,
  type RemoteChecksumConfig,
  type RemoteControl,
  type RemoteControlType,
  type RemoteProfile,
} from '../exporter/buildRemoteHtml';

const CHECKSUM_CHOICES: { id: ChecksumAlgoId; label: string }[] = [
  { id: 'xor8', label: 'XOR-8' },
  { id: 'sum8', label: 'Sum mod 256' },
  { id: 'twos8', label: "Two's complement 8" },
  { id: 'ones8', label: "One's complement 8" },
  { id: 'sum16', label: 'Sum mod 65536' },
  { id: 'twos16', label: "Two's complement 16" },
  { id: 'ones16', label: "One's complement 16" },
  ...CRC_PRESETS.map((preset) => ({
    id: `crc:${preset.name}` as ChecksumAlgoId,
    label: preset.name,
  })),
];

interface RemoteBuilderProps {
  report: DiffReport | null;
  activeChecksum: ChecksumMatch | null;
  sourceTitle: string;
  liveConfig?: LiveCaptureState;
  captureKey: string;
  checksumReady: boolean;
}

const DEFAULT_CONTROL = (id: string, type: RemoteControlType): RemoteControl => ({
  id,
  type,
  label: type === 'slider' ? 'Brightness' : type === 'toggle' ? 'Power' : 'Send Action',
  hexTemplate: 'AA 03 00 00 55 FC',
  payloadOffset: type === 'button' ? undefined : 2,
  encoding: 'u8',
  min: 0,
  max: 255,
  step: 1,
  unit: '',
  scale: 1,
  offValue: 0,
  onValue: 255,
  checksum: null,
});

function toChecksumConfig(
  match: ChecksumMatch | null,
  hexTemplate?: string,
): RemoteChecksumConfig | null {
  if (!match) return null;
  const config: RemoteChecksumConfig = {
    algoId: match.algoId,
    endian: match.endian,
    sliceStart: match.sliceStart,
    sliceEnd: match.sliceEnd,
    outOffset: match.outOffset,
  };
  if (!hexTemplate) return config;
  const parsed = parseHexTemplate(hexTemplate);
  if (!parsed.ok) return config;
  return fitChecksumToFrame(config, parsed.bytes.length);
}

const GITHUB_PAGES_SNIPPET = `## Deploy your exported remote on GitHub Pages (free HTTPS)
1. Create a public repo on GitHub (e.g. \`my-device-remote\`).
2. Upload your exported file renamed to \`index.html\`.
3. Go to **Settings → Pages → Build and deployment**.
4. Set Source to **Deploy from a branch** → \`main\` / \`/ (root)\` → **Save**.
5. Open \`https://<your-username>.github.io/my-device-remote/\` in Chrome or Edge.`;

export function RemoteBuilder({
  report,
  activeChecksum,
  sourceTitle,
  liveConfig,
  captureKey,
  checksumReady,
}: RemoteBuilderProps) {
  const [title, setTitle] = useState('My Device Remote');
  const [transport, setTransport] = useState<'serial' | 'ble'>('serial');
  const [baudRate, setBaudRate] = useState('115200');
  const [serviceUuid, setServiceUuid] = useState('0xFFE0');
  const [writeCharUuid, setWriteCharUuid] = useState('');
  const [notifyCharUuid, setNotifyCharUuid] = useState('');
  const [controls, setControls] = useState<RemoteControl[]>([]);

  const [previewValues, setPreviewValues] = useState<Record<string, number>>({});
  const [lastPreviewTx, setLastPreviewTx] = useState<string | null>(null);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  const [boundCaptureKey, setBoundCaptureKey] = useState<string | null>(null);
  const [appliedPrefillToken, setAppliedPrefillToken] = useState('');

  const profile: RemoteProfile = useMemo(
    () => ({
      title,
      transport,
      baudRate: Number(baudRate) > 0 ? Number(baudRate) : 115200,
      serviceUuid,
      writeCharUuid,
      notifyCharUuid,
      controls,
    }),
    [title, transport, baudRate, serviceUuid, writeCharUuid, notifyCharUuid, controls],
  );

  const exportErrors = useMemo(() => validateRemoteControls(controls), [controls]);
  const remoteIsStale = boundCaptureKey !== captureKey;
  const canExport = canDownloadRemote({
    exportErrors,
    boundCaptureKey,
    captureKey,
  });

  const handlePrefill = useCallback(() => {
    setTitle(`${sourceTitle} Remote`);
    if (liveConfig) {
      setTransport(liveConfig.transport);
      setBaudRate(String(liveConfig.baudRate));
      if (liveConfig.serviceUuid) setServiceUuid(liveConfig.serviceUuid);
      setWriteCharUuid(liveConfig.writeCharUuid);
      setNotifyCharUuid(liveConfig.notifyCharUuid);
    }

    const csFor = (hexTemplate: string) => toChecksumConfig(activeChecksum, hexTemplate);
    const frameA = report?.packetsA[0]?.bytes;
    const frameB = report?.packetsB[0]?.bytes;
    const firstChanged = report?.columns.find((c) => c.role === 'changed')?.index ?? 0;

    const nextControls: RemoteControl[] = [];
    if (frameA) {
      nextControls.push({
        id: 'prefill-a',
        type: 'button',
        label: 'Action A',
        hexTemplate: formatHexBytes(frameA),
        checksum: csFor(formatHexBytes(frameA)),
      });
    }
    if (frameB) {
      nextControls.push({
        id: 'prefill-b',
        type: 'button',
        label: 'Action B',
        hexTemplate: formatHexBytes(frameB),
        checksum: csFor(formatHexBytes(frameB)),
      });
      nextControls.push({
        id: 'prefill-slider',
        type: 'slider',
        label: `Byte [${firstChanged}]`,
        hexTemplate: formatHexBytes(frameB),
        payloadOffset: firstChanged,
        encoding: 'u8',
        min: 0,
        max: 255,
        step: 1,
        scale: 1,
        unit: '',
        checksum: csFor(formatHexBytes(frameB)),
      });
    }
    if (nextControls.length > 0) {
      setControls(nextControls);
      setBoundCaptureKey(captureKey);
      const tx = buildControlFrame(nextControls[0]);
      setLastPreviewTx(formatHexBytes(tx));
    }
  }, [activeChecksum, captureKey, liveConfig, report, sourceTitle]);

  const prefillToken =
    checksumReady && report
      ? `${captureKey}|${activeChecksum?.algoId ?? 'none'}|${activeChecksum?.outOffset ?? ''}|${sourceTitle}`
      : '';
  if (prefillToken && prefillToken !== appliedPrefillToken) {
    setAppliedPrefillToken(prefillToken);
    handlePrefill();
  }

  const addControl = (type: RemoteControlType) => {
    const id = `ctrl-${Date.now().toString(36)}`;
    const baseHex = report?.packetsA[0]
      ? formatHexBytes(report.packetsA[0].bytes)
      : 'AA 03 00 00 55 FC';
    const next: RemoteControl = {
      ...DEFAULT_CONTROL(id, type),
      hexTemplate: baseHex,
      checksum: toChecksumConfig(activeChecksum, baseHex),
    };
    setControls((prev) => [...prev, next]);
  };

  const updateControl = (id: string, patch: Partial<RemoteControl>) => {
    setControls((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const removeControl = (id: string) => {
    setControls((prev) => prev.filter((c) => c.id !== id));
  };

  const handleDownload = () => {
    if (!canExport) return;
    const html = buildRemoteHtml(profile);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = (title.trim() || 'remote')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const filename = `${slug || 'remote'}.html`;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setDownloadNote(`Saved ${filename}. Open it locally to preview frames before connecting hardware.`);
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(GITHUB_PAGES_SNIPPET);
      setCopiedSnippet(true);
      window.setTimeout(() => setCopiedSnippet(false), 1800);
    } catch {
      setCopiedSnippet(false);
    }
  };

  return (
    <section id="remote" className="panel panel-delay-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="coach-kicker">Step 5 · Build a remote</p>
          <h2 className="text-sm font-semibold text-slate-100">
            Remote builder
          </h2>
          <p className="text-xs text-slate-400">
            Turn the bytes you found into buttons and sliders. Download one offline HTML remote.
            Each control keeps its own checksum rule, matching the live preview.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handlePrefill}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-950 text-sky-300 border border-sky-500/40 hover:border-sky-400 cursor-pointer"
          >
            Prefill from current sample/capture
          </button>
          <button
            onClick={handleDownload}
            disabled={!canExport}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-400 text-slate-950 hover:bg-emerald-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            {canExport ? 'Download remote.html' : 'Download blocked'}
          </button>
        </div>
      </div>

      {remoteIsStale && (
        <p className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/40 rounded-lg px-3 py-2">
          This remote does not match the capture on screen. Prefill from the current sample or capture before download.
        </p>
      )}

      {downloadNote && (
        <p className="text-xs text-emerald-200 bg-emerald-500/10 border border-emerald-500/40 rounded-lg px-3 py-2">
          {downloadNote}
        </p>
      )}

      {exportErrors.length > 0 && (
        <ul className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/40 rounded-lg px-3 py-2 space-y-0.5">
          {exportErrors.map((err) => (
            <li key={err}>{err}</li>
          ))}
        </ul>
      )}

      {/* Remote Settings */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-lg bg-slate-950 border border-slate-800 p-3">
        <label className="flex flex-col gap-1 text-xs text-slate-400">
          Remote Title
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs text-slate-400">
          Transport
          <select
            value={transport}
            onChange={(e) => setTransport(e.target.value as 'serial' | 'ble')}
            className="rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none"
          >
            <option value="serial">Web Serial</option>
            <option value="ble">Web Bluetooth</option>
          </select>
        </label>

        {transport === 'serial' ? (
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Default Baud Rate
            <input
              type="number"
              value={baudRate}
              onChange={(e) => setBaudRate(e.target.value)}
              className="rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none"
            />
          </label>
        ) : (
          <>
            <label className="flex flex-col gap-1 text-xs text-slate-400">
              BLE Service UUID
              <input
                type="text"
                value={serviceUuid}
                onChange={(e) => setServiceUuid(e.target.value)}
                placeholder="0xFFE0"
                className="rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-400">
              Write Char UUID (optional)
              <input
                type="text"
                value={writeCharUuid}
                onChange={(e) => setWriteCharUuid(e.target.value)}
                placeholder="Auto-detect"
                className="rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none"
              />
            </label>
          </>
        )}
      </div>

      {/* Controls List + Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-300">
              Controls ({controls.length})
            </span>
            <div className="flex gap-1.5">
              {(['button', 'slider', 'toggle'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => addControl(t)}
                  className="px-2.5 py-1 rounded-md text-xs bg-slate-950 border border-slate-700 text-slate-300 hover:border-slate-500 cursor-pointer"
                >
                  + {t}
                </button>
              ))}
            </div>
          </div>

          {controls.length === 0 && (
            <p className="text-xs text-slate-400 rounded-lg border border-dashed border-slate-700 px-3 py-3">
              {report
                ? 'Preparing a remote from the capture on screen…'
                : 'Analyze a capture, then prefill the remote from those frames.'}
            </p>
          )}

          {controls.map((ctrl) => {
            const hexState = parseHexTemplate(ctrl.hexTemplate);
            return (
            <div
              key={ctrl.id}
              className="rounded-lg bg-slate-950 border border-slate-800 p-3 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-wider font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                  {ctrl.type}
                </span>
                <div className="flex items-center gap-2">
                  <label className="flex flex-col gap-1 text-xs text-slate-400">
                    Checksum
                    <select
                      value={ctrl.checksum?.algoId ?? ''}
                      onChange={(e) => {
                        const algoId = e.target.value as ChecksumAlgoId | '';
                        if (!algoId) {
                          updateControl(ctrl.id, { checksum: null });
                          return;
                        }
                        const parsed = parseHexTemplate(ctrl.hexTemplate);
                        const frameLength = parsed.ok ? parsed.bytes.length : 1;
                        const widthGuess =
                          algoId.startsWith('crc:')
                            ? (CRC_PRESETS.find((preset) => `crc:${preset.name}` === algoId)?.width ?? 8) / 8
                            : algoId.endsWith('16')
                              ? 2
                              : 1;
                        const nextChecksum =
                          activeChecksum && activeChecksum.algoId === algoId
                            ? toChecksumConfig(activeChecksum, ctrl.hexTemplate)
                            : fitChecksumToFrame(
                                {
                                  algoId,
                                  endian: widthGuess === 1 ? 'NA' : 'LE',
                                  sliceStart: 0,
                                  sliceEnd: Math.max(1, frameLength - widthGuess),
                                  outOffset: Math.max(0, frameLength - widthGuess),
                                },
                                frameLength,
                              );
                        updateControl(ctrl.id, { checksum: nextChecksum });
                      }}
                      className="rounded-md bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-100"
                    >
                      <option value="">None</option>
                      {CHECKSUM_CHOICES.map((choice) => (
                        <option key={choice.id} value={choice.id}>
                          {choice.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    onClick={() => removeControl(ctrl.id)}
                    className="text-xs text-rose-300 hover:text-rose-200 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-xs text-slate-400">
                  Label
                  <input
                    type="text"
                    value={ctrl.label}
                    onChange={(e) => updateControl(ctrl.id, { label: e.target.value })}
                    className="rounded-md bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-100 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs text-slate-400">
                  Hex Template
                  <input
                    type="text"
                    value={ctrl.hexTemplate}
                    onChange={(e) => updateControl(ctrl.id, { hexTemplate: e.target.value })}
                    className={`rounded-md bg-slate-900 border px-2 py-1 font-mono text-xs text-slate-100 focus:outline-none ${
                      hexState.ok ? 'border-slate-700' : 'border-rose-500'
                    }`}
                  />
                  {!hexState.ok && (
                    <span className="text-rose-300">{hexState.error}</span>
                  )}
                </label>
              </div>

              {ctrl.type !== 'button' && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <label className="flex flex-col gap-1 text-xs text-slate-400">
                    Byte Offset
                    <input
                      type="number"
                      min={0}
                      value={ctrl.payloadOffset ?? 0}
                      onChange={(e) =>
                        updateControl(ctrl.id, { payloadOffset: Number(e.target.value) })
                      }
                      className="rounded-md bg-slate-900 border border-slate-700 px-2 py-1 font-mono text-xs text-slate-100"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-slate-400">
                    Encoding
                    <select
                      value={ctrl.encoding ?? 'u8'}
                      onChange={(e) =>
                        updateControl(ctrl.id, { encoding: e.target.value as PayloadEncoding })
                      }
                      className="rounded-md bg-slate-900 border border-slate-700 px-2 py-1 font-mono text-xs text-slate-100"
                    >
                      <option value="u8">u8</option>
                      <option value="u16le">u16le</option>
                      <option value="u16be">u16be</option>
                    </select>
                  </label>
                  {ctrl.type === 'slider' ? (
                    <>
                      <label className="flex flex-col gap-1 text-xs text-slate-400">
                        Min / Max
                        <div className="flex gap-1">
                          <input
                            type="number"
                            value={ctrl.min ?? 0}
                            onChange={(e) =>
                              updateControl(ctrl.id, { min: Number(e.target.value) })
                            }
                            className="w-full rounded-md bg-slate-900 border border-slate-700 px-1.5 py-1 font-mono text-xs text-slate-100"
                          />
                          <input
                            type="number"
                            value={ctrl.max ?? 255}
                            onChange={(e) =>
                              updateControl(ctrl.id, { max: Number(e.target.value) })
                            }
                            className="w-full rounded-md bg-slate-900 border border-slate-700 px-1.5 py-1 font-mono text-xs text-slate-100"
                          />
                        </div>
                      </label>
                      <label className="flex flex-col gap-1 text-xs text-slate-400">
                        Step / Scale
                        <div className="flex gap-1">
                          <input
                            type="number"
                            value={ctrl.step ?? 1}
                            onChange={(e) =>
                              updateControl(ctrl.id, { step: Number(e.target.value) })
                            }
                            className="w-full rounded-md bg-slate-900 border border-slate-700 px-1.5 py-1 font-mono text-xs text-slate-100"
                          />
                          <input
                            type="number"
                            step="any"
                            value={ctrl.scale ?? 1}
                            onChange={(e) =>
                              updateControl(ctrl.id, { scale: Number(e.target.value) })
                            }
                            className="w-full rounded-md bg-slate-900 border border-slate-700 px-1.5 py-1 font-mono text-xs text-slate-100"
                          />
                        </div>
                      </label>
                      <label className="flex flex-col gap-1 text-xs text-slate-400">
                        Unit
                        <input
                          type="text"
                          value={ctrl.unit ?? ''}
                          onChange={(e) => updateControl(ctrl.id, { unit: e.target.value })}
                          placeholder="%, km/h"
                          className="rounded-md bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-100"
                        />
                      </label>
                    </>
                  ) : (
                    <>
                      <label className="flex flex-col gap-1 text-xs text-slate-400">
                        Off Value
                        <input
                          type="number"
                          value={ctrl.offValue ?? 0}
                          onChange={(e) =>
                            updateControl(ctrl.id, { offValue: Number(e.target.value) })
                          }
                          className="rounded-md bg-slate-900 border border-slate-700 px-2 py-1 font-mono text-xs text-slate-100"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-xs text-slate-400">
                        On Value
                        <input
                          type="number"
                          value={ctrl.onValue ?? 255}
                          onChange={(e) =>
                            updateControl(ctrl.id, { onValue: Number(e.target.value) })
                          }
                          className="rounded-md bg-slate-900 border border-slate-700 px-2 py-1 font-mono text-xs text-slate-100"
                        />
                      </label>
                    </>
                  )}
                </div>
              )}
            </div>
            );
          })}
        </div>

        {/* Interactive Offline Preview */}
        <div className="rounded-lg bg-slate-950 border border-slate-800 p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-200">Live TX Preview (Offline)</h3>
            <span className="text-[10px] font-mono text-emerald-300">No hardware needed</span>
          </div>

          <div className="space-y-2.5">
            {controls.map((ctrl) => {
              if (ctrl.type === 'button') {
                return (
                  <button
                    key={ctrl.id}
                    onClick={() => {
                      const parsed = parseHexTemplate(ctrl.hexTemplate);
                      if (!parsed.ok) {
                        setLastPreviewTx(parsed.error);
                        return;
                      }
                      const tx = buildControlFrame(ctrl);
                      setLastPreviewTx(formatHexBytes(tx));
                    }}
                    className="w-full px-3 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 cursor-pointer"
                  >
                    {ctrl.label}
                  </button>
                );
              }
              if (ctrl.type === 'toggle') {
                const isOn = (previewValues[ctrl.id] ?? 0) === 1;
                return (
                  <label
                    key={ctrl.id}
                    className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs cursor-pointer"
                  >
                    <span>{ctrl.label}</span>
                    <input
                      type="checkbox"
                      checked={isOn}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setPreviewValues((prev) => ({ ...prev, [ctrl.id]: checked ? 1 : 0 }));
                        const parsed = parseHexTemplate(ctrl.hexTemplate);
                        if (!parsed.ok) {
                          setLastPreviewTx(parsed.error);
                          return;
                        }
                        const tx = buildControlFrame(
                          ctrl,
                          checked ? (ctrl.onValue ?? 255) : (ctrl.offValue ?? 0),
                        );
                        setLastPreviewTx(formatHexBytes(tx));
                      }}
                    />
                  </label>
                );
              }
              const val = previewValues[ctrl.id] ?? ctrl.min ?? 0;
              return (
                <div
                  key={ctrl.id}
                  className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 space-y-1.5"
                >
                  <div className="flex justify-between text-xs">
                    <span>{ctrl.label}</span>
                    <span className="font-mono text-slate-300">
                      {val * (ctrl.scale ?? 1)}
                      {ctrl.unit ? ` ${ctrl.unit}` : ''}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label={ctrl.label}
                    min={ctrl.min ?? 0}
                    max={ctrl.max ?? 255}
                    step={ctrl.step ?? 1}
                    value={val}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setPreviewValues((prev) => ({ ...prev, [ctrl.id]: next }));
                      const parsed = parseHexTemplate(ctrl.hexTemplate);
                      if (!parsed.ok) {
                        setLastPreviewTx(parsed.error);
                        return;
                      }
                      const tx = buildControlFrame(ctrl, next);
                      setLastPreviewTx(formatHexBytes(tx));
                    }}
                    className="w-full accent-emerald-400"
                  />
                </div>
              );
            })}
          </div>

          <div
            key={lastPreviewTx ?? 'idle'}
            className={`rounded-md bg-slate-900 border border-slate-800 px-2.5 py-2 font-mono text-xs ${
              lastPreviewTx ? 'tx-flash' : ''
            }`}
          >
            <span className="text-slate-500 mr-2">TX:</span>
            <span className="text-emerald-300 break-all">
              {lastPreviewTx ?? 'Click a button or drag a slider to preview'}
            </span>
          </div>
        </div>
      </div>

      {/* Hosting note + copyable README snippet */}
      <div className="rounded-lg bg-slate-950 border border-slate-800 p-3.5 space-y-2 text-xs text-slate-400">
        <p>
          <strong className="text-slate-200">Note on opening locally:</strong> If your browser
          blocks Web Serial or Web Bluetooth when opening <code className="font-mono">remote.html</code>{' '}
          via <code className="font-mono">file://</code>, serve it from{' '}
          <code className="font-mono">localhost</code> or host it over HTTPS on GitHub Pages.
        </p>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-300 font-medium">GitHub Pages hosting snippet:</span>
          <button
            onClick={handleCopySnippet}
            className="px-2.5 py-1 rounded-md bg-slate-900 border border-slate-700 text-slate-300 hover:border-slate-500 cursor-pointer"
          >
            {copiedSnippet ? 'Copied' : 'Copy README snippet'}
          </button>
        </div>
        <pre className="overflow-x-auto rounded bg-slate-900 p-2.5 font-mono text-[11px] text-slate-300">
          {GITHUB_PAGES_SNIPPET}
        </pre>
      </div>
    </section>
  );
}
