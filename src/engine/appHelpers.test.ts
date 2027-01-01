import { describe, expect, it } from 'vitest';
import {
  getUniqueSlices,
  parseNumericInput,
  sliceHex,
  toBin,
  toHex,
} from './appHelpers';
import type { Packet } from '../transports/types';

const pkt = (id: string, bytes: number[]): Packet => ({
  id,
  ts: 0,
  dir: 'rx',
  bytes: new Uint8Array(bytes),
});

describe('appHelpers', () => {
  it('formats hex and binary bytes', () => {
    expect(toHex(0x0a)).toBe('0A');
    expect(toBin(5)).toBe('00000101');
    expect(sliceHex(new Uint8Array([0xaa, 0x03, 0xfc]))).toBe('AA 03 FC');
  });

  it('deduplicates byte slices and skips short packets', () => {
    const packets = [
      pkt('a', [0xaa, 0x01, 0x02]),
      pkt('b', [0xaa, 0x01, 0x02]),
      pkt('c', [0xaa, 0x80, 0x02]),
      pkt('short', [0xaa]),
    ];
    expect(getUniqueSlices(packets, 0, 2).map((s) => sliceHex(s))).toEqual([
      'AA 01',
      'AA 80',
    ]);
  });

  it('parses numeric input with a fallback', () => {
    expect(parseNumericInput('', 115200)).toEqual({ value: 115200, valid: true });
    expect(parseNumericInput('9600', 115200)).toEqual({ value: 9600, valid: true });
    expect(parseNumericInput('abc', 115200)).toEqual({ value: 115200, valid: false });
  });
});
