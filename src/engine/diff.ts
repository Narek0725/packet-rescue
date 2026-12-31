import type { Packet } from '../transports/types';

export type ByteRole = 'static' | 'changed' | 'counter' | 'tail';

export interface ColumnDiff {
  index: number;
  role: ByteRole;
  valuesA: number[];
  valuesB: number[];
  uniqueA: number[];
  uniqueB: number[];
}

export interface DiffReport {
  frameLength: number;
  skippedCount: number;
  columns: ColumnDiff[];
  packetsA: Packet[];
  packetsB: Packet[];
}

function hasConstantPositiveStep(values: number[]): boolean {
  if (values.length < 2) return false;
  const step = (values[1] - values[0] + 256) % 256;
  if (step < 1 || step > 16) return false;
  for (let i = 2; i < values.length; i++) {
    const diff = (values[i] - values[i - 1] + 256) % 256;
    if (diff !== step) return false;
  }
  return true;
}

export function analyzeDiff(packets: Packet[]): DiffReport | null {
  const labeled = packets.filter((p) => p.label === 'A' || p.label === 'B');
  if (labeled.length === 0) return null;

  // Pick the most frequent packet length so stray short/long frames don't break alignment.
  const freq = new Map<number, number>();
  for (const pkt of labeled) {
    freq.set(pkt.bytes.length, (freq.get(pkt.bytes.length) ?? 0) + 1);
  }
  let frameLength = labeled[0].bytes.length;
  let bestCount = 0;
  for (const [len, count] of freq.entries()) {
    if (count > bestCount) {
      bestCount = count;
      frameLength = len;
    }
  }

  const aligned = labeled.filter((p) => p.bytes.length === frameLength);
  const skippedCount = labeled.length - aligned.length;
  const packetsA = aligned.filter((p) => p.label === 'A');
  const packetsB = aligned.filter((p) => p.label === 'B');

  const columns: ColumnDiff[] = [];
  for (let i = 0; i < frameLength; i++) {
    const valuesA = packetsA.map((p) => p.bytes[i]);
    const valuesB = packetsB.map((p) => p.bytes[i]);
    const allValues = [...valuesA, ...valuesB];
    const allUnique = new Set(allValues);

    let role: ByteRole;
    if (allUnique.size === 1) {
      role = 'static';
    } else if (i >= frameLength - 2) {
      role = 'tail';
    } else {
      const multiGroups = [valuesA, valuesB].filter((g) => g.length >= 2);
      const isCounter =
        multiGroups.length > 0 && multiGroups.every((g) => hasConstantPositiveStep(g));
      role = isCounter ? 'counter' : 'changed';
    }

    columns.push({
      index: i,
      role,
      valuesA,
      valuesB,
      uniqueA: Array.from(new Set(valuesA)),
      uniqueB: Array.from(new Set(valuesB)),
    });
  }

  return { frameLength, skippedCount, columns, packetsA, packetsB };
}