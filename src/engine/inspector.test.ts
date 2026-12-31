import { describe, expect, it } from 'vitest';
import { decodeSlice, formatNumber } from './inspector';
import { parseHex, SAMPLES } from '../transports/sampleReplay';

describe('decodeSlice', () => {
  it('decodes E-Scooter B frame speed as uint16 LE = 280', () => {
    const frameB = parseHex(SAMPLES[1].framesB[0]); // 55 AA 04 18 01 18 34
    const fields = decodeSlice(frameB, 3, 2);
    const u16le = fields.find((f) => f.label === 'uint16 LE');
    expect(u16le?.numericValue).toBe(280);
    expect(u16le?.display).toBe('280');

    const u16be = fields.find((f) => f.label === 'uint16 BE');
    expect(u16be?.numericValue).toBe(0x1801);
  });

  it('decodes signed 8-bit and printable/non-printable ASCII', () => {
    const fieldsNeg = decodeSlice(new Uint8Array([0xff]), 0, 1);
    expect(fieldsNeg.find((f) => f.label === 'uint8')?.numericValue).toBe(255);
    expect(fieldsNeg.find((f) => f.label === 'int8')?.numericValue).toBe(-1);
    expect(fieldsNeg.find((f) => f.label === 'ASCII')?.display).toBe('·');

    const fieldsAsc = decodeSlice(new Uint8Array([0x41]), 0, 1);
    expect(fieldsAsc.find((f) => f.label === 'ASCII')?.display).toBe("'A'");
  });

  it('decodes signed 16-bit negative values', () => {
    const buf = new Uint8Array([0xff, 0xff]);
    const fields = decodeSlice(buf, 0, 2);
    expect(fields.find((f) => f.label === 'int16 LE')?.numericValue).toBe(-1);
    expect(fields.find((f) => f.label === 'int16 BE')?.numericValue).toBe(-1);
  });

  it('decodes float32 LE and BE accurately', () => {
    const buf = new Uint8Array(4);
    new DataView(buf.buffer).setFloat32(0, -12.5, true);
    const fields = decodeSlice(buf, 0, 4);
    expect(fields.find((f) => f.label === 'float32 LE')?.numericValue).toBeCloseTo(-12.5, 5);
    expect(fields.find((f) => f.label === 'float32 LE')?.display).toBe('-12.5');
  });

  it('handles NaN and Infinity float32 edge cases and out-of-bounds slices', () => {
    const nanBuf = new Uint8Array([0x00, 0x00, 0xc0, 0x7f]);
    const nanFields = decodeSlice(nanBuf, 0, 4);
    expect(nanFields.find((f) => f.label === 'float32 LE')?.display).toBe('NaN');

    expect(formatNumber(Infinity)).toBe('Infinity');
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(1e-8)).toBe('1.000e-8');
    expect(decodeSlice(new Uint8Array([1, 2]), 1, 2)).toEqual([]);
    expect(decodeSlice(new Uint8Array([1, 2]), -1, 1)).toEqual([]);
  });
});
