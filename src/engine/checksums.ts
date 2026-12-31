export type ChecksumAlgoId =
  | 'xor8'
  | 'sum8'
  | 'twos8'
  | 'ones8'
  | 'sum16'
  | 'twos16'
  | 'ones16'
  | `crc:${string}`;

export interface CrcSpec {
  name: string;
  width: 8 | 16 | 32;
  poly: number;
  init: number;
  refIn: boolean;
  refOut: boolean;
  xorOut: number;
}

export interface ChecksumMatch {
  algoId: ChecksumAlgoId;
  name: string;
  widthBytes: 1 | 2 | 4;
  endian: 'NA' | 'LE' | 'BE';
  sliceStart: number;
  sliceEnd: number; // exclusive
  outOffset: number;
  distinctValues: number;
  frameCount: number;
  confidence: 'high' | 'medium' | 'low';
}

export const CRC_PRESETS: CrcSpec[] = [
  { name: 'CRC-8/SMBUS', width: 8, poly: 0x07, init: 0x00, refIn: false, refOut: false, xorOut: 0x00 },
  { name: 'CRC-8/MAXIM-DOW', width: 8, poly: 0x31, init: 0x00, refIn: true, refOut: true, xorOut: 0x00 },
  { name: 'CRC-8/ROHC', width: 8, poly: 0x07, init: 0xff, refIn: true, refOut: true, xorOut: 0x00 },
  { name: 'CRC-8/ITU', width: 8, poly: 0x07, init: 0x00, refIn: false, refOut: false, xorOut: 0x55 },
  { name: 'CRC-16/MODBUS', width: 16, poly: 0x8005, init: 0xffff, refIn: true, refOut: true, xorOut: 0x0000 },
  { name: 'CRC-16/CCITT-FALSE', width: 16, poly: 0x1021, init: 0xffff, refIn: false, refOut: false, xorOut: 0x0000 },
  { name: 'CRC-16/XMODEM', width: 16, poly: 0x1021, init: 0x0000, refIn: false, refOut: false, xorOut: 0x0000 },
  { name: 'CRC-16/ARC', width: 16, poly: 0x8005, init: 0x0000, refIn: true, refOut: true, xorOut: 0x0000 },
  { name: 'CRC-16/KERMIT', width: 16, poly: 0x1021, init: 0x0000, refIn: true, refOut: true, xorOut: 0x0000 },
  { name: 'CRC-16/X25', width: 16, poly: 0x1021, init: 0xffff, refIn: true, refOut: true, xorOut: 0xffff },
  { name: 'CRC-16/USB', width: 16, poly: 0x8005, init: 0xffff, refIn: true, refOut: true, xorOut: 0xffff },
  { name: 'CRC-32/ISO-HDLC', width: 32, poly: 0x04c11db7, init: 0xffffffff, refIn: true, refOut: true, xorOut: 0xffffffff },
  { name: 'CRC-32/MPEG-2', width: 32, poly: 0x04c11db7, init: 0xffffffff, refIn: false, refOut: false, xorOut: 0x00000000 },
  { name: 'CRC-32/JAMCRC', width: 32, poly: 0x04c11db7, init: 0xffffffff, refIn: true, refOut: true, xorOut: 0x00000000 },
];

function reflect(val: number, bits: number): number {
  let out = 0;
  for (let i = 0; i < bits; i++) {
    out = ((out << 1) | (val & 1)) >>> 0;
    val >>>= 1;
  }
  return out >>> 0;
}

export function computeCrc(data: Uint8Array, spec: CrcSpec): number {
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

function readTrailing(
  frame: Uint8Array,
  outOffset: number,
  widthBytes: 1 | 2 | 4,
  endian: 'NA' | 'LE' | 'BE',
): number {
  const view = new DataView(frame.buffer, frame.byteOffset + outOffset, widthBytes);
  if (widthBytes === 1) return view.getUint8(0);
  if (widthBytes === 2) return view.getUint16(0, endian === 'LE');
  return view.getUint32(0, endian === 'LE');
}

function confidenceFor(widthBytes: 1 | 2 | 4, distinctValues: number): 'high' | 'medium' | 'low' {
  if (distinctValues < 2) return 'low';
  if (widthBytes >= 2 || distinctValues >= 3) return 'high';
  return 'medium';
}

interface AlgoCandidate {
  algoId: ChecksumAlgoId;
  name: string;
  widthBytes: 1 | 2 | 4;
  compute: (data: Uint8Array) => number;
}

const sumBytes = (data: Uint8Array): number => {
  let acc = 0;
  for (let i = 0; i < data.length; i++) acc += data[i];
  return acc >>> 0;
};

const xorBytes = (data: Uint8Array): number => {
  let acc = 0;
  for (let i = 0; i < data.length; i++) acc ^= data[i];
  return acc & 0xff;
};

const ALGO_CANDIDATES: AlgoCandidate[] = [
  { algoId: 'xor8', name: 'XOR-8', widthBytes: 1, compute: xorBytes },
  { algoId: 'sum8', name: 'Sum mod 256', widthBytes: 1, compute: (d) => sumBytes(d) & 0xff },
  { algoId: 'twos8', name: "2's Complement (8-bit)", widthBytes: 1, compute: (d) => (-sumBytes(d)) & 0xff },
  { algoId: 'ones8', name: "1's Complement (8-bit)", widthBytes: 1, compute: (d) => (~sumBytes(d)) & 0xff },
  { algoId: 'sum16', name: 'Sum-16', widthBytes: 2, compute: (d) => sumBytes(d) & 0xffff },
  { algoId: 'twos16', name: "2's Complement (16-bit)", widthBytes: 2, compute: (d) => (-sumBytes(d)) & 0xffff },
  { algoId: 'ones16', name: "1's Complement (16-bit)", widthBytes: 2, compute: (d) => (~sumBytes(d)) & 0xffff },
  ...CRC_PRESETS.map((spec) => ({
    algoId: `crc:${spec.name}` as ChecksumAlgoId,
    name: spec.name,
    widthBytes: (spec.width / 8) as 1 | 2 | 4,
    compute: (d: Uint8Array) => computeCrc(d, spec),
  })),
];

export function computeChecksumValue(data: Uint8Array, algoId: ChecksumAlgoId): number {
  const algo = ALGO_CANDIDATES.find((c) => c.algoId === algoId);
  if (!algo) throw new Error(`Unknown checksum algorithm: ${algoId}`);
  return algo.compute(data);
}

export function findChecksumMatches(frames: Uint8Array[]): ChecksumMatch[] {
  if (frames.length < 2) return [];

  const frameLength = frames[0].length;
  const aligned = frames.filter((f) => f.length === frameLength);
  if (aligned.length < 2) return [];

  const matches: ChecksumMatch[] = [];
  const widths: (1 | 2 | 4)[] = [1, 2, 4];

  for (const widthBytes of widths) {
    const outOffset = frameLength - widthBytes;
    if (outOffset < 2) continue;

    const endians: ('NA' | 'LE' | 'BE')[] = widthBytes === 1 ? ['NA'] : ['LE', 'BE'];
    const maxStart = Math.min(4, outOffset - 2);
    const algos = ALGO_CANDIDATES.filter((a) => a.widthBytes === widthBytes);

    for (const endian of endians) {
      const expectedPerFrame = aligned.map((f) => readTrailing(f, outOffset, widthBytes, endian));
      const distinctValues = new Set(expectedPerFrame).size;

      for (let sliceStart = 0; sliceStart <= maxStart; sliceStart++) {
        for (const algo of algos) {
          let allMatch = true;
          for (let i = 0; i < aligned.length; i++) {
            const slice = aligned[i].subarray(sliceStart, outOffset);
            if (algo.compute(slice) !== expectedPerFrame[i]) {
              allMatch = false;
              break;
            }
          }

          if (allMatch) {
            matches.push({
              algoId: algo.algoId,
              name: algo.name,
              widthBytes,
              endian,
              sliceStart,
              sliceEnd: outOffset,
              outOffset,
              distinctValues,
              frameCount: aligned.length,
              confidence: confidenceFor(widthBytes, distinctValues),
            });
          }
        }
      }
    }
  }

  const confRank = { high: 3, medium: 2, low: 1 };
  matches.sort((a, b) => {
    if (confRank[b.confidence] !== confRank[a.confidence]) {
      return confRank[b.confidence] - confRank[a.confidence];
    }
    if (b.widthBytes !== a.widthBytes) return b.widthBytes - a.widthBytes;
    if (a.sliceStart !== b.sliceStart) return a.sliceStart - b.sliceStart;
    return b.distinctValues - a.distinctValues;
  });

  return matches;
}