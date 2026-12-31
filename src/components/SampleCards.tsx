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
    <section id="capture" className="space-y-3">
      <div>
        <p className="coach-kicker">Step 1 · Pick a capture</p>
        <h3 className="text-lg font-semibold text-white">Start with a sample. No hardware needed.</h3>
      </div>
      <div className="sample-grid">
        {SAMPLES.map((sample) => {
          const plain = PLAIN[sample.id];
          const active = sampleMode && sample.id === activeId;
          return (
            <button
              key={sample.id}
              type="button"
              onClick={() => onSample(sample.id)}
              className={`sample-card ${active ? 'is-active' : ''}`}
            >
              <span className="sample-kicker">{plain?.kicker ?? sample.name}</span>
              <strong>{plain?.title ?? sample.name}</strong>
              <span>{plain?.learn ?? sample.description}</span>
            </button>
          );
        })}
        <button type="button" onClick={onCustom} className={`sample-card ${customActive ? 'is-active' : ''}`}>
          <span className="sample-kicker">Your files</span>
          <strong>Paste hex frames</strong>
          <span>Bring two actions from a log, CSV, or serial dump.</span>
        </button>
        <button type="button" onClick={onLive} className={`sample-card ${liveActive ? 'is-active' : ''}`}>
          <span className="sample-kicker">Real hardware</span>
          <strong>Live Serial or BLE</strong>
          <span>Connect a device and capture Action A, then Action B.</span>
        </button>
      </div>
    </section>
  );
}
