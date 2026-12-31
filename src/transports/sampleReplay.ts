import { parseHexFrame } from '../engine/hex';
import type { Packet, TransportAdapter } from './types';

export interface SampleCapture {
  id: string;
  name: string;
  description: string;
  actionALabel: string;
  actionBLabel: string;
  hint: string;
  framesA: string[];
  framesB: string[];
}

export function parseHex(hex: string): Uint8Array {
  const parsed = parseHexFrame(hex);
  if (!parsed.ok) {
    throw new Error(parsed.error ?? `Invalid hex in "${hex}"`);
  }
  return parsed.bytes;
}

export function packetsFromSample(sample: SampleCapture): Packet[] {
  let seq = 0;
  const packets: Packet[] = [];

  for (const hex of sample.framesA) {
    packets.push({
      id: `${sample.id}-A-${seq}`,
      ts: seq * 20,
      dir: 'rx',
      bytes: parseHex(hex),
      label: 'A',
    });
    seq += 1;
  }

  for (const hex of sample.framesB) {
    packets.push({
      id: `${sample.id}-B-${seq}`,
      ts: seq * 20,
      dir: 'rx',
      bytes: parseHex(hex),
      label: 'B',
    });
    seq += 1;
  }

  return packets;
}

/** Recorded USB-serial dump of the LED protocol, with timestamps and RX prefixes. */
export const RECORDED_LED_LOG = {
  labelA: 'Light off, serial dump',
  labelB: 'Brightness, serial dump',
  rawA: ['12:04:11.102 RX AA 03 00 00 55 FC', '12:04:11.140 RX AA 03 00 00 55 FC'].join('\n'),
  rawB: ['12:04:18.441 RX AA 03 80 00 55 7C', '12:04:18.902 RX AA 03 FF 00 55 03'].join('\n'),
};

export const SAMPLES: SampleCapture[] = [
  {
    id: 'led-strip',
    name: 'LED Strip (XOR)',
    description: '6-byte brightness command with a trailing 1-byte XOR checksum.',
    actionALabel: 'Light Off (0%)',
    actionBLabel: 'Bright (50% / 100%)',
    hint: 'Byte 2 is brightness (0x00 vs 0x80, 0xFF). Byte 5 is XOR of bytes 0..4.',
    framesA: [
      'AA 03 00 00 55 FC',
      'AA 03 00 00 55 FC',
    ],
    framesB: [
      'AA 03 80 00 55 7C',
      'AA 03 FF 00 55 03',
    ],
  },
  {
    id: 'scooter-telemetry',
    name: 'E-Scooter (Counter + Sum)',
    description: '7-byte telemetry with rolling seq counter, uint16 LE speed, and Sum mod 256.',
    actionALabel: 'Stopped (0.0 km/h)',
    actionBLabel: 'Cruising (28.0 km/h)',
    hint: 'Byte 2 increments every frame (+1). Bytes 3–4 are 280 (0x0118) in little-endian. Byte 6 is Sum mod 256.',
    framesA: [
      '55 AA 01 00 00 18 18',
      '55 AA 02 00 00 18 19',
      '55 AA 03 00 00 18 1A',
    ],
    framesB: [
      '55 AA 04 18 01 18 34',
      '55 AA 05 18 01 18 35',
      '55 AA 06 18 01 18 36',
    ],
  },
  {
    id: 'modbus-rtu',
    name: 'Modbus RTU (CRC-16)',
    description: '8-byte register write command with trailing CRC-16/MODBUS (LSB first).',
    actionALabel: 'Value 0',
    actionBLabel: 'Values 1, 2, 3',
    hint: 'Byte 5 holds the written value (0 → 1, 2, 3). Bytes 6–7 are CRC-16/MODBUS little-endian.',
    framesA: [
      '01 06 00 01 00 00 D8 0A',
      '01 06 00 01 00 00 D8 0A',
    ],
    framesB: [
      '01 06 00 01 00 01 19 CA',
      '01 06 00 01 00 02 59 CB',
      '01 06 00 01 00 03 98 0B',
    ],
  },
  {
    id: 'ble-thermometer',
    name: 'BLE Thermometer (CRC-8)',
    description: '5-byte sensor notify with a rolling sequence, uint16 BE temperature in tenths, and CRC-8/SMBUS.',
    actionALabel: 'Room (21.0 °C)',
    actionBLabel: 'Warm (27.0 °C)',
    hint: 'Byte 1 increments every frame. Bytes 2–3 are temperature × 10 in big-endian (210 vs 270). Byte 4 is CRC-8/SMBUS.',
    framesA: ['A5 01 00 D2 EA', 'A5 02 00 D2 57'],
    framesB: ['A5 03 01 0E 33', 'A5 04 01 0E 25'],
  },
];

export class SampleReplayAdapter implements TransportAdapter {
  readonly kind = 'sample' as const;
  private listeners = new Set<(pkt: Packet) => void>();

  async connect(): Promise<void> {
    // No hardware needed for sample replay mode.
  }

  async disconnect(): Promise<void> {
    // Nothing to close.
  }

  async send(bytes: Uint8Array): Promise<void> {
    this.emit({
      id: `tx-${performance.now()}-${Math.random().toString(16).slice(2, 6)}`,
      ts: performance.now(),
      dir: 'tx',
      bytes,
    });
  }

  onPacket(cb: (pkt: Packet) => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  loadSample(sample: SampleCapture): void {
    let seq = 0;
    const baseTs = performance.now();

    for (const hex of sample.framesA) {
      this.emit({
        id: `${sample.id}-A-${seq++}`,
        ts: baseTs + seq * 20,
        dir: 'rx',
        bytes: parseHex(hex),
        label: 'A',
      });
    }

    for (const hex of sample.framesB) {
      this.emit({
        id: `${sample.id}-B-${seq++}`,
        ts: baseTs + seq * 20,
        dir: 'rx',
        bytes: parseHex(hex),
        label: 'B',
      });
    }
  }

  private emit(pkt: Packet): void {
    for (const cb of this.listeners) {
      cb(pkt);
    }
  }
}