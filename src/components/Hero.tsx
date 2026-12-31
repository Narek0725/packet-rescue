interface HeroProps {
  lead: string;
  onWatch: () => void;
  onHow: () => void;
}

export function Hero({ lead, onWatch, onHow }: HeroProps) {
  return (
    <div className="hero-copy">
      <p className="hero-kicker">Local decode · no server</p>
      <h1>
        See the byte
        <br />
        that changed.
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
