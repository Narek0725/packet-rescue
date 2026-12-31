import { useEffect, useRef, useState } from 'react';
import type { ByteRole, ColumnDiff } from '../engine/diff';

interface DecodeStageProps {
  actionA: string;
  actionB: string;
  bytesA: number[];
  bytesB: number[];
  columns: ColumnDiff[];
  selectedOffset: number | null;
  onSelect: (offset: number) => void;
  onPlayDone: () => void;
}

const ROLE_CLASS: Record<ByteRole, string> = {
  static: 'decode-static',
  changed: 'decode-changed',
  counter: 'decode-counter',
  tail: 'decode-tail',
};

function hex(value: number): string {
  return value.toString(16).toUpperCase().padStart(2, '0');
}

export function DecodeStage({
  actionA,
  actionB,
  bytesA,
  bytesB,
  columns,
  selectedOffset,
  onSelect,
  onPlayDone,
}: DecodeStageProps) {
  const [phase, setPhase] = useState(0);
  const [playing, setPlaying] = useState(false);
  const onPlayDoneRef = useRef(onPlayDone);

  useEffect(() => {
    onPlayDoneRef.current = onPlayDone;
  }, [onPlayDone]);

  useEffect(() => {
    if (!playing) return;
    const timers = [
      window.setTimeout(() => setPhase(1), 80),
      window.setTimeout(() => setPhase(2), 780),
      window.setTimeout(() => setPhase(3), 1500),
      window.setTimeout(() => {
        setPhase(4);
        setPlaying(false);
        onPlayDoneRef.current();
      }, 2300),
    ];
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [playing]);

  const play = () => {
    setPhase(0);
    setPlaying(true);
  };

  return (
    <section id="decode" className="decode-stage panel">
      <div className="decode-head">
        <div>
          <p className="coach-kicker">/ 02 · Two messages</p>
          <h3>Same gadget. Two messages.</h3>
          <p className="decode-lead">
            Each box is one byte. The amber byte changed. Click it, or play the decode again.
            {playing ? ' Watch the scan move from Action A to Action B.' : ''}
          </p>
        </div>
        <button type="button" onClick={play} className="decode-play" disabled={playing}>
          {playing ? 'Decoding…' : 'Play the decode'}
        </button>
      </div>

      <div className={`decode-beam ${playing ? 'is-on' : ''}`} aria-hidden="true" />

      <div className="decode-rows">
        <DecodeRow
          label={`A · ${actionA}`}
          bytes={bytesA}
          columns={columns}
          selectedOffset={selectedOffset}
          reveal={!playing || phase >= 1}
          highlight={!playing || phase >= 3}
          onSelect={onSelect}
        />
        <DecodeRow
          label={`B · ${actionB}`}
          bytes={bytesB}
          columns={columns}
          selectedOffset={selectedOffset}
          reveal={!playing || phase >= 2}
          highlight={!playing || phase >= 3}
          onSelect={onSelect}
        />
      </div>
    </section>
  );
}

function DecodeRow({
  label,
  bytes,
  columns,
  selectedOffset,
  reveal,
  highlight,
  onSelect,
}: {
  label: string;
  bytes: number[];
  columns: ColumnDiff[];
  selectedOffset: number | null;
  reveal: boolean;
  highlight: boolean;
  onSelect: (offset: number) => void;
}) {
  return (
    <div className={`decode-row ${reveal ? 'is-revealed' : ''}`}>
      <p>{label}</p>
      <div className="decode-bytes">
        {bytes.map((value, index) => {
          const role = columns[index]?.role ?? 'static';
          const selected = selectedOffset === index;
          return (
            <button
              key={index}
              type="button"
              onClick={() => onSelect(index)}
              className={`decode-byte ${ROLE_CLASS[role]} ${selected ? 'is-selected' : ''} ${
                highlight && role !== 'static' ? 'is-hot' : ''
              }`}
              style={{ animationDelay: `${index * 70}ms` }}
            >
              <span>{hex(value)}</span>
              <small>[{index}]</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}
