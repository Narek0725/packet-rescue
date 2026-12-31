interface HeroProps {
  onStartDemo: () => void;
}

export function Hero({ onStartDemo }: HeroProps) {
  return (
    <section className="reveal max-w-5xl mx-auto px-4 sm:px-6 pt-5 sm:pt-6 pb-4 text-center space-y-3">
      <p className="inline-flex items-center rounded-full border border-teal-700/15 bg-white/70 px-3 py-1 text-xs text-teal-800">
        Local-first · no servers · no account
      </p>
      <h1 className="hero-title text-slate-950">
        Compare two captures.
        <br />
        <span className="hero-mark">See the byte that changed.</span>
      </h1>
      <p className="mx-auto max-w-2xl text-sm sm:text-base text-slate-600">
        Packet Rescue lines up Action A and Action B, marks payload, counter, and checksum bytes,
        and exports an offline remote. Nothing leaves this browser.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onStartDemo}
          className="px-5 py-2.5 rounded-full text-sm font-semibold bg-teal-700 text-white hover:bg-teal-800 cursor-pointer shadow-lg shadow-teal-700/20"
        >
          Open the LED capture
        </button>
        <a
          href="#how"
          className="px-5 py-2.5 rounded-full text-sm font-medium border border-slate-300 bg-white/80 text-slate-700 hover:border-teal-600"
        >
          How the byte colors work
        </a>
      </div>
    </section>
  );
}
