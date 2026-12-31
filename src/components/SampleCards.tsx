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
    <section id="capture" className="space-y-2">
      <p className="coach-kicker">Switch capture</p>
      <div className="sample-strip" role="list">
        {SAMPLES.map((sample) => {
          const plain = PLAIN[sample.id];
          const active = sampleMode && sample.id === activeId;
          return (
            <button
              key={sample.id}
              type="button"
              role="listitem"
              title={plain?.learn ?? sample.description}
              onClick={() => onSample(sample.id)}
              className={`sample-chip ${active ? 'is-active' : ''}`}
            >
              {plain?.title ?? sample.name}
            </button>
          );
        })}
        <button
          type="button"
          role="listitem"
          onClick={onCustom}
          className={`sample-chip ${customActive ? 'is-active' : ''}`}
        >
          Paste hex
        </button>
        <button
          type="button"
          role="listitem"
          onClick={onLive}
          className={`sample-chip ${liveActive ? 'is-active' : ''}`}
        >
          Live gadget
        </button>
      </div>
    </section>
  );
}
