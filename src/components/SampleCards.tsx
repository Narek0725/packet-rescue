import { SAMPLES } from '../transports/sampleReplay';

const PLAIN: Record<string, { kicker: string; title: string; learn: string }> = {
  'led-strip': {
    kicker: 'LED strip',
    title: 'LED lights',
    learn: 'Find the brightness byte and a simple XOR checksum.',
  },
  'scooter-telemetry': {
    kicker: 'E-scooter',
    title: 'Scooter speed',
    learn: 'See a counter, a 2-byte speed value, and a sum checksum.',
  },
  'modbus-rtu': {
    kicker: 'Modbus',
    title: 'Industrial write',
    learn: 'Spot a written value and a CRC-16 at the end.',
  },
  'ble-thermometer': {
    kicker: 'Bluetooth',
    title: 'Thermometer',
    learn: 'Read temperature bytes and a CRC-8.',
  },
};

interface SampleCardsProps {
  activeId: string;
  sampleMode: boolean;
  onSample: (id: string) => void;
  onCustom: () => void;
  onLive: () => void;
  customActive: boolean;
  liveActive: boolean;
}

export function SampleCards({
  activeId,
  sampleMode,
  onSample,
  onCustom,
  onLive,
  customActive,
  liveActive,
}: SampleCardsProps) {
  return (
    <section id="capture" className="sample-switch">
      <p className="wb-kicker">Switch capture</p>
      <div className="sample-strip" role="list">
        {SAMPLES.map((sample) => {
          const plain = PLAIN[sample.id];
          const active = sampleMode && sample.id === activeId;
          return (
            <button
              key={sample.id}
              type="button"
              role="listitem"
              aria-pressed={active}
              title={plain?.learn ?? sample.description}
              onClick={() => onSample(sample.id)}
              className={`sample-choice ${active ? 'is-active' : ''}`}
            >
              <span className="sample-kicker">{plain?.kicker ?? sample.name}</span>
              <strong>{plain?.title ?? sample.name}</strong>
              <span>{plain?.learn ?? sample.description}</span>
            </button>
          );
        })}
        <button
          type="button"
          role="listitem"
          aria-pressed={customActive}
          onClick={onCustom}
          className={`sample-choice ${customActive ? 'is-active' : ''}`}
        >
          <span className="sample-kicker">Your frames</span>
          <strong>Paste hex</strong>
          <span>Paste or import Action A and Action B from a log.</span>
        </button>
        <button
          type="button"
          role="listitem"
          aria-pressed={liveActive}
          onClick={onLive}
          className={`sample-choice ${liveActive ? 'is-active' : ''}`}
        >
          <span className="sample-kicker">Hardware</span>
          <strong>Live gadget</strong>
          <span>Capture Serial or Bluetooth frames in this browser.</span>
        </button>
      </div>
    </section>
  );
}
