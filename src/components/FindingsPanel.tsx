import type { ProtocolFindings } from '../engine/findings';

interface FindingsPanelProps {
  findings: ProtocolFindings;
  onCopyNotes: () => void;
  copied: boolean;
}

export function FindingsPanel({ findings, onCopyNotes, copied }: FindingsPanelProps) {
  return (
    <section id="findings" className="panel findings-panel panel-delay-3 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-medium tracking-tight">What this capture is saying</h2>
          <p className="text-xs wb-muted mt-1">
            {findings.headline}. In plain language: these are the bytes that look like the command,
            the counter, and the safety check.
          </p>
        </div>
        <button
          type="button"
          onClick={onCopyNotes}
          className="wb-btn self-start"
        >
          {copied ? 'Copied lab notes' : 'Copy lab notes'}
        </button>
      </div>

      <div className="flex flex-wrap gap-2 text-[11px] font-mono">
        <span className="px-2 py-1 rounded-full border border-stone-200 bg-white">
          {findings.framesA} A · {findings.framesB} B · {findings.frameLength} bytes
        </span>
        {findings.payloadOffsets.length > 0 && (
          <span className="px-2 py-1 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-200">
            payload [{findings.payloadOffsets.join(', ')}]
          </span>
        )}
        {findings.counterOffsets.length > 0 && (
          <span className="px-2 py-1 rounded-md bg-cyan-500/10 border border-cyan-500/30 text-cyan-200">
            counter [{findings.counterOffsets.join(', ')}]
          </span>
        )}
        {findings.checksum && (
          <span className="px-2 py-1 rounded-md bg-violet-500/10 border border-violet-500/30 text-violet-200">
            {findings.checksum.name}
          </span>
        )}
      </div>

      <ul className="text-xs wb-copy space-y-1">
        {findings.notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </section>
  );
}
