interface WorkbenchRailProps {
  active: 1 | 2 | 3 | 4 | 5;
  onJump: (id: string) => void;
}

const STEPS = [
  { n: 1 as const, id: 'capture', label: 'Pick a capture' },
  { n: 2 as const, id: 'decode', label: 'Watch two actions' },
  { n: 3 as const, id: 'diff', label: 'Read the bytes' },
  { n: 4 as const, id: 'checksum', label: 'Find the checksum' },
  { n: 5 as const, id: 'remote', label: 'Build a remote' },
];

export function WorkbenchRail({ active, onJump }: WorkbenchRailProps) {
  return (
    <nav className="workbench-rail" aria-label="Workbench steps">
      {STEPS.map((step) => {
        const done = step.n < active;
        const current = step.n === active;
        return (
          <button
            key={step.id}
            type="button"
            onClick={() => onJump(step.id)}
            className={`rail-step ${current ? 'is-current' : ''} ${done ? 'is-done' : ''}`}
          >
            <span className="rail-num">{done ? '✓' : `/0${step.n}`}</span>
            <span>{step.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
