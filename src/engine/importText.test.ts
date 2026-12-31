import { describe, expect, it } from 'vitest';
import { parseHexLines } from './importText';

describe('parseHexLines', () => {
  it('parses plain hex, 0x prefixes, delimiters, and comments', () => {
    const input = [
      '# header comment',
      'AA 03 00 00 55 FC // inline comment',
      '0x01, 0x6; 0x00: 0x01 | 0x00 0x00 0xD8 0x0A # trailing',
      '   ',
      '// full line comment',
    ].join('\n');

    const result = parseHexLines(input);
    expect(result.errors).toEqual([]);
    expect(result.frames).toHaveLength(2);
    expect(Array.from(result.frames[0])).toEqual([0xaa, 0x03, 0x00, 0x00, 0x55, 0xfc]);
    expect(Array.from(result.frames[1])).toEqual([0x01, 0x06, 0x00, 0x01, 0x00, 0x00, 0xd8, 0x0a]);
  });

  it('reports non-hex and odd-length errors per line without dropping valid lines', () => {
    const input = [
      'AA BB',
      'AA ZZ',
      'ABC',
      '01 02 03',
    ].join('\n');

    const result = parseHexLines(input);
    expect(result.frames).toHaveLength(2);
    expect(result.errors).toHaveLength(2);
    expect(result.errors[0]).toContain('Line 2');
    expect(result.errors[1]).toContain('Line 3');
  });

  it('returns line errors that the importer can show before analyze', () => {
    const parsed = parseHexLines('AA 03 0G 00\nAA 03 0');
    expect(parsed.frames).toHaveLength(0);
    expect(parsed.errors).toEqual([
      'Line 1: "0G" is not hex.',
      'Line 2: "0" has odd hex length.',
    ]);
  });

  it('reads hex frames out of a timestamped serial dump', () => {
    const result = parseHexLines(
      ['12:04:11.102 RX AA 03 00 00 55 FC', '2026-12-31 12:04:18.441 -> AA 03 80 00 55 7C'].join(
        '\n',
      ),
    );
    expect(result.errors).toEqual([]);
    expect(result.frames).toHaveLength(2);
    expect(Array.from(result.frames[0])).toEqual([0xaa, 0x03, 0x00, 0x00, 0x55, 0xfc]);
    expect(Array.from(result.frames[1])).toEqual([0xaa, 0x03, 0x80, 0x00, 0x55, 0x7c]);
  });

  it('enforces maxFrames and maxBytes limits', () => {
    const manyLines = Array.from({ length: 5 }, () => 'AA BB').join('\n');
    const frameLimited = parseHexLines(manyLines, 3, 512);
    expect(frameLimited.frames).toHaveLength(3);
    expect(frameLimited.errors).toHaveLength(1);
    expect(frameLimited.errors[0]).toContain('limit reached');

    const longLine = 'AA BB CC DD EE';
    const byteLimited = parseHexLines(longLine, 10, 4);
    expect(byteLimited.frames).toHaveLength(0);
    expect(byteLimited.errors).toHaveLength(1);
    expect(byteLimited.errors[0]).toContain('exceeds 4 bytes');
  });
});
