import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';

const METRICS = [
  { value: 4, label: 'Built-in captures, ready without hardware.' },
  { value: 14, label: 'CRC presets, plus XOR and sum formulas.' },
  { value: 0, label: 'Servers. Parsing and export stay in this browser.' },
];

export function ImpactStrip() {
  const reduced = usePrefersReducedMotion();
  const rootRef = useRef<HTMLElement | null>(null);
  const [shown, setShown] = useState(false);
  const visible = reduced || shown;

  useEffect(() => {
    if (reduced) return;
    const node = rootRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setShown(true);
      },
      { threshold: 0.35 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [reduced]);

  return (
    <section ref={rootRef} className="impact-strip reveal" aria-label="Workbench facts">
      <p className="hero-kicker">Local workbench</p>
      <h2>Facts that stay true on every capture.</h2>
      <div className="impact-grid">
        {METRICS.map((metric) => (
          <article key={metric.label}>
            <p className="impact-value">
              <CountUp value={metric.value} play={visible} instant={reduced} />
            </p>
            <p>{metric.label}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function CountUp({ value, play, instant }: { value: number; play: boolean; instant: boolean }) {
  const [current, setCurrent] = useState(0);
  const display = instant || value === 0 ? value : current;

  useEffect(() => {
    if (!play || instant || value === 0) return;
    const start = performance.now();
    const duration = 900;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      setCurrent(Math.round(value * eased));
      if (t < 1) frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [instant, play, value]);

  return <>{display}</>;
}
