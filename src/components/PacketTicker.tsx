export function PacketTicker({ frames }: { frames: string[] }) {
  if (frames.length === 0) return null;
  const loop = [...frames, ...frames];
  return (
    <div className="packet-ticker hidden sm:block" aria-hidden="true">
      <div className="packet-ticker-track">
        {loop.map((frame, index) => (
          <span
            key={`${frame}-${index}`}
            className="font-mono text-[11px] px-2 py-1 rounded-full border"
          >
            {frame}
          </span>
        ))}
      </div>
    </div>
  );
}
