import { describe, expect, it } from 'vitest';
import { parseHexFrame } from './hex';

describe('parseHexFrame', () => {
  it('parses spaced hex, compact hex, and 0x prefixes', () => {
    expect(Array.from(parseHexFrame('AA 03 00 00 55 FC').bytes)).toEqual([
      0xaa, 0x03, 0x00, 0x00, 0x55, 0xfc,
    ]);
    expect(Array.from(parseHexFrame('aa0300').bytes)).toEqual([0xaa, 0x03, 0x00]);
    expect(Array.from(parseHexFrame('0x01, 0x6; 0x00').bytes)).toEqual([0x01, 0x06, 0x00]);
  });

  it('rejects typos instead of silently stripping non-hex characters', () => {
    const typo = parseHexFrame('AA 03 GG 00 55 FC');
    expect(typo.ok).toBe(false);
    expect(typo.error).toContain('GG');
    expect(typo.bytes).toHaveLength(0);

    const glued = parseHexFrame('AA03ZZ');
    expect(glued.ok).toBe(false);
    expect(glued.error).toMatch(/not hex/i);
  });

  it('rejects empty input and odd-length tokens', () => {
    expect(parseHexFrame('').ok).toBe(false);
    expect(parseHexFrame('   ').error).toMatch(/empty/i);
    expect(parseHexFrame('ABC').error).toMatch(/odd hex length/i);
  });

  it('enforces a maximum frame size', () => {
    const long = Array.from({ length: 6 }, () => 'AA').join(' ');
    const result = parseHexFrame(long, 4);
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/exceeds 4 bytes/);
  });
});
