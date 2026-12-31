import { describe, expect, it } from 'vitest';
import { parseHexFrame } from './hex';
import {
  hexLinesFromPackets,
  packetsFromSession,
  parseSavedSession,
  serializeSession,
} from './session';
import type { Packet } from '../transports/types';

const packets: Packet[] = [
  {
    id: 'a-1',
    ts: 10,
    dir: 'rx',
    label: 'A',
    bytes: parseHexFrame('AA 03 00 00 55 FC').bytes,
  },
  {
    id: 'b-1',
    ts: 20,
    dir: 'rx',
    label: 'B',
    bytes: parseHexFrame('AA 03 80 00 55 7C').bytes,
  },
];

describe('session JSON', () => {
  it('round-trips packets and metadata', () => {
    const saved = serializeSession({
      sourceMode: 'custom',
      sampleId: 'led-strip',
      liveLabelA: 'Off',
      liveLabelB: 'On',
      rawA: 'AA 03 00 00 55 FC',
      rawB: 'AA 03 80 00 55 7C',
      packets,
    });

    const parsed = parseSavedSession(JSON.parse(JSON.stringify(saved)));
    expect(parsed.error).toBeNull();
    expect(parsed.session).not.toBeNull();
    const restored = packetsFromSession(parsed.session!);
    expect(restored).toHaveLength(2);
    expect(Array.from(restored[0].bytes)).toEqual(Array.from(packets[0].bytes));
    expect(restored[1].label).toBe('B');
    expect(hexLinesFromPackets(restored, 'A')).toBe('AA 03 00 00 55 FC');
  });

  it('stores sample/live packet hex in the import fields so reloads keep the capture', () => {
    const saved = serializeSession({
      sourceMode: 'sample',
      sampleId: 'led-strip',
      liveLabelA: 'Live A',
      liveLabelB: 'Live B',
      rawA: 'AA 03 00 00 55 FC\nAA 03 00 00 55 FC',
      rawB: 'AA 03 80 00 55 7C\nAA 03 FF 00 55 03',
      packets,
    });
    expect(saved.rawA).toBe('AA 03 00 00 55 FC');
    expect(saved.rawB).toBe('AA 03 80 00 55 7C');
  });

  it('rejects invalid packet hex instead of stripping characters', () => {
    const parsed = parseSavedSession({
      version: 1,
      sourceMode: 'live',
      packets: [{ id: 'x', ts: 1, dir: 'rx', hex: 'AA ZZ' }],
    });
    expect(parsed.session).toBeNull();
    expect(parsed.error).toMatch(/not hex/i);
  });
});
