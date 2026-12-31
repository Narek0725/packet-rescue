import { type ChecksumAlgoId, CRC_PRESETS, type CrcSpec } from '../engine/checksums';
import { formatHexBytes, parseHexFrame } from '../engine/hex';

export { formatHexBytes };

export type RemoteControlType = 'button' | 'slider' | 'toggle';
export type PayloadEncoding = 'u8' | 'u16le' | 'u16be';

export interface RemoteChecksumConfig {
  algoId: ChecksumAlgoId;
  endian: 'NA' | 'LE' | 'BE';
  sliceStart: number;
  sliceEnd: number; // exclusive
  outOffset: number;
}

export interface RemoteControl {
  id: string;
  type: RemoteControlType;
  label: string;
  hexTemplate: string;
  // Optional payload offset encoding (used by slider or toggle)
  payloadOffset?: number;
  encoding?: PayloadEncoding;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  scale?: number;
  // Toggle on/off values (used when type === 'toggle')
  offValue?: number;
  onValue?: number;
  // Optional active checksum rule
  checksum?: RemoteChecksumConfig | null;
}

export interface RemoteProfile {
  title: string;
  transport: 'serial' | 'ble';
  baudRate: number;
  serviceUuid: string;
  writeCharUuid: string;
  notifyCharUuid: string;
  controls: RemoteControl[];
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export interface HexTemplateParseResult {
  ok: boolean;
  bytes: Uint8Array;
  error: string | null;
}

export function parseHexTemplate(template: string): HexTemplateParseResult {
  return parseHexFrame(template);
}

export function checksumFitsFrame(
  checksum: RemoteChecksumConfig,
  frameLength: number,
): boolean {
  const width = checksumWidthBytes(checksum.algoId);
  return (
    checksum.sliceStart >= 0 &&
    checksum.sliceEnd > checksum.sliceStart &&
    checksum.sliceEnd <= frameLength &&
    checksum.outOffset >= 0 &&
    checksum.outOffset + width <= frameLength
  );
}

export function fitChecksumToFrame(
  checksum: RemoteChecksumConfig,
  frameLength: number,
): RemoteChecksumConfig {
  if (checksumFitsFrame(checksum, frameLength)) return checksum;
  const width = checksumWidthBytes(checksum.algoId);
  if (frameLength <= width) return checksum;
  const outOffset = frameLength - width;
  const sliceStart =
    checksum.sliceStart >= 0 && checksum.sliceStart < outOffset ? checksum.sliceStart : 0;
  return {
    ...checksum,
    sliceStart,
    sliceEnd: outOffset,
    outOffset,
  };
}

export function validateRemoteControls(controls: RemoteControl[]): string[] {
  const errors: string[] = [];
  if (controls.length === 0) {
    errors.push('Add at least one control before exporting.');
  }
  const seenIds = new Set<string>();
  for (const control of controls) {
    const id = control.id.trim();
    if (!id) {
      errors.push(`${control.label || 'Control'}: control id is empty.`);
    } else if (seenIds.has(id)) {
      errors.push(`${control.label || id}: control id "${id}" is duplicated.`);
    } else {
      seenIds.add(id);
    }
    const parsed = parseHexTemplate(control.hexTemplate);
    if (!parsed.ok) {
      errors.push(`${control.label || control.id}: ${parsed.error}`);
      continue;
    }
    if (control.checksum && !checksumFitsFrame(control.checksum, parsed.bytes.length)) {
      errors.push(
        `${control.label || control.id}: checksum offsets do not fit this ${parsed.bytes.length}-byte template.`,
      );
    }
  }
  return errors;
}

function safeNumber(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function getCrcSpecByAlgoId(algoId: ChecksumAlgoId): CrcSpec | null {
  if (!algoId.startsWith('crc:')) return null;
  const name = algoId.slice(4);
  return CRC_PRESETS.find((p) => p.name === name) ?? null;
}

function checksumWidthBytes(algoId: ChecksumAlgoId): 1 | 2 | 4 {
  if (algoId === 'xor8' || algoId === 'sum8' || algoId === 'twos8' || algoId === 'ones8') return 1;
  if (algoId === 'sum16' || algoId === 'twos16' || algoId === 'ones16') return 2;
  const spec = getCrcSpecByAlgoId(algoId);
  if (!spec) return 1;
  return (spec.width / 8) as 1 | 2 | 4;
}

function computeSingleChecksumInWorkbench(data: Uint8Array, algoId: ChecksumAlgoId): number {
  const sumBytes = () => {
    let acc = 0;
    for (let i = 0; i < data.length; i++) acc += data[i];
    return acc >>> 0;
  };
  if (algoId === 'xor8') {
    let acc = 0;
    for (let i = 0; i < data.length; i++) acc ^= data[i];
    return acc & 0xff;
  }
  if (algoId === 'sum8') return sumBytes() & 0xff;
  if (algoId === 'twos8') return (-sumBytes()) & 0xff;
  if (algoId === 'ones8') return (~sumBytes()) & 0xff;
  if (algoId === 'sum16') return sumBytes() & 0xffff;
  if (algoId === 'twos16') return (-sumBytes()) & 0xffff;
  if (algoId === 'ones16') return (~sumBytes()) & 0xffff;

  const spec = getCrcSpecByAlgoId(algoId);
  if (!spec) return 0;

  const reflect = (val: number, bits: number) => {
    let out = 0;
    for (let i = 0; i < bits; i++) {
      out = ((out << 1) | (val & 1)) >>> 0;
      val >>>= 1;
    }
    return out >>> 0;
  };

  const mask = spec.width === 32 ? 0xffffffff : (1 << spec.width) - 1;
  const topBit = (1 << (spec.width - 1)) >>> 0;
  let crc = spec.init >>> 0;
  for (let i = 0; i < data.length; i++) {
    let b = data[i];
    if (spec.refIn) b = reflect(b, 8);
    crc = (crc ^ ((b << (spec.width - 8)) >>> 0)) >>> 0;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & topBit) !== 0 ? (((crc << 1) ^ spec.poly) >>> 0) : ((crc << 1) >>> 0);
    }
    crc = (crc & mask) >>> 0;
  }
  if (spec.refOut) crc = reflect(crc, spec.width);
  return ((crc ^ spec.xorOut) & mask) >>> 0;
}

export function buildControlFrame(control: RemoteControl, value?: number): Uint8Array {
  const parsed = parseHexTemplate(control.hexTemplate);
  if (!parsed.ok) return new Uint8Array(0);
  const bytes = parsed.bytes.slice();

  if (value !== undefined && control.payloadOffset !== undefined) {
    const off = control.payloadOffset;
    const enc = control.encoding ?? 'u8';
    const clamped = Math.round(value);
    if (enc === 'u8' && off >= 0 && off < bytes.length) {
      bytes[off] = clamped & 0xff;
    } else if (enc === 'u16le' && off >= 0 && off + 1 < bytes.length) {
      bytes[off] = clamped & 0xff;
      bytes[off + 1] = (clamped >>> 8) & 0xff;
    } else if (enc === 'u16be' && off >= 0 && off + 1 < bytes.length) {
      bytes[off] = (clamped >>> 8) & 0xff;
      bytes[off + 1] = clamped & 0xff;
    }
  }

  const cs = control.checksum;
  if (cs && cs.sliceStart >= 0 && cs.sliceEnd > cs.sliceStart && cs.sliceEnd <= bytes.length) {
    const width = checksumWidthBytes(cs.algoId);
    if (cs.outOffset >= 0 && cs.outOffset + width <= bytes.length) {
      const val = computeSingleChecksumInWorkbench(
        bytes.subarray(cs.sliceStart, cs.sliceEnd),
        cs.algoId,
      );
      const view = new DataView(bytes.buffer, bytes.byteOffset + cs.outOffset, width);
      if (width === 1) view.setUint8(0, val & 0xff);
      else if (width === 2) view.setUint16(0, val & 0xffff, cs.endian === 'LE');
      else view.setUint32(0, val >>> 0, cs.endian === 'LE');
    }
  }

  return bytes;
}

function generateChecksumRuntimeJs(): string {
  const crcSpecs: Record<string, Omit<CrcSpec, 'name'>> = {};
  for (const spec of CRC_PRESETS) {
    crcSpecs[`crc:${spec.name}`] = {
      width: spec.width,
      poly: spec.poly,
      init: spec.init,
      refIn: spec.refIn,
      refOut: spec.refOut,
      xorOut: spec.xorOut,
    };
  }

  return `var CRC_SPECS = ${safeJsonForScript(crcSpecs)};
function checksumWidthBytes(algoId) {
  if (algoId === 'xor8' || algoId === 'sum8' || algoId === 'twos8' || algoId === 'ones8') return 1;
  if (algoId === 'sum16' || algoId === 'twos16' || algoId === 'ones16') return 2;
  var spec = CRC_SPECS[algoId];
  return spec ? (spec.width / 8) : 1;
}
function reflectBits(val, bits) {
  var out = 0;
  for (var i = 0; i < bits; i++) {
    out = ((out << 1) | (val & 1)) >>> 0;
    val >>>= 1;
  }
  return out >>> 0;
}
function computeCrc(data, s) {
  var mask = s.width === 32 ? 0xffffffff : (1 << s.width) - 1;
  var topBit = (1 << (s.width - 1)) >>> 0;
  var crc = s.init >>> 0;
  for (var i = 0; i < data.length; i++) {
    var b = s.refIn ? reflectBits(data[i], 8) : data[i];
    crc = (crc ^ ((b << (s.width - 8)) >>> 0)) >>> 0;
    for (var bit = 0; bit < 8; bit++) {
      crc = (crc & topBit) !== 0 ? (((crc << 1) ^ s.poly) >>> 0) : ((crc << 1) >>> 0);
    }
    crc = (crc & mask) >>> 0;
  }
  if (s.refOut) crc = reflectBits(crc, s.width);
  return ((crc ^ s.xorOut) & mask) >>> 0;
}
function computeChecksum(algoId, d) {
  if (!algoId || !d) return 0;
  if (algoId === 'xor8') {
    var xorAcc = 0;
    for (var i = 0; i < d.length; i++) xorAcc ^= d[i];
    return xorAcc & 0xff;
  }
  if (algoId === 'sum8' || algoId === 'twos8' || algoId === 'ones8' || algoId === 'sum16' || algoId === 'twos16' || algoId === 'ones16') {
    var acc = 0;
    for (var j = 0; j < d.length; j++) acc += d[j];
    if (algoId === 'sum8') return acc & 0xff;
    if (algoId === 'twos8') return (-acc) & 0xff;
    if (algoId === 'ones8') return (~acc) & 0xff;
    if (algoId === 'sum16') return acc & 0xffff;
    if (algoId === 'twos16') return (-acc) & 0xffff;
    return (~acc) & 0xffff;
  }
  var spec = CRC_SPECS[algoId];
  return spec ? computeCrc(d, spec) : 0;
}`;
}

export function buildRemoteHtml(profile: RemoteProfile): string {
  const safeTitle = escapeHtml(profile.title.trim() || 'Packet Rescue Remote');

  // Keep each control's checksum rule so preview and the exported remote match.
  const embeddedProfile = {
    title: profile.title.trim() || 'Packet Rescue Remote',
    transport: profile.transport,
    baudRate: profile.baudRate || 115200,
    serviceUuid: profile.serviceUuid.trim(),
    writeCharUuid: profile.writeCharUuid.trim(),
    notifyCharUuid: profile.notifyCharUuid.trim(),
    controls: profile.controls.map((c) => ({
      ...c,
      checksum: c.checksum ?? null,
    })),
  };

  const checksumFnSource = generateChecksumRuntimeJs();

  const transportJs =
    profile.transport === 'serial'
      ? `var port = null;
var reader = null;
async function connectDevice() {
  if (!navigator.serial) {
    setError('Web Serial is not supported in this browser. Use desktop Chrome or Edge.');
    return;
  }
  setError('');
  try {
    port = await navigator.serial.requestPort();
    await port.open({ baudRate: PROFILE.baudRate });
    setConnected(true, 'Serial @ ' + PROFILE.baudRate + ' baud');
    readLoop();
  } catch (err) {
    setError(err && err.message ? err.message : String(err));
  }
}
async function readLoop() {
  if (!port || !port.readable) return;
  reader = port.readable.getReader();
  try {
    while (true) {
      var res = await reader.read();
      if (res.done) break;
      if (res.value && res.value.length) appendLog('RX', res.value);
    }
  } catch (_) {
  } finally {
    try { reader.releaseLock(); } catch (_) {}
    reader = null;
  }
}
async function sendBytes(bytes) {
  if (!port || !port.writable) {
    setError('Connect the device before sending.');
    return;
  }
  setError('');
  appendLog('TX', bytes);
  var writer = port.writable.getWriter();
  try {
    await writer.write(bytes);
  } catch (err) {
    setError(err && err.message ? err.message : String(err));
  } finally {
    writer.releaseLock();
  }
}
async function disconnectDevice() {
  if (reader) { try { await reader.cancel(); } catch (_) {} }
  if (port) { try { await port.close(); } catch (_) {} port = null; }
  setConnected(false, 'Disconnected');
}`
      : `var bleDevice = null;
var writeChar = null;
var notifyChar = null;
function normalizeUuid(u) {
  if (!u) return '';
  if (/^0x[0-9a-f]{4,8}$/i.test(u)) return parseInt(u, 16);
  if (/^[0-9a-f]{4}$/i.test(u)) return parseInt(u, 16);
  return u.toLowerCase();
}
async function connectDevice() {
  if (!navigator.bluetooth) {
    setError('Web Bluetooth is not supported in this browser. Use Chrome, Edge, or Bluefy (iOS).');
    return;
  }
  setError('');
  try {
    var optionalServices = PROFILE.serviceUuid ? [normalizeUuid(PROFILE.serviceUuid)] : [];
    bleDevice = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: optionalServices
    });
    bleDevice.addEventListener('gattserverdisconnected', function () {
      setConnected(false, 'Disconnected');
    });
    var server = await bleDevice.gatt.connect();
    var service = PROFILE.serviceUuid
      ? await server.getPrimaryService(normalizeUuid(PROFILE.serviceUuid))
      : (await server.getPrimaryServices())[0];
    var chars = await service.getCharacteristics();
    writeChar = PROFILE.writeCharUuid
      ? await service.getCharacteristic(normalizeUuid(PROFILE.writeCharUuid))
      : chars.find(function (c) { return c.properties.write || c.properties.writeWithoutResponse; });
    notifyChar = PROFILE.notifyCharUuid
      ? await service.getCharacteristic(normalizeUuid(PROFILE.notifyCharUuid))
      : chars.find(function (c) { return c.properties.notify || c.properties.indicate; });
    if (notifyChar) {
      notifyChar.addEventListener('characteristicvaluechanged', function (ev) {
        var v = ev.target && ev.target.value;
        if (!v) return;
        appendLog('RX', new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength)));
      });
      await notifyChar.startNotifications();
    }
    setConnected(true, bleDevice.name || 'BLE Device');
  } catch (err) {
    setError(err && err.message ? err.message : String(err));
  }
}
async function sendBytes(bytes) {
  if (!writeChar) {
    setError('Connect the device before sending.');
    return;
  }
  setError('');
  appendLog('TX', bytes);
  try {
    if (writeChar.properties.writeWithoutResponse && !writeChar.properties.write) {
      await writeChar.writeValueWithoutResponse(bytes);
    } else {
      await writeChar.writeValueWithResponse(bytes);
    }
  } catch (err) {
    setError(err && err.message ? err.message : String(err));
  }
}
async function disconnectDevice() {
  if (notifyChar) { try { await notifyChar.stopNotifications(); } catch (_) {} notifyChar = null; }
  writeChar = null;
  if (bleDevice && bleDevice.gatt && bleDevice.gatt.connected) bleDevice.gatt.disconnect();
  bleDevice = null;
  setConnected(false, 'Disconnected');
}`;

  const controlsHtml = profile.controls
    .map((ctrl) => {
      const label = escapeHtml(ctrl.label);
      const id = escapeHtml(ctrl.id);
      if (ctrl.type === 'button') {
        return `<button class="ctrl-btn" data-id="${id}">${label}</button>`;
      }
      if (ctrl.type === 'toggle') {
        return `<div class="ctrl-row">
  <span>${label}</span>
  <label class="switch">
    <input type="checkbox" data-toggle="${id}" />
    <span class="slider-round"></span>
  </label>
</div>`;
      }
      const min = safeNumber(ctrl.min, 0);
      const max = safeNumber(ctrl.max, 255);
      const step = safeNumber(ctrl.step, 1);
      const scale = safeNumber(ctrl.scale, 1);
      const unit = escapeHtml(ctrl.unit ?? '');
      return `<div class="ctrl-slider">
  <div class="ctrl-slider-head">
    <span>${label}</span>
    <span class="mono" data-val="${id}">${(min * scale).toString()}${unit ? ' ' + unit : ''}</span>
  </div>
  <input type="range" min="${min}" max="${max}" step="${step}" value="${min}" data-slider="${id}" />
</div>`;
    })
    .join('\n      ');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${safeTitle}</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: #020617;
    color: #e2e8f0;
    font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    padding: 20px;
  }
  .wrap { max-width: 560px; margin: 0 auto; display: grid; gap: 14px; }
  .card {
    background: #0f172a;
    border: 1px solid #1e293b;
    border-radius: 12px;
    padding: 16px;
  }
  h1 { margin: 0; font-size: 20px; }
  .sub { margin: 4px 0 0; font-size: 12px; color: #94a3b8; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
  .status {
    font-size: 12px;
    padding: 4px 10px;
    border-radius: 999px;
    background: #1e293b;
    color: #cbd5e1;
  }
  .status.on { background: rgba(16,185,129,0.18); color: #6ee7b7; border: 1px solid rgba(16,185,129,0.4); }
  button {
    border: 1px solid #334155;
    background: #1e293b;
    color: #f8fafc;
    border-radius: 8px;
    padding: 10px 14px;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
  }
  button.primary { background: #34d399; color: #020617; border-color: #34d399; }
  button.danger { background: rgba(244,63,94,0.16); color: #fda4af; border-color: rgba(244,63,94,0.4); }
  button:hover { filter: brightness(1.08); }
  .controls { display: grid; gap: 10px; }
  .ctrl-btn { width: 100%; }
  .ctrl-row {
    display: flex; align-items: center; justify-content: space-between;
    background: #020617; border: 1px solid #1e293b; border-radius: 8px; padding: 10px 12px;
  }
  .ctrl-slider {
    background: #020617; border: 1px solid #1e293b; border-radius: 8px; padding: 10px 12px;
    display: grid; gap: 8px;
  }
  .ctrl-slider-head { display: flex; justify-content: space-between; font-size: 13px; }
  input[type="range"] { width: 100%; accent-color: #34d399; }
  .switch { position: relative; display: inline-block; width: 46px; height: 26px; }
  .switch input { opacity: 0; width: 0; height: 0; }
  .slider-round {
    position: absolute; cursor: pointer; inset: 0; background: #334155;
    border-radius: 999px; transition: .15s;
  }
  .slider-round:before {
    content: ""; position: absolute; height: 20px; width: 20px; left: 3px; bottom: 3px;
    background: #f8fafc; border-radius: 50%; transition: .15s;
  }
  .switch input:checked + .slider-round { background: #34d399; }
  .switch input:checked + .slider-round:before { transform: translateX(20px); }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  .error {
    display: none; font-size: 12px; color: #fda4af;
    background: rgba(244,63,94,0.12); border: 1px solid rgba(244,63,94,0.35);
    border-radius: 8px; padding: 8px 10px;
  }
  .log {
    max-height: 180px; overflow-y: auto; background: #020617;
    border: 1px solid #1e293b; border-radius: 8px; padding: 8px; font-size: 12px;
  }
  .log-line { display: flex; gap: 8px; padding: 2px 0; border-bottom: 1px solid #0f172a; }
  .tag { font-weight: 700; min-width: 24px; }
  .tag.TX { color: #34d399; }
  .tag.RX { color: #38bdf8; }
  footer { text-align: center; font-size: 11px; color: #64748b; padding-top: 6px; }
</style>
</head>
<body>
<div class="wrap">
  <div class="card">
    <div class="row">
      <div>
        <h1>${safeTitle}</h1>
        <p class="sub">Transport: ${profile.transport === 'serial' ? 'Web Serial' : 'Web Bluetooth'} · Zero-server offline remote</p>
      </div>
      <span id="status" class="status">Disconnected</span>
    </div>
    <div class="row" style="margin-top:12px;">
      <button id="connectBtn" class="primary">Connect</button>
      <button id="disconnectBtn" class="danger" style="display:none;">Disconnect</button>
    </div>
    <div id="errorBox" class="error" style="margin-top:10px;"></div>
  </div>

  <div class="card">
    <div class="controls">
      ${controlsHtml}
    </div>
  </div>

  <div class="card">
    <div class="row" style="margin-bottom:8px;">
      <strong style="font-size:13px;">TX / RX Log</strong>
      <button id="clearLogBtn" style="padding:4px 10px;font-size:12px;">Clear</button>
    </div>
    <div id="log" class="log mono"></div>
  </div>

  <footer>Exported with Packet Rescue Workbench — local-first hardware tool</footer>
</div>
<script>
var PROFILE = ${safeJsonForScript(embeddedProfile)};
${checksumFnSource}

function parseHex(str) {
  var trimmed = String(str || '').trim();
  if (!trimmed) return new Uint8Array(0);
  var tokens = trimmed.split(/[\\s,;:|]+/).filter(Boolean);
  var bytes = [];
  for (var t = 0; t < tokens.length; t++) {
    var token = tokens[t];
    var hasPrefix = /^0x/i.test(token);
    var hex = hasPrefix ? token.slice(2) : token;
    if (!hex || !/^[0-9a-fA-F]+$/.test(hex)) return new Uint8Array(0);
    if (hasPrefix && hex.length === 1) {
      bytes.push(parseInt(hex, 16));
      continue;
    }
    if (hex.length % 2 !== 0) return new Uint8Array(0);
    for (var j = 0; j < hex.length; j += 2) bytes.push(parseInt(hex.slice(j, j + 2), 16));
  }
  var out = new Uint8Array(bytes.length);
  for (var k = 0; k < bytes.length; k++) out[k] = bytes[k];
  return out;
}
function toHex(bytes) {
  return Array.from(bytes).map(function (b) { return b.toString(16).toUpperCase().padStart(2, '0'); }).join(' ');
}
function buildFrame(ctrl, value) {
  var bytes = parseHex(ctrl.hexTemplate);
  if (value !== undefined && ctrl.payloadOffset !== undefined) {
    var off = ctrl.payloadOffset;
    var enc = ctrl.encoding || 'u8';
    var v = Math.round(value);
    if (enc === 'u8' && off >= 0 && off < bytes.length) {
      bytes[off] = v & 0xff;
    } else if (enc === 'u16le' && off >= 0 && off + 1 < bytes.length) {
      bytes[off] = v & 0xff;
      bytes[off + 1] = (v >>> 8) & 0xff;
    } else if (enc === 'u16be' && off >= 0 && off + 1 < bytes.length) {
      bytes[off] = (v >>> 8) & 0xff;
      bytes[off + 1] = v & 0xff;
    }
  }
  if (ctrl.checksum) {
    var cs = ctrl.checksum;
    var w = checksumWidthBytes(cs.algoId);
    if (cs.sliceStart >= 0 && cs.sliceEnd > cs.sliceStart && cs.sliceEnd <= bytes.length && cs.outOffset + w <= bytes.length) {
      var val = computeChecksum(cs.algoId, bytes.subarray(cs.sliceStart, cs.sliceEnd));
      var view = new DataView(bytes.buffer, bytes.byteOffset + cs.outOffset, w);
      if (w === 1) view.setUint8(0, val & 0xff);
      else if (w === 2) view.setUint16(0, val & 0xffff, cs.endian === 'LE');
      else view.setUint32(0, val >>> 0, cs.endian === 'LE');
    }
  }
  return bytes;
}

var statusEl = document.getElementById('status');
var connectBtn = document.getElementById('connectBtn');
var disconnectBtn = document.getElementById('disconnectBtn');
var errorBox = document.getElementById('errorBox');
var logEl = document.getElementById('log');

function setError(msg) {
  errorBox.textContent = msg || '';
  errorBox.style.display = msg ? 'block' : 'none';
}
function setConnected(isOn, label) {
  statusEl.textContent = label || (isOn ? 'Connected' : 'Disconnected');
  statusEl.className = isOn ? 'status on' : 'status';
  connectBtn.style.display = isOn ? 'none' : 'inline-block';
  disconnectBtn.style.display = isOn ? 'inline-block' : 'none';
}
function appendLog(dir, bytes) {
  var row = document.createElement('div');
  row.className = 'log-line';
  var tag = document.createElement('span');
  tag.className = 'tag ' + dir;
  tag.textContent = dir;
  var txt = document.createElement('span');
  txt.textContent = toHex(bytes);
  row.appendChild(tag);
  row.appendChild(txt);
  logEl.prepend(row);
  while (logEl.children.length > 60) logEl.removeChild(logEl.lastChild);
}

${transportJs}

connectBtn.addEventListener('click', connectDevice);
disconnectBtn.addEventListener('click', disconnectDevice);
document.getElementById('clearLogBtn').addEventListener('click', function () { logEl.textContent = ''; });

PROFILE.controls.forEach(function (ctrl) {
  if (ctrl.type === 'button') {
    var btn = document.querySelector('button[data-id="' + ctrl.id + '"]');
    if (btn) btn.addEventListener('click', function () { sendBytes(buildFrame(ctrl)); });
  } else if (ctrl.type === 'toggle') {
    var inp = document.querySelector('input[data-toggle="' + ctrl.id + '"]');
    if (inp) inp.addEventListener('change', function () {
      var val = inp.checked ? (ctrl.onValue ?? 255) : (ctrl.offValue ?? 0);
      sendBytes(buildFrame(ctrl, val));
    });
  } else if (ctrl.type === 'slider') {
    var sl = document.querySelector('input[data-slider="' + ctrl.id + '"]');
    var lbl = document.querySelector('[data-val="' + ctrl.id + '"]');
    if (sl) {
      sl.addEventListener('input', function () {
        var raw = Number(sl.value);
        if (lbl) lbl.textContent = (raw * (ctrl.scale || 1)) + (ctrl.unit ? ' ' + ctrl.unit : '');
        sendBytes(buildFrame(ctrl, raw));
      });
    }
  }
});
</script>
</body>
</html>
`;
}
