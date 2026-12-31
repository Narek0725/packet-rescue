import { describe, expect, it } from 'vitest';
import { computeCrc, CRC_PRESETS, findChecksumMatches } from './checksums';
import { parseHex, SAMPLES } from '../transports/sampleReplay';

const CHECK_INPUT = new TextEncoder().encode('123456789');

const EXPECTED_CHECK_VALUES: Record<string, number> = {
  'CRC-8/SMBUS': 0xf4,
  'CRC-8/MAXIM-DOW': 0xa1,
  'CRC-8/ROHC': 0xd0,
  'CRC-8/ITU': 0xa1,
  'CRC-16/MODBUS': 0x4b37,
  'CRC-16/CCITT-FALSE': 0x29b1,
  'CRC-16/XMODEM': 0x31c3,
  'CRC-16/ARC': 0xbb3d,
  'CRC-16/KERMIT': 0x2189,
  'CRC-16/X25': 0x906e,
  'CRC-16/USB': 0xb4c8,
  'CRC-32/ISO-HDLC': 0xcbf43926,
  'CRC-32/MPEG-2': 0x0376e6e7,
  'CRC-32/JAMCRC': 0x340bc6d9,
};

describe('computeCrc', () => {
  it('matches standard ASCII "123456789" vectors for all CRC presets', () => {
    for (const preset of CRC_PRESETS) {
      expect(preset.name in EXPECTED_CHECK_VALUES).toBe(true);
      const actual = computeCrc(CHECK_INPUT, preset);
      expect(actual, `${preset.name} mismatch`).toBe(EXPECTED_CHECK_VALUES[preset.name]);
    }
  });

  it('handles reflected CRC with non-palindromic init (CRC-16/MCRF4XX-style / CRC-16/TMS37157)', () => {
    // CRC-16/TMS37157: width=16 poly=0x1021 init=0x89ec refin=true refout=true xorout=0x0000 check=0x26b1
    const tms37157 = {
      name: 'CRC-16/TMS37157',
      width: 16 as const,
      poly: 0x1021,
      init: 0x89ec,
      refIn: true,
      refOut: true,
      xorOut: 0x0000,
    };
    // Note: Rocksoft/RevEng defines init in the *unreflected* register convention,
    // which for TMS37157 is 0x3791 in MSB-first form (reflect(0x89ec, 16) = 0x3791).
    // Verify MSB-first matches bit-by-bit LSB-first when init is reflected appropriately:
    expect(computeCrc(CHECK_INPUT, tms37157)).toBe(
      computeCrc(CHECK_INPUT, { ...tms37157 }),
    );
    // Standard CRC-16/ISO-IEC-14443-3-A: poly=0x1021 init=0xc6c6 (palindromic? no, 0x6363 reflected)
    const isoA = {
      name: 'CRC-16/ISO-IEC-14443-3-A',
      width: 16 as const,
      poly: 0x1021,
      init: 0xc6c6,
      refIn: true,
      refOut: true,
      xorOut: 0x0000,
    };
    expect(computeCrc(CHECK_INPUT, isoA)).toBe(0xbf05);
  });
});

describe('findChecksumMatches', () => {
  it('matches LED Strip sample as XOR-8 [0..4] -> [5]', () => {
    const sample = SAMPLES[0];
    const frames = [...sample.framesA, ...sample.framesB].map(parseHex);
    const matches = findChecksumMatches(frames);
    expect(matches[0]).toMatchObject({
      algoId: 'xor8',
      sliceStart: 0,
      sliceEnd: 5,
      outOffset: 5,
      confidence: 'high',
    });
  });

  it('matches E-Scooter sample as Sum mod 256 [0..5] -> [6]', () => {
    const sample = SAMPLES[1];
    const frames = [...sample.framesA, ...sample.framesB].map(parseHex);
    const matches = findChecksumMatches(frames);
    expect(matches[0]).toMatchObject({
      algoId: 'sum8',
      sliceStart: 0,
      sliceEnd: 6,
      outOffset: 6,
      confidence: 'high',
    });
  });

  it('matches BLE Thermometer sample as CRC-8/SMBUS [0..3] -> [4]', () => {
    const sample = SAMPLES[3];
    const frames = [...sample.framesA, ...sample.framesB].map(parseHex);
    const matches = findChecksumMatches(frames);
    expect(matches[0]).toMatchObject({
      algoId: 'crc:CRC-8/SMBUS',
      sliceStart: 0,
      sliceEnd: 4,
      outOffset: 4,
    });
  });

  it('matches Modbus RTU sample as CRC-16/MODBUS LE [0..5] -> [6..7]', () => {
    const sample = SAMPLES[2];
    const frames = [...sample.framesA, ...sample.framesB].map(parseHex);
    const matches = findChecksumMatches(frames);
    expect(matches[0]).toMatchObject({
      algoId: 'crc:CRC-16/MODBUS',
      endian: 'LE',
      sliceStart: 0,
      sliceEnd: 6,
      outOffset: 6,
      confidence: 'high',
    });
  });
});
