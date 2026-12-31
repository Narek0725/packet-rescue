import { useEffect, useRef, useState } from 'react';
import { LIVE_CAPTURE_PACKET_CAP } from '../engine/captureBuffer';
import { parseHexFrame } from '../engine/hex';
import type { Packet } from '../transports/types';
import { WebSerialAdapter } from '../transports/webSerial';
import {
  BLE_PRESETS,
  type DiscoveredService,
  WebBluetoothAdapter,
} from '../transports/webBluetooth';

export interface LiveCaptureState {
  transport: 'serial' | 'ble';
  baudRate: number;
  serviceUuid: string;
  writeCharUuid: string;
  notifyCharUuid: string;
}

interface LiveCapturePanelProps {
  packets: Packet[];
  labelA: string;
  labelB: string;
  onLabelAChange: (label: string) => void;
  onLabelBChange: (label: string) => void;
  onPacket: (pkt: Packet) => void;
  onClear: () => void;
  onConfigChange?: (config: LiveCaptureState) => void;
  onBackToSamples: () => void;
}

const BAUD_PRESETS = [9600, 19200, 38400, 57600, 115200] as const;

const toHexLine = (bytes: Uint8Array) =>
  Array.from(bytes)
    .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
    .join(' ');

function parseDelimiter(raw: string): { value: number | null; valid: boolean } {
  const trimmed = raw.trim();
  if (!trimmed) return { value: null, valid: true };
  const cleaned = trimmed.replace(/^0x/i, '');
  if (!/^[0-9a-fA-F]{1,2}$/.test(cleaned)) {
    return { value: null, valid: false };
  }
  return { value: parseInt(cleaned, 16), valid: true };
}

function formatHardwareError(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotFoundError') {
      return 'No device selected (picker was cancelled).';
    }
    if (err.name === 'SecurityError') {
      return 'Permission denied. Make sure you are on HTTPS or localhost and clicked the button directly.';
    }
    if (err.name === 'NetworkError') {
      return 'Device connection lost or port is already in use by another app.';
    }
  }
  if (err instanceof Error) return err.message;
  return String(err);
}

export function LiveCapturePanel({
  packets,
  labelA,
  labelB,
  onLabelAChange,
  onLabelBChange,
  onPacket,
  onClear,
  onConfigChange,
  onBackToSamples,
}: LiveCapturePanelProps) {
  const hasSerial = typeof navigator !== 'undefined' && 'serial' in navigator && Boolean(navigator.serial);
  const hasBluetooth =
    typeof navigator !== 'undefined' && 'bluetooth' in navigator && Boolean(navigator.bluetooth);

  const [transport, setTransport] = useState<'serial' | 'ble'>(hasSerial ? 'serial' : 'ble');
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [deviceName, setDeviceName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Recording state
  const [recording, setRecording] = useState<'idle' | 'A' | 'B'>('idle');
  const recordingRef = useRef<'idle' | 'A' | 'B'>('idle');

  const updateRecording = (next: 'idle' | 'A' | 'B') => {
    recordingRef.current = next;
    setRecording(next);
  };

  // Serial settings
  const [baudPreset, setBaudPreset] = useState<string>('115200');
  const [customBaud, setCustomBaud] = useState('250000');
  const [idleTimeoutMs, setIdleTimeoutMs] = useState('30');
  const [delimiterInput, setDelimiterInput] = useState('');

  // BLE settings
  const [optionalServicesInput, setOptionalServicesInput] = useState<string>(
    `${BLE_PRESETS[0].serviceUuid}, ${BLE_PRESETS[1].serviceUuid}`,
  );
  const [namePrefix, setNamePrefix] = useState('');
  const [services, setServices] = useState<DiscoveredService[]>([]);
  const [writeCharUuid, setWriteCharUuid] = useState('');
  const [notifyCharUuid, setNotifyCharUuid] = useState('');

  // Log drawer
  const [logOpen, setLogOpen] = useState(false);
  const [txInput, setTxInput] = useState('');

  const serialRef = useRef<WebSerialAdapter | null>(null);
  const bleRef = useRef<WebBluetoothAdapter | null>(null);
  const onPacketRef = useRef(onPacket);

  useEffect(() => {
    onPacketRef.current = onPacket;
  }, [onPacket]);

  const effectiveBaud =
    baudPreset === 'custom' ? Number(customBaud) : Number(baudPreset);

  const delimiterState = parseDelimiter(delimiterInput);

  useEffect(() => {
    const selectedService =
      services.find((s) =>
        s.characteristics.some((c) => c.uuid === writeCharUuid || c.uuid === notifyCharUuid),
      )?.uuid ??
      optionalServicesInput.split(/[\s,;]+/).find(Boolean) ??
      '';

    onConfigChange?.({
      transport,
      baudRate: Number.isFinite(effectiveBaud) && effectiveBaud > 0 ? effectiveBaud : 115200,
      serviceUuid: selectedService,
      writeCharUuid,
      notifyCharUuid,
    });
  }, [transport, effectiveBaud, services, writeCharUuid, notifyCharUuid, optionalServicesInput, onConfigChange]);

  useEffect(() => {
    const serial = new WebSerialAdapter();
    const ble = new WebBluetoothAdapter();
    serialRef.current = serial;
    bleRef.current = ble;

    const forward = (pkt: Packet) => {
      const rec = recordingRef.current;
      const stamped: Packet =
        pkt.dir === 'rx' && (rec === 'A' || rec === 'B') ? { ...pkt, label: rec } : pkt;
      onPacketRef.current(stamped);
    };

    const unsubSerial = serial.onPacket(forward);
    const unsubBle = ble.onPacket(forward);

    const unsubSerialDisc = serial.onDisconnect(() => {
      setConnected(false);
      recordingRef.current = 'idle';
      setRecording('idle');
      setDeviceName(null);
      setError('Serial device disconnected.');
    });

    const unsubBleDisc = ble.onDisconnect(() => {
      setConnected(false);
      recordingRef.current = 'idle';
      setRecording('idle');
      setDeviceName(null);
      setServices([]);
      setWriteCharUuid('');
      setNotifyCharUuid('');
      setError('Bluetooth device disconnected.');
    });

    return () => {
      unsubSerial();
      unsubBle();
      unsubSerialDisc();
      unsubBleDisc();
      void serial.disconnect();
      void ble.disconnect();
    };
  }, []);

  const handleUpdateSerialFraming = () => {
    const timeout = Number(idleTimeoutMs);
    serialRef.current?.updateFraming({
      idleTimeoutMs: Number.isFinite(timeout) ? timeout : 30,
      delimiterByte: delimiterState.valid ? delimiterState.value : null,
    });
  };

  const handleConnect = async () => {
    setError(null);
    setConnecting(true);
    try {
      if (transport === 'serial') {
        if (!Number.isFinite(effectiveBaud) || effectiveBaud <= 0) {
          throw new Error('Enter a valid positive baud rate.');
        }
        if (!delimiterState.valid) {
          throw new Error('Delimiter must be empty or a single hex byte (e.g. 0x0A, 7E).');
        }
        const timeout = Number(idleTimeoutMs);
        await serialRef.current?.connect({
          baudRate: effectiveBaud,
          idleTimeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : 30,
          delimiterByte: delimiterState.value,
        });
        setConnected(true);
        setDeviceName(`Serial @ ${effectiveBaud} baud`);
      } else {
        const optionalServices = optionalServicesInput
          .split(/[\s,;]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        await bleRef.current?.connect({
          namePrefix: namePrefix.trim() || undefined,
          optionalServices,
        });
        const discovered = bleRef.current?.getDiscoveredServices() ?? [];
        setServices(discovered);
        setDeviceName(bleRef.current?.getDeviceName() ?? 'BLE Device');
        setConnected(true);

        // Auto-select first matching write/notify characteristic when available.
        const allChars = discovered.flatMap((s) => s.characteristics);
        const firstWrite = allChars.find((c) => c.canWrite || c.canWriteWithoutResponse);
        const firstNotify = allChars.find((c) => c.canNotify);
        if (firstWrite) {
          setWriteCharUuid(firstWrite.uuid);
          bleRef.current?.selectWriteCharacteristic(firstWrite.uuid);
        }
        if (firstNotify) {
          setNotifyCharUuid(firstNotify.uuid);
          await bleRef.current?.selectNotifyCharacteristic(firstNotify.uuid);
        }
      }
    } catch (err) {
      setConnected(false);
      setError(formatHardwareError(err));
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    setError(null);
    updateRecording('idle');
    try {
      if (transport === 'serial') {
        await serialRef.current?.disconnect();
      } else {
        await bleRef.current?.disconnect();
        setServices([]);
        setWriteCharUuid('');
        setNotifyCharUuid('');
      }
    } catch (err) {
      setError(formatHardwareError(err));
    } finally {
      setConnected(false);
      setDeviceName(null);
    }
  };

  const handleSendTest = async () => {
    setError(null);
    const parsed = parseHexFrame(txInput);
    if (!parsed.ok) {
      setError(parsed.error ?? 'TX hex is invalid.');
      return;
    }
    const bytes = parsed.bytes;
    try {
      if (transport === 'serial') {
        await serialRef.current?.send(bytes);
      } else {
        await bleRef.current?.send(bytes);
      }
    } catch (err) {
      setError(formatHardwareError(err));
    }
  };

  const appendBlePreset = (uuid: string) => {
    const existing = optionalServicesInput
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!existing.some((e) => e.toLowerCase() === uuid.toLowerCase())) {
      setOptionalServicesInput([...existing, uuid].join(', '));
    }
  };

  const allChars = services.flatMap((s) => s.characteristics);
  const writableChars = allChars.filter((c) => c.canWrite || c.canWriteWithoutResponse);
  const notifiableChars = allChars.filter((c) => c.canNotify);

  const countA = packets.filter((p) => p.label === 'A').length;
  const countB = packets.filter((p) => p.label === 'B').length;
  const recentLog = packets.slice(-40).reverse();

  return (
    <section id="live-capture" className="panel rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Live Device Capture (Web Serial / Web Bluetooth)
          </h2>
          <p className="text-xs text-slate-400">
            Connect directly in the browser with zero drivers, servers, or cloud relays.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setTransport('serial')}
            disabled={connected}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
              transport === 'serial'
                ? 'bg-sky-300 text-slate-950 border-sky-300'
                : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
            } ${connected ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            Web Serial
          </button>
          <button
            onClick={() => setTransport('ble')}
            disabled={connected}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
              transport === 'ble'
                ? 'bg-indigo-300 text-slate-950 border-indigo-300'
                : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
            } ${connected ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            Web Bluetooth
          </button>
        </div>
      </div>

      {/* Unsupported Browser Guardrail */}
      {((transport === 'serial' && !hasSerial) || (transport === 'ble' && !hasBluetooth)) && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200 space-y-1">
          <p className="font-medium">
            {transport === 'serial'
              ? 'Web Serial is not available in this browser.'
              : 'Web Bluetooth is not available in this browser.'}
          </p>
          <p className="text-amber-200/80">
            Use <strong>Chrome</strong> or <strong>Edge</strong> on desktop/Android (or{' '}
            <strong>Bluefy</strong> on iOS for BLE). Safari and Firefox do not support these APIs.{' '}
            <button
              onClick={onBackToSamples}
              className="underline hover:text-white cursor-pointer"
            >
              Switch to Sample Replay mode
            </button>{' '}
            to test the diffing and CRC workflow immediately.
          </p>
        </div>
      )}

      {/* Transport Settings */}
      {transport === 'serial' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-lg bg-slate-950 border border-slate-800 p-3">
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Baud Rate
            <select
              value={baudPreset}
              disabled={connected}
              onChange={(e) => setBaudPreset(e.target.value)}
              className="rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none"
            >
              {BAUD_PRESETS.map((rate) => (
                <option key={rate} value={String(rate)}>
                  {rate}
                </option>
              ))}
              <option value="custom">Custom…</option>
            </select>
          </label>

          {baudPreset === 'custom' && (
            <label className="flex flex-col gap-1 text-xs text-slate-400">
              Custom Baud
              <input
                type="number"
                value={customBaud}
                disabled={connected}
                onChange={(e) => setCustomBaud(e.target.value)}
                min={300}
                className="rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none"
              />
            </label>
          )}

          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Idle Timeout (ms)
            <input
              type="number"
              value={idleTimeoutMs}
              onChange={(e) => setIdleTimeoutMs(e.target.value)}
              onBlur={handleUpdateSerialFraming}
              min={5}
              max={2000}
              className="rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Delimiter Byte (optional)
            <input
              type="text"
              value={delimiterInput}
              onChange={(e) => setDelimiterInput(e.target.value)}
              onBlur={handleUpdateSerialFraming}
              placeholder="e.g. 0x0A, 7E"
              className={`rounded-md bg-slate-900 border px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none ${
                delimiterState.valid ? 'border-slate-700' : 'border-rose-500'
              }`}
            />
          </label>
        </div>
      ) : (
        <div className="space-y-3 rounded-lg bg-slate-950 border border-slate-800 p-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="flex flex-col gap-1 text-xs text-slate-400 md:col-span-2">
              Optional Service UUIDs (comma-separated)
              <input
                type="text"
                value={optionalServicesInput}
                disabled={connected}
                onChange={(e) => setOptionalServicesInput(e.target.value)}
                placeholder="0xFFE0, 6e400001-b5a3-f393-e0a9-e50e24dcca9e"
                className="rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-400">
              Name Prefix Filter (optional)
              <input
                type="text"
                value={namePrefix}
                disabled={connected}
                onChange={(e) => setNamePrefix(e.target.value)}
                placeholder="Leave blank for all"
                className="rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500">Presets:</span>
            {BLE_PRESETS.map((preset) => (
              <button
                key={preset.serviceUuid}
                disabled={connected}
                onClick={() => appendBlePreset(preset.serviceUuid)}
                className="px-2 py-1 rounded-md bg-slate-900 border border-slate-700 text-slate-300 hover:border-slate-500 disabled:opacity-50 cursor-pointer"
              >
                + {preset.label}
              </button>
            ))}
          </div>

          {connected && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
              <label className="flex flex-col gap-1 text-xs text-slate-400">
                Write Characteristic
                <select
                  value={writeCharUuid}
                  onChange={(e) => {
                    setWriteCharUuid(e.target.value);
                    bleRef.current?.selectWriteCharacteristic(e.target.value);
                  }}
                  className="rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none"
                >
                  <option value="">— Select write UUID —</option>
                  {writableChars.map((ch) => (
                    <option key={ch.uuid} value={ch.uuid}>
                      {ch.uuid}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs text-slate-400">
                Notify Characteristic
                <select
                  value={notifyCharUuid}
                  onChange={async (e) => {
                    const uuid = e.target.value;
                    setNotifyCharUuid(uuid);
                    try {
                      await bleRef.current?.selectNotifyCharacteristic(uuid);
                    } catch (err) {
                      setError(formatHardwareError(err));
                    }
                  }}
                  className="rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none"
                >
                  <option value="">— Select notify UUID —</option>
                  {notifiableChars.map((ch) => (
                    <option key={ch.uuid} value={ch.uuid}>
                      {ch.uuid}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </div>
      )}

      {/* Connect + Record Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {!connected ? (
            <button
              onClick={handleConnect}
              disabled={connecting || (transport === 'serial' ? !hasSerial : !hasBluetooth)}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-400 text-slate-950 hover:bg-emerald-300 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
            >
              {connecting ? 'Connecting…' : `Connect ${transport === 'serial' ? 'Serial' : 'BLE'}`}
            </button>
          ) : (
            <button
              onClick={handleDisconnect}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-rose-400/20 text-rose-200 border border-rose-500/40 hover:bg-rose-400/30 transition cursor-pointer"
            >
              Disconnect
            </button>
          )}

          <button
            onClick={() => updateRecording('A')}
            disabled={!connected}
            className={`px-3 py-2 rounded-lg text-xs font-medium border transition ${
              recording === 'A'
                ? 'bg-sky-400 text-slate-950 border-sky-300 font-semibold'
                : 'bg-slate-950 text-sky-300 border-sky-500/40 hover:border-sky-400'
            } disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer`}
          >
            {recording === 'A' ? '● Recording A' : 'Record Action A'}
          </button>

          <button
            onClick={() => updateRecording('B')}
            disabled={!connected}
            className={`px-3 py-2 rounded-lg text-xs font-medium border transition ${
              recording === 'B'
                ? 'bg-orange-400 text-slate-950 border-orange-300 font-semibold'
                : 'bg-slate-950 text-orange-300 border-orange-500/40 hover:border-orange-400'
            } disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer`}
          >
            {recording === 'B' ? '● Recording B' : 'Record Action B'}
          </button>

          <button
            onClick={() => updateRecording('idle')}
            disabled={recording === 'idle'}
            className="px-3 py-2 rounded-lg text-xs bg-slate-950 text-slate-300 border border-slate-700 hover:border-slate-500 disabled:opacity-40 cursor-pointer"
          >
            Stop
          </button>

          <button
            onClick={onClear}
            className="px-3 py-2 rounded-lg text-xs text-slate-400 hover:text-slate-200 border border-slate-800 cursor-pointer"
          >
            Clear Capture
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
          {deviceName && (
            <span className="px-2 py-1 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
              {deviceName}
            </span>
          )}
          <span className="px-2 py-1 rounded bg-slate-950 border border-slate-800">
            A:{countA} · B:{countB} · Total:{packets.length}
            {packets.length >= LIVE_CAPTURE_PACKET_CAP ? ` · latest ${LIVE_CAPTURE_PACKET_CAP}` : ''}
          </span>
        </div>
      </div>

      {/* Editable A/B Labels */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="flex items-center gap-2 text-xs text-sky-300">
          <span className="shrink-0 font-medium">A Label:</span>
          <input
            type="text"
            value={labelA}
            onChange={(e) => onLabelAChange(e.target.value)}
            className="w-full rounded-md bg-slate-950 border border-slate-800 px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-sky-500/60"
          />
        </label>
        <label className="flex items-center gap-2 text-xs text-orange-300">
          <span className="shrink-0 font-medium">B Label:</span>
          <input
            type="text"
            value={labelB}
            onChange={(e) => onLabelBChange(e.target.value)}
            className="w-full rounded-md bg-slate-950 border border-slate-800 px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-orange-500/60"
          />
        </label>
      </div>

      {error && (
        <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/40 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {/* Collapsible TX/RX Log Drawer */}
      <div className="rounded-lg border border-slate-800 bg-slate-950">
        <button
          onClick={() => setLogOpen((v) => !v)}
          className="w-full flex items-center justify-between px-3 py-2 text-xs text-slate-300 hover:bg-slate-900/60 cursor-pointer"
        >
          <span className="font-medium">
            {logOpen ? '▾' : '▸'} TX / RX Log Drawer ({packets.length} frame{packets.length === 1 ? '' : 's'})
          </span>
          <span className="font-mono text-slate-500">Latest 40</span>
        </button>

        {logOpen && (
          <div className="border-t border-slate-800 p-3 space-y-2">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={txInput}
                onChange={(e) => setTxInput(e.target.value)}
                placeholder="Send hex frame (e.g. AA 03 80 00 55 7C)"
                className="flex-1 min-w-[200px] rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:outline-none"
              />
              <button
                onClick={handleSendTest}
                disabled={!connected}
                className="px-3 py-1.5 rounded-md text-xs font-medium bg-slate-800 text-slate-100 border border-slate-700 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
              >
                Send TX
              </button>
            </div>

            <div className="max-h-44 overflow-y-auto font-mono text-xs space-y-1">
              {recentLog.length === 0 ? (
                <p className="text-slate-500 font-sans">No packets captured yet.</p>
              ) : (
                recentLog.map((pkt) => (
                  <div
                    key={pkt.id}
                    className="packet-in flex items-center gap-2 text-slate-300 border-b border-slate-900 pb-0.5"
                  >
                    <span
                      className={`px-1.5 py-0.2 rounded text-[10px] font-sans font-semibold ${
                        pkt.dir === 'tx'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : pkt.label === 'A'
                            ? 'bg-sky-500/20 text-sky-300'
                            : pkt.label === 'B'
                              ? 'bg-orange-500/20 text-orange-300'
                              : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {pkt.dir.toUpperCase()}
                      {pkt.label ? `·${pkt.label}` : ''}
                    </span>
                    <span className="truncate">{toHexLine(pkt.bytes)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
