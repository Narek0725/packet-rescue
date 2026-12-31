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
    <section id="how" className="reveal max-w-5xl mx-auto px-4 sm:px-6 pb-8">
      <div className="text-center space-y-2 mb-6">
        <h2 className="text-2xl sm:text-3xl tracking-tight text-slate-950">Three steps. Then you can read the protocol.</h2>
        <p className="text-sm sm:text-base text-slate-600 max-w-2xl mx-auto">
          Beginners can follow the colors. Enthusiasts still get offsets, endianness, CRC names, and a live TX preview.
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {STEPS.map((item) => {
          const active = activeStep === item.step;
          return (
            <button
              key={item.step}
              type="button"
              onClick={() => onSelectStep(item.step)}
              className={`step-card text-left rounded-3xl border p-5 cursor-pointer ${
                active
                  ? 'bg-teal-800 text-white border-teal-800 shadow-xl shadow-teal-900/15'
                  : 'bg-white/80 text-slate-800 border-slate-200 hover:border-teal-600/40'
              }`}
            >
              <p className={`text-xs font-semibold tracking-wide ${active ? 'text-teal-100' : 'text-teal-700'}`}>
                Step {item.step}
              </p>
              <h3 className="mt-2 text-lg font-semibold">{item.title}</h3>
              <p className={`mt-2 text-sm ${active ? 'text-teal-50' : 'text-slate-600'}`}>{item.plain}</p>
              <p className={`mt-3 text-xs ${active ? 'text-teal-100/80' : 'text-slate-500'}`}>{item.tech}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
