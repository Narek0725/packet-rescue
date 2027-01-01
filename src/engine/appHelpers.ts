import type { Packet } from '../transports/types';
import type { ByteSpan } from './inspector';
import { resolveSampleRequest } from './sampleUrl';
import { SAMPLES } from '../transports/sampleReplay';

export const toHex = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');
export const toBin = (n: number) => n.toString(2).padStart(8, '0');
export const sliceHex = (bytes: Uint8Array) => Array.from(bytes).map(toHex).join(' ');

export function getUniqueSlices(packets: Packet[], start: number, span: ByteSpan): Uint8Array[] {
  const seen = new Set<string>();
  const out: Uint8Array[] = [];
  for (const pkt of packets) {
    if (start + span > pkt.bytes.length) continue;
    const slice = pkt.bytes.slice(start, start + span);
    const key = Array.from(slice).map(toHex).join('');
    if (!seen.has(key)) {
      seen.add(key);
      out.push(slice);
    }
  }
  return out;
}

export function parseNumericInput(raw: string, fallback: number): { value: number; valid: boolean } {
  if (raw.trim() === '') return { value: fallback, valid: true };
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return { value: fallback, valid: false };
  return { value: parsed, valid: true };
}

export function readSampleRequestFromUrl() {
  if (typeof window === 'undefined') {
    return { id: SAMPLES[0].id, unknown: null as string | null };
  }
  const requested = new URLSearchParams(window.location.search).get('sample');
  return resolveSampleRequest(
    requested,
    SAMPLES.map((sample) => sample.id),
    SAMPLES[0].id,
  );
}

export function writeSampleIdToUrl(sampleId: string): void {
  const url = new URL(window.location.href);
  url.searchParams.set('sample', sampleId);
  window.history.replaceState({}, '', url);
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}
