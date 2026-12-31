interface HowItWorksProps {
  activeStep: 1 | 2 | 3;
  onSelectStep: (step: 1 | 2 | 3) => void;
}

const STEPS = [
  {
    step: 1 as const,
    title: 'Compare two actions',
    plain: 'Load lights off vs lights on, or stopped vs moving. No hardware is required for the samples.',
    tech: 'Action A and Action B frames are aligned by length, then compared byte by byte.',
  },
  {
    step: 2 as const,
    title: 'Read the colored bytes',
    plain: 'Amber bytes changed. Cyan bytes count up. Violet bytes are usually the checksum.',
    tech: 'Roles come from the diff: static, payload candidate, rolling counter, and trailing check.',
  },
  {
    step: 3 as const,
    title: 'Export a remote',
    plain: 'Turn the discovery into buttons and sliders, then download one offline HTML file.',
    tech: 'Each control keeps its own checksum rule and can talk over Web Serial or Web Bluetooth.',
  },
];

export function HowItWorks({ activeStep, onSelectStep }: HowItWorksProps) {
  return (
    <section id="how" className="reveal how-section max-w-6xl mx-auto px-4 sm:px-6 pb-8">
      <div className="section-head">
        <p className="hero-kicker">How it works</p>
        <h2>Three steps. Then you can read the protocol.</h2>
        <p>
          Beginners can follow the colors. Enthusiasts still get offsets, endianness, CRC names, and a live TX preview.
        </p>
      </div>
      <div className="how-grid">
        {STEPS.map((item) => {
          const active = activeStep === item.step;
          return (
            <button
              key={item.step}
              type="button"
              onClick={() => onSelectStep(item.step)}
              className={`step-card ${active ? 'is-active' : ''}`}
            >
              <p className="spec-num">/ 0{item.step}</p>
              <h3>{item.title}</h3>
              <p>{item.plain}</p>
              <p className="step-tech">{item.tech}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
