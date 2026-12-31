import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import type { ByteRole, ColumnDiff } from '../engine/diff';
import { THEATER_TIMELINE, theaterCaption, type TheaterBeat } from '../engine/theater';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';

interface PacketTheaterProps {
  actionA: string;
  actionB: string;
  bytesA: number[];
  bytesB: number[];
  columns: ColumnDiff[];
  checksumName: string | null;
  checksumOffset: number | null;
  checksumReady: boolean;
  identity: string;
  onBeat: (beat: TheaterBeat) => void;
  onSelect: (offset: number) => void;
}

const ROLE_CLASS: Record<ByteRole, string> = {
  static: 'is-static',
  changed: 'is-changed',
  counter: 'is-counter',
  tail: 'is-tail',
};

function hex(value: number): string {
  return value.toString(16).toUpperCase().padStart(2, '0');
}

export function PacketTheater({
  actionA,
  actionB,
  bytesA,
  bytesB,
  columns,
  checksumName,
  checksumOffset,
  checksumReady,
  identity,
  onBeat,
  onSelect,
}: PacketTheaterProps) {
  const reduced = usePrefersReducedMotion();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const onBeatRef = useRef(onBeat);
  const [playBeat, setPlayBeat] = useState<TheaterBeat>(0);
  const [playId, setPlayId] = useState(0);
  const [seenPlay, setSeenPlay] = useState(`${identity}:0`);
  const hasFrames = bytesA.length > 0 && bytesB.length > 0;
  const playKey = `${identity}:${playId}`;
  if (playKey !== seenPlay) {
    setSeenPlay(playKey);
    setPlayBeat(0);
  }
  const beat: TheaterBeat = !hasFrames || reduced ? 4 : playBeat;
  const changedColumns = columns.filter((column) => column.role === 'changed');
  const changed = changedColumns[0] ?? null;
  const caption = theaterCaption({
    beat,
    hasFrames,
    changedIndex: changed?.index ?? null,
    changedCount: changedColumns.length,
    valueA: changed ? hex(changed.valuesA[0] ?? 0) : '—',
    valueB: changed ? hex(changed.valuesB[0] ?? 0) : '—',
    checksumName,
    checksumReady,
    checksumOffset,
  });

  useEffect(() => {
    onBeatRef.current = onBeat;
  }, [onBeat]);

  useEffect(() => {
    onBeatRef.current(beat);
  }, [beat]);

  useEffect(() => {
    if (!hasFrames || reduced) return;

    const timers = THEATER_TIMELINE.map(({ beat: next, at }) =>
      window.setTimeout(() => setPlayBeat(next), at),
    );
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [hasFrames, identity, playId, reduced]);

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (reduced || event.pointerType !== 'mouse') return;
    const node = stageRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    node.style.setProperty('--px', x.toFixed(3));
    node.style.setProperty('--py', y.toFixed(3));
  };

  const onPointerLeave = () => {
    const node = stageRef.current;
    if (!node) return;
    node.style.setProperty('--px', '0');
    node.style.setProperty('--py', '0');
  };

  return (
    <div
      ref={stageRef}
      className={`packet-theater beat-${beat}`}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      <div className="theater-glow" aria-hidden="true" />
      <div className="theater-grid" aria-hidden="true" />
      <div className="theater-scan" aria-hidden="true" />

      <div className="theater-toolbar">
        <p className="theater-kicker">Live decode</p>
        <button
          type="button"
          className="theater-replay"
          onClick={() => setPlayId((value) => value + 1)}
          disabled={!hasFrames || reduced}
        >
          Replay the decode
        </button>
      </div>

      {hasFrames ? (
        <div className="theater-sculpture">
          <TheaterFrame
            side="a"
            label={`A · ${actionA}`}
            bytes={bytesA}
            columns={columns}
            beat={beat}
            checksumOffset={checksumOffset}
            onSelect={onSelect}
          />

          <div className="theater-focus" aria-live="polite">
            <p>{changedColumns.length > 1 ? 'Changed bytes' : 'Changed byte'}</p>
            {changed ? (
              <button type="button" onClick={() => onSelect(changed.index)}>
                <small>
                  [{changed.index}]
                  {changedColumns.length > 1 ? ` · ${changedColumns.length} bytes` : ''}
                </small>
                <span>
                  {hex(changed.valuesA[0] ?? 0)}
                  <i>→</i>
                  {hex(changed.valuesB[0] ?? 0)}
                </span>
              </button>
            ) : (
              <strong>None</strong>
            )}
          </div>

          <TheaterFrame
            side="b"
            label={`B · ${actionB}`}
            bytes={bytesB}
            columns={columns}
            beat={beat}
            checksumOffset={checksumOffset}
            onSelect={onSelect}
          />
        </div>
      ) : (
        <div className="theater-empty">
          <p>Paste Action A and Action B, then the packets will assemble here.</p>
        </div>
      )}

      <div className="theater-caption">
        <span>{String(beat).padStart(2, '0')}</span>
        <p>{caption}</p>
      </div>
    </div>
  );
}

function TheaterFrame({
  side,
  label,
  bytes,
  columns,
  beat,
  checksumOffset,
  onSelect,
}: {
  side: 'a' | 'b';
  label: string;
  bytes: number[];
  columns: ColumnDiff[];
  beat: TheaterBeat;
  checksumOffset: number | null;
  onSelect: (offset: number) => void;
}) {
  return (
    <div className={`theater-frame theater-frame-${side}`}>
      <p>{label}</p>
      <div className="theater-bytes">
        {bytes.map((value, index) => {
          const role = columns[index]?.role ?? 'static';
          const locked = beat >= 3 && checksumOffset === index;
          return (
            <button
              key={`${side}-${index}`}
              type="button"
              className={`theater-byte ${ROLE_CLASS[role]} ${locked ? 'is-locked' : ''}`}
              style={{ '--i': index } as CSSProperties}
              onClick={() => onSelect(index)}
              aria-label={`${label}, byte ${index}, ${hex(value)}`}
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
