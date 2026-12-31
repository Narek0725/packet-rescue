interface GuideBannerProps {
  sampleName: string;
  selectedOffset: number | null;
  onDismiss: () => void;
}

export function GuideBanner({ sampleName, selectedOffset, onDismiss }: GuideBannerProps) {
  const step = selectedOffset === null ? 1 : 2;
  const progress = step === 1 ? 34 : 78;

  return (
    <section className="panel rounded-xl border border-sky-500/30 bg-sky-500/10 p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-sky-100">60-second demo · {sampleName}</h2>
          <p className="text-xs text-sky-100/80 mt-1">
            No hardware needed. Follow the highlighted bytes, then export a remote that talks to a
            real device later.
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs text-sky-200/80 hover:text-white cursor-pointer"
        >
          Dismiss
        </button>
      </div>
      <div className="guide-progress" aria-hidden="true">
        <span style={{ width: `${progress}%` }} />
      </div>
      <ol className="text-xs text-slate-200 space-y-1 list-decimal list-inside">
        <li className={step === 1 ? 'text-white font-medium' : 'text-slate-400'}>
          The built-in sample is already loaded. Amber bytes changed between Action A and Action B.
        </li>
        <li className={step === 2 ? 'text-white font-medium' : 'text-slate-400'}>
          Click a changed or checksum byte to inspect it. Use ← → to move, and 1 / 2 / 4 to change span.
        </li>
        <li className="text-slate-400">
          Scroll to Remote Builder, prefill from this capture, and download an offline remote.html.
        </li>
      </ol>
    </section>
  );
}
