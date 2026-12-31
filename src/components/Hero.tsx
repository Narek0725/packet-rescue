interface HeroProps {
  lead: string;
  onWatch: () => void;
  onHow: () => void;
}

const LINES = ['See the byte', 'that changed.'];

export function Hero({ lead, onWatch, onHow }: HeroProps) {
  return (
    <div className="hero-copy">
      <p className="hero-kicker">Local decode · no server</p>
      <h1 aria-label="See the byte that changed.">
        {LINES.map((line, index) => (
          <span key={line} className="hero-line" style={{ animationDelay: `${0.08 + index * 0.12}s` }}>
            <span>{line}</span>
          </span>
        ))}
      </h1>
      <p className="hero-lead">{lead}</p>
      <div className="hero-actions">
        <button type="button" className="hero-cta" onClick={onWatch}>
          Watch the bytes
        </button>
        <button type="button" className="hero-cta hero-cta-ghost" onClick={onHow}>
          How it works
        </button>
      </div>
    </div>
  );
}
