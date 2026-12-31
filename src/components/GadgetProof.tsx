interface GadgetProofProps {
  recordedActive: boolean;
  liveActive: boolean;
  onRecordedLog: () => void;
  onLive: () => void;
}

export function GadgetProof({ recordedActive, liveActive, onRecordedLog, onLive }: GadgetProofProps) {
  return (
    <section id="gadget" className="gadget-proof">
      <div>
        <p className="coach-kicker">Same decode, real gadget</p>
        <h2>The same compare runs on a serial-monitor dump.</h2>
        <p>
          Timestamps and RX prefixes are stripped, then the same Action A / Action B compare runs.
          Connect a serial or Bluetooth device to repeat it on hardware.
        </p>
      </div>
      <div className="gadget-proof-actions">
        <button
          type="button"
          onClick={onRecordedLog}
          className={`gadget-proof-btn ${recordedActive ? 'is-active' : ''}`}
        >
          Decode the recorded serial log
        </button>
        <button
          type="button"
          onClick={onLive}
          className={`gadget-proof-btn gadget-proof-btn-live ${liveActive ? 'is-active' : ''}`}
        >
          Capture my gadget
        </button>
      </div>
    </section>
  );
}
