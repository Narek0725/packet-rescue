const METRICS = [
  { value: '4', label: 'Built-in captures, ready without hardware.' },
  { value: '14', label: 'CRC presets, plus XOR and sum formulas.' },
  { value: '0', label: 'Servers. Parsing and export stay in this browser.' },
];

export function ImpactStrip() {
  return (
    <section className="impact-strip reveal" aria-label="Workbench facts">
      <p className="hero-kicker">Local workbench</p>
      <h2>Facts that stay true on every capture.</h2>
      <div className="impact-grid">
        {METRICS.map((metric) => (
          <article key={metric.value}>
            <p className="impact-value">{metric.value}</p>
            <p>{metric.label}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
