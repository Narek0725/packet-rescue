import { describe, expect, it } from 'vitest';
import { theaterCaption } from './theater';

describe('theaterCaption', () => {
  it('asks for frames when the stage is empty', () => {
    expect(
      theaterCaption({
        beat: 0,
        hasFrames: false,
        changedIndex: null,
        changedCount: 0,
        valueA: '—',
        valueB: '—',
        checksumName: null,
        checksumReady: false,
        checksumOffset: null,
      }),
    ).toBe('Load two actions and the decode will play here.');
  });

  it('names the changed byte once the compare beat lands', () => {
    expect(
      theaterCaption({
        beat: 2,
        hasFrames: true,
        changedIndex: 2,
        changedCount: 1,
        valueA: '00',
        valueB: '80',
        checksumName: 'XOR-8',
        checksumReady: true,
        checksumOffset: 5,
      }),
    ).toBe('Byte [2] changed from 00 to 80.');
  });

  it('waits for the checksum scan before locking the frame', () => {
    expect(
      theaterCaption({
        beat: 3,
        hasFrames: true,
        changedIndex: 2,
        changedCount: 1,
        valueA: '00',
        valueB: '80',
        checksumName: null,
        checksumReady: false,
        checksumOffset: null,
      }),
    ).toBe('The checksum scan is still running on these frames.');
  });
});
