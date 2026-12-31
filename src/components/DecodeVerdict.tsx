import type { ColumnDiff } from '../engine/diff';
import type { ChecksumMatch } from '../engine/checksums';

interface DecodeVerdictProps {
  actionA: string;
  actionB: string;
  columns: ColumnDiff[];
  selectedOffset: number | null;
  checksum: ChecksumMatch | null;
  checksumReady: boolean;
  onSelect: (offset: number) => void;
}

function hex(value: number | undefined): string {
  if (value === undefined) return '—';
  return value.toString(16).toUpperCase().padStart(2, '0');
}

export function DecodeVerdict({
  actionA,
  actionB,
  columns,
  selectedOffset,
  checksum,
  checksumReady,
  onSelect,
}: DecodeVerdictProps) {
  const changed = columns.filter((column) => column.role === 'changed');
  const focus =
    (selectedOffset !== null ? columns[selectedOffset] : undefined) ??
    changed[0] ??
    columns.find((column) => column.role !== 'static') ??
    columns[0];

  const checksumText = !checksumReady
    ? 'Checksum scan is running on these frames.'
    : checksum
      ? `${checksum.name} protects the frame. Its output sits at byte [${checksum.outOffset}].`
      : 'No built-in checksum matched these frames.';

  return (
    <section className="decode-verdict" aria-live="polite">
      <div>
        <p className="wb-kicker">/ 01 · What changed</p>
        <h2>
          {focus
            ? `Byte [${focus.index}] is ${hex(focus.valuesA[0])} in “${actionA}” and ${hex(focus.valuesB[0])} in “${actionB}”.`
            : 'Two actions are lined up.'}
        </h2>
        <p>
          {changed.length > 0
            ? `${changed.length} payload ${changed.length === 1 ? 'byte' : 'bytes'} changed between the two actions.`
            : 'No payload byte changed. Check the counter and checksum bytes.'}{' '}
          {checksumText}
        </p>
        <span className={`decode-verdict-checksum ${checksumReady ? '' : 'is-pending'}`}>
          {!checksumReady
            ? 'Scanning checksums'
            : checksum
              ? `${checksum.name} · byte [${checksum.outOffset}]`
              : 'No checksum match'}
        </span>
      </div>
      {focus && (
        <button type="button" className="decode-verdict-byte" onClick={() => onSelect(focus.index)}>
          <small>A [{focus.index}]</small>
          <span>{hex(focus.valuesA[0])}</span>
          <small>B [{focus.index}]</small>
          <span>{hex(focus.valuesB[0])}</span>
        </button>
      )}
    </section>
  );
}
