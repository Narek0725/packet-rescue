import { describe, expect, it } from 'vitest';
import { analyzeDiff } from './diff';
import { findChecksumMatches } from './checksums';
import { buildProtocolFindings, formatLabNotes } from './findings';
import { parseHex, SAMPLES } from '../transports/sampleReplay';
import type { Packet } from '../transports/types';
import { formatHexBytes } from './hex';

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

describe('buildProtocolFindings', () => {
  it('summarizes the LED strip sample with payload and XOR checksum', () => {
    const packets = toPackets(0);
    const report = analyzeDiff(packets);
    const frames = report ? [...report.packetsA, ...report.packetsB].map((p) => p.bytes) : [];
    const checksum = findChecksumMatches(frames)[0] ?? null;
    const findings = buildProtocolFindings(report, checksum);

    expect(findings).not.toBeNull();
    expect(findings!.payloadOffsets).toEqual([2]);
    expect(findings!.checksum?.algoId).toBe('xor8');
    expect(findings!.headline).toContain('XOR-8');
    expect(findings!.notes.some((note) => note.includes('[2]'))).toBe(true);
  });

  it('includes the scooter counter in the headline', () => {
    const report = analyzeDiff(toPackets(1));
    const findings = buildProtocolFindings(report, null);
    expect(findings!.counterOffsets).toEqual([2]);
    expect(findings!.headline).toContain('counter');
  });

  it('formats lab notes with both action groups', () => {
    const packets = toPackets(0);
    const report = analyzeDiff(packets)!;
    const findings = buildProtocolFindings(report, null)!;
    const notes = formatLabNotes(
      'LED Strip',
      findings,
      report.packetsA.map((p) => p.bytes),
      report.packetsB.map((p) => p.bytes),
      formatHexBytes,
    );
    expect(notes).toContain('# LED Strip');
    expect(notes).toContain('AA 03 00 00 55 FC');
    expect(notes).toContain('AA 03 80 00 55 7C');
  });
});
