import type { ChecksumMatch } from './checksums';
import type { DiffReport } from './diff';

export interface ProtocolFindings {
  frameLength: number;
  framesA: number;
  framesB: number;
  skippedCount: number;
  staticOffsets: number[];
  payloadOffsets: number[];
  counterOffsets: number[];
  tailOffsets: number[];
  checksum: ChecksumMatch | null;
  headline: string;
  notes: string[];
}

function formatOffsets(offsets: number[]): string {
  if (offsets.length === 0) return 'none';
  if (offsets.length === 1) return `[${offsets[0]}]`;
  return `[${offsets.join(', ')}]`;
}

export function buildProtocolFindings(
  report: DiffReport | null,
  checksum: ChecksumMatch | null,
): ProtocolFindings | null {
  if (!report) return null;

  const staticOffsets = report.columns.filter((c) => c.role === 'static').map((c) => c.index);
  const payloadOffsets = report.columns.filter((c) => c.role === 'changed').map((c) => c.index);
  const counterOffsets = report.columns.filter((c) => c.role === 'counter').map((c) => c.index);
  const tailOffsets = report.columns.filter((c) => c.role === 'tail').map((c) => c.index);

  const notes: string[] = [];
  if (payloadOffsets.length > 0) {
    notes.push(`Payload candidate${payloadOffsets.length === 1 ? '' : 's'} at ${formatOffsets(payloadOffsets)}.`);
  }
  if (counterOffsets.length > 0) {
    notes.push(`Rolling counter at ${formatOffsets(counterOffsets)}.`);
  }
  if (checksum) {
    const endian = checksum.endian === 'NA' ? '' : ` ${checksum.endian}`;
    notes.push(
      `${checksum.name}${endian} matches input [${checksum.sliceStart}..${checksum.sliceEnd - 1}] → output [${checksum.outOffset}].`,
    );
  } else if (report.packetsA.length + report.packetsB.length >= 2) {
    notes.push('No standard trailing checksum matched every aligned frame.');
  }
  if (report.skippedCount > 0) {
    notes.push(`Skipped ${report.skippedCount} frame(s) with a different length.`);
  }

  const headlineParts = [
    `${report.frameLength}-byte frames`,
    payloadOffsets.length > 0 ? `${payloadOffsets.length} payload byte${payloadOffsets.length === 1 ? '' : 's'}` : null,
    counterOffsets.length > 0 ? 'counter' : null,
    checksum ? checksum.name : null,
  ].filter(Boolean);

  return {
    frameLength: report.frameLength,
    framesA: report.packetsA.length,
    framesB: report.packetsB.length,
    skippedCount: report.skippedCount,
    staticOffsets,
    payloadOffsets,
    counterOffsets,
    tailOffsets,
    checksum,
    headline: headlineParts.join(' · '),
    notes,
  };
}

export function formatLabNotes(
  title: string,
  findings: ProtocolFindings,
  framesA: Uint8Array[],
  framesB: Uint8Array[],
  toHex: (bytes: Uint8Array) => string,
): string {
  const lines = [
    `# ${title}`,
    '',
    findings.headline,
    '',
    ...findings.notes.map((note) => `- ${note}`),
    '',
    '## Action A',
    ...framesA.map((frame) => toHex(frame)),
    '',
    '## Action B',
    ...framesB.map((frame) => toHex(frame)),
    '',
  ];
  return lines.join('\n');
}
