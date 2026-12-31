interface GuideBannerProps {
  sampleName: string;
  selectedOffset: number | null;
  onDismiss: () => void;
}

export function GuideBanner({ sampleName, selectedOffset, onDismiss }: GuideBannerProps) {
  const step = selectedOffset === null ? 1 : 2;
  const progress = step === 1 ? 34 : 78;

  return (
    <section className="panel rounded-2xl border border-teal-400/30 bg-teal-400/10 p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-teal-100">Try this sample · {sampleName}</h2>
          <p className="text-xs text-teal-50/80 mt-1">
            No hardware needed. Follow the colors, click a byte, then export a remote.
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs text-teal-100/80 hover:text-white cursor-pointer"
        >
          Dismiss
        </button>
      </div>
      <div className="guide-progress" aria-hidden="true">
        <span style={{ width: `${progress}%` }} />
      </div>
      <ol className="text-xs text-slate-200 space-y-1.5 list-decimal list-inside">
        <li className={step === 1 ? 'text-white font-medium' : 'text-slate-400'}>
          The sample is already loaded. Amber bytes changed between the two actions.
        </li>
        <li className={step === 2 ? 'text-white font-medium' : 'text-slate-400'}>
          Click a changed or checksum byte. Use ← → to move, and 1 / 2 / 4 to change how many bytes you inspect.
        </li>
        <li className="text-slate-400">
          Open Remote Builder, prefill from this capture, and download an offline remote.html.
        </li>
      </ol>
    </section>
  );
}
