export type TheaterBeat = 0 | 1 | 2 | 3 | 4;

export const THEATER_TIMELINE: { beat: TheaterBeat; at: number }[] = [
  { beat: 1, at: 720 },
  { beat: 2, at: 1560 },
  { beat: 3, at: 2460 },
  { beat: 4, at: 3280 },
];

export function theaterCaption(input: {
  beat: TheaterBeat;
  hasFrames: boolean;
  changedIndex: number | null;
  changedCount: number;
  valueA: string;
  valueB: string;
  checksumName: string | null;
  checksumReady: boolean;
  checksumOffset: number | null;
}): string {
  if (!input.hasFrames) return 'Load two actions and the decode will play here.';
  if (input.beat <= 0) return 'Two messages from the same gadget are lining up.';
  if (input.beat === 1) return 'A scan compares every byte in Action A with Action B.';
  if (input.beat === 2) {
    if (input.changedIndex === null) {
      return 'No payload byte changed. Check the counter and checksum.';
    }
    if (input.changedCount > 1) {
      return `${input.changedCount} bytes changed. Byte [${input.changedIndex}] moved from ${input.valueA} to ${input.valueB}.`;
    }
    return `Byte [${input.changedIndex}] changed from ${input.valueA} to ${input.valueB}.`;
  }
  if (input.beat === 3) {
    if (!input.checksumReady) return 'The checksum scan is still running on these frames.';
    if (input.checksumName && input.checksumOffset !== null) {
      return `${input.checksumName} locks the frame at byte [${input.checksumOffset}].`;
    }
    return 'No built-in checksum matched these frames yet.';
  }
  return 'The changed byte and checksum are ready. Open the workbench to inspect every message.';
}
