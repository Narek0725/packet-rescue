interface SpecRailProps {
  changedIndex: number | null;
  valueA: string;
  valueB: string;
  checksumName: string | null;
  checksumOffset: number | null;
  checksumReady: boolean;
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
  onChanged,
  onChecksum,
  onGadget,
}: SpecRailProps) {
  const cards = [
    {
      n: '01',
      title: 'What changed',
      detail:
        changedIndex === null
          ? 'Two actions are lined up for a byte compare.'
          : `Byte [${changedIndex}] moved from ${valueA} to ${valueB}.`,
      onClick: onChanged,
    },
    {
      n: '02',
      title: 'Checksum',
      detail: !checksumReady
        ? 'The solver is checking XOR, sums, and CRC presets.'
        : checksumName
          ? `${checksumName} protects the frame at byte [${checksumOffset}].`
          : 'No built-in checksum matched these frames yet.',
      onClick: onChecksum,
    },
    {
      n: '03',
      title: 'Real gadget',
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
          className="spec-card"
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
