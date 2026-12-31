interface HeroProps {
  onStartDemo: () => void;
}

export function Hero({ onStartDemo }: HeroProps) {
  return (
    <section className="reveal max-w-5xl mx-auto px-4 sm:px-6 pt-12 sm:pt-16 pb-8 text-center space-y-5">
      <p className="inline-flex items-center rounded-full border border-teal-700/15 bg-white/70 px-3 py-1 text-xs text-teal-800">
        Local-first · no servers · no account
      </p>
      <h1 className="hero-title text-slate-950">
        Your gadget&apos;s secret messages,
        <br />
        <span className="hero-mark">decoded in the browser.</span>
      </h1>
      <p className="mx-auto max-w-2xl text-base sm:text-lg text-slate-600">
        Still staring at hex dumps in a serial monitor? Packet Rescue compares two actions, shows
        which bytes changed, finds the checksum, and exports a remote you can actually use.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onStartDemo}
          className="px-5 py-2.5 rounded-full text-sm font-semibold bg-teal-700 text-white hover:bg-teal-800 cursor-pointer shadow-lg shadow-teal-700/20"
        >
          Start the 60-second demo
        </button>
        <a
          href="#how"
          className="px-5 py-2.5 rounded-full text-sm font-medium border border-slate-300 bg-white/80 text-slate-700 hover:border-teal-600"
        >
          See how it works
        </a>
      </div>
    </section>
  );
}
