import { describe, expect, it } from 'vitest';
import { analyzeDiff } from './diff';
import { parseHex, SAMPLES } from '../transports/sampleReplay';
import type { Packet } from '../transports/types';

function toPackets(sampleIndex: number): Packet[] {
  const sample = SAMPLES[sampleIndex];
  let seq = 0;
  return [
    ...sample.framesA.map((hex) => ({
      id: `${sample.id}-A-${seq++}`,
      ts: seq * 10,
      dir: 'rx' as const,
      bytes: parseHex(hex),
      label: 'A' as const,
    })),
    ...sample.framesB.map((hex) => ({
      id: `${sample.id}-B-${seq++}`,
      ts: seq * 10,
      dir: 'rx' as const,
      bytes: parseHex(hex),
      label: 'B' as const,
    })),
  ];
}

describe('analyzeDiff', () => {
  it('returns null when there are no labeled packets', () => {
    expect(analyzeDiff([])).toBeNull();
    expect(
      analyzeDiff([
        { id: 'u-1', ts: 0, dir: 'rx', bytes: new Uint8Array([0xaa, 0xbb]) },
      ]),
    ).toBeNull();
  });

  it('classifies LED Strip sample roles', () => {
    const report = analyzeDiff(toPackets(0));
    expect(report).not.toBeNull();
    expect(report!.frameLength).toBe(6);
    expect(report!.skippedCount).toBe(0);
    expect(report!.columns.map((c) => c.role)).toEqual([
      'static',
      'static',
      'changed',
      'static',
      'static',
      'tail',
    ]);
  });

  it('classifies E-Scooter sample roles with counter and tail', () => {
    const report = analyzeDiff(toPackets(1));
    expect(report).not.toBeNull();
    expect(report!.frameLength).toBe(7);
    expect(report!.columns.map((c) => c.role)).toEqual([
      'static',
      'static',
      'counter',
      'changed',
      'changed',
      'static',
      'tail',
    ]);
  });

  it('classifies Modbus RTU sample roles with 2-byte tail', () => {
    const report = analyzeDiff(toPackets(2));
    expect(report).not.toBeNull();
    expect(report!.frameLength).toBe(8);
    expect(report!.columns.map((c) => c.role)).toEqual([
      'static',
      'static',
      'static',
      'static',
      'static',
      'changed',
      'tail',
      'tail',
    ]);
  });

  it('skips outlier frame lengths and aligns to dominant length', () => {
    const packets = toPackets(0);
    packets.push({
      id: 'outlier',
      ts: 999,
      dir: 'rx',
      bytes: new Uint8Array([0x01, 0x02]),
      label: 'A',
    });
    const report = analyzeDiff(packets);
    expect(report).not.toBeNull();
    expect(report!.frameLength).toBe(6);
    expect(report!.skippedCount).toBe(1);
  });
});
