import type { ByteRole } from '../engine/diff';

interface ByteCoachProps {
  actionA: string;
  actionB: string;
  selectedOffset: number | null;
  role: ByteRole | null;
  valueA: number | null;
  valueB: number | null;
  checksumName: string | null;
  onInspect: () => void;
}

const ROLE_COPY: Record<ByteRole, string> = {
  static: 'This byte stayed the same in both actions. It is probably a header, address, or fixed command.',
  changed: 'This byte changed when the action changed. It is the strongest clue for the value you care about.',
  counter: 'This byte goes up on each message. Gadgets use counters so a repeated packet is not treated as a new command.',
  tail: 'This trailing byte changed with the payload. It is usually a checksum or CRC that protects the message.',
};

function hex(value: number | null): string {
  if (value === null) return '—';
  return value.toString(16).toUpperCase().padStart(2, '0');
}

export function ByteCoach({
  actionA,
  actionB,
  selectedOffset,
  role,
  valueA,
  valueB,
  checksumName,
  onInspect,
}: ByteCoachProps) {
  const title =
    selectedOffset === null
      ? 'Start with the two actions'
      : `You are looking at byte [${selectedOffset}]`;
  const body =
    selectedOffset === null
      ? `Action A is “${actionA}”. Action B is “${actionB}”. Watch the bytes that light up, then click one.`
      : ROLE_COPY[role ?? 'changed'];

  return (
    <section className="coach-card panel">
      <p className="coach-kicker">What this means</p>
      <h3>{title}</h3>
      <p>{body}</p>
      {selectedOffset !== null && (
        <div className="coach-values">
          <span>
            A <strong>{hex(valueA)}</strong>
          </span>
          <span>
            B <strong>{hex(valueB)}</strong>
          </span>
          {checksumName && role === 'tail' && <span>Likely {checksumName}</span>}
        </div>
      )}
      {selectedOffset === null && (
        <button type="button" onClick={onInspect} className="coach-cta">
          Show me the first changed byte
        </button>
      )}
    </section>
  );
}
