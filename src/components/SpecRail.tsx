import type { TheaterBeat } from '../engine/theater';

interface SpecRailProps {
  changedIndex: number | null;
  valueA: string;
  valueB: string;
  checksumName: string | null;
  checksumOffset: number | null;
  checksumReady: boolean;
  beat: TheaterBeat;
  onChanged: () => void;
  onChecksum: () => void;
  onGadget: () => void;
}

export function SpecRail({
  changedIndex,
  valueA,
  valueB,
  checksumName,
  checksumOffset,
  checksumReady,
  beat,
  onChanged,
  onChecksum,
  onGadget,
}: SpecRailProps) {
  const cards = [
    {
      n: '01',
      title: 'What changed',
      live: beat >= 2,
      detail:
        changedIndex === null
          ? 'Two actions are lined up for a byte compare.'
          : beat < 2
            ? 'The scan is still comparing the two messages.'
            : `Byte [${changedIndex}] moved from ${valueA} to ${valueB}.`,
      onClick: onChanged,
    },
    {
      n: '02',
      title: 'Checksum',
      live: beat >= 3,
      detail:
        beat < 3
          ? 'The lock waits until the compare finishes.'
          : !checksumReady
            ? 'The solver is checking XOR, sums, and CRC presets.'
            : checksumName
              ? `${checksumName} protects the frame at byte [${checksumOffset}].`
              : 'No built-in checksum matched these frames yet.',
      onClick: onChecksum,
    },
    {
      n: '03',
      title: 'Real gadget',
      live: beat >= 4,
      detail: 'The same compare runs on a recorded serial-monitor dump.',
      onClick: onGadget,
    },
  ];

  return (
    <aside className="spec-rail" aria-label="Decode summary">
      {cards.map((card, index) => (
        <button
          key={card.n}
          type="button"
          className={`spec-card ${card.live ? 'is-live' : ''}`}
          style={{ animationDelay: `${0.12 + index * 0.1}s` }}
          onClick={card.onClick}
        >
          <span className="spec-num">/ {card.n}</span>
          <strong>{card.title}</strong>
          <span>{card.detail}</span>
        </button>
      ))}
    </aside>
  );
}
