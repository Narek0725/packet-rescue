import type { Packet } from '../transports/types';
import { formatHexBytes, parseHexFrame } from './hex';

export interface SessionPacket {
  id: string;
  ts: number;
  dir: 'tx' | 'rx';
  label?: 'A' | 'B';
  hex: string;
}

export interface SavedSession {
  version: 1;
  savedAt: string;
  sourceMode: 'sample' | 'custom' | 'live';
  sampleId: string;
  liveLabelA: string;
  liveLabelB: string;
  rawA: string;
  rawB: string;
  packets: SessionPacket[];
}

export interface SessionDraft {
  sourceMode: 'sample' | 'custom' | 'live';
  sampleId: string;
  liveLabelA: string;
  liveLabelB: string;
  rawA: string;
  rawB: string;
  packets: Packet[];
}

export function serializeSession(draft: SessionDraft): SavedSession {
  return {
    version: 1,
    savedAt: new Date().toISOString(),
    sourceMode: draft.sourceMode,
    sampleId: draft.sampleId,
    liveLabelA: draft.liveLabelA,
    liveLabelB: draft.liveLabelB,
    rawA:
      draft.sourceMode === 'custom'
        ? draft.rawA
        : hexLinesFromPackets(draft.packets, 'A') || draft.rawA,
    rawB:
      draft.sourceMode === 'custom'
        ? draft.rawB
        : hexLinesFromPackets(draft.packets, 'B') || draft.rawB,
    packets: draft.packets.map((pkt) => ({
      id: pkt.id,
      ts: pkt.ts,
      dir: pkt.dir,
      label: pkt.label,
      hex: formatHexBytes(pkt.bytes),
    })),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function parseSavedSession(raw: unknown): { session: SavedSession | null; error: string | null } {
  if (!isRecord(raw)) {
    return { session: null, error: 'Session file must be a JSON object.' };
  }
  if (raw.version !== 1) {
    return { session: null, error: 'Unsupported session file version.' };
  }
  if (raw.sourceMode !== 'sample' && raw.sourceMode !== 'custom' && raw.sourceMode !== 'live') {
    return { session: null, error: 'Session file is missing a valid source mode.' };
  }
  if (!Array.isArray(raw.packets)) {
    return { session: null, error: 'Session file is missing packets.' };
  }

  const packets: SessionPacket[] = [];
  for (let i = 0; i < raw.packets.length; i++) {
    const item = raw.packets[i];
    if (!isRecord(item) || typeof item.hex !== 'string') {
      return { session: null, error: `Packet ${i + 1} is invalid.` };
    }
    const parsed = parseHexFrame(item.hex);
    if (!parsed.ok) {
      return { session: null, error: `Packet ${i + 1}: ${parsed.error}` };
    }
    const dir = item.dir === 'tx' ? 'tx' : item.dir === 'rx' ? 'rx' : null;
    if (!dir) {
      return { session: null, error: `Packet ${i + 1} has an invalid direction.` };
    }
    const label = item.label === 'A' || item.label === 'B' ? item.label : undefined;
    packets.push({
      id: typeof item.id === 'string' && item.id ? item.id : `loaded-${i + 1}`,
      ts: typeof item.ts === 'number' && Number.isFinite(item.ts) ? item.ts : i,
      dir,
      label,
      hex: formatHexBytes(parsed.bytes),
    });
  }

  return {
    session: {
      version: 1,
      savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : new Date().toISOString(),
      sourceMode: raw.sourceMode,
      sampleId: typeof raw.sampleId === 'string' ? raw.sampleId : '',
      liveLabelA: typeof raw.liveLabelA === 'string' ? raw.liveLabelA : 'Live A',
      liveLabelB: typeof raw.liveLabelB === 'string' ? raw.liveLabelB : 'Live B',
      rawA: typeof raw.rawA === 'string' ? raw.rawA : '',
      rawB: typeof raw.rawB === 'string' ? raw.rawB : '',
      packets,
    },
    error: null,
  };
}

export function packetsFromSession(session: SavedSession): Packet[] {
  return session.packets.map((pkt) => {
    const parsed = parseHexFrame(pkt.hex);
    return {
      id: pkt.id,
      ts: pkt.ts,
      dir: pkt.dir,
      label: pkt.label,
      bytes: parsed.bytes,
    };
  });
}

export function hexLinesFromPackets(packets: Packet[], label: 'A' | 'B'): string {
  return packets
    .filter((pkt) => pkt.label === label)
    .map((pkt) => formatHexBytes(pkt.bytes))
    .join('\n');
}
