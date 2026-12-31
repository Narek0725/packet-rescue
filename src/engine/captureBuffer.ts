import type { Packet } from '../transports/types';

/** Keep live captures bounded so long sessions stay responsive. */
export const LIVE_CAPTURE_PACKET_CAP = 500;

/** Serial RX frames are flushed at this size if no idle gap or delimiter arrives. */
export const SERIAL_RX_FRAME_CAP = 512;

export function appendPacketCapped(
  prev: Packet[],
  packet: Packet,
  cap = LIVE_CAPTURE_PACKET_CAP,
): Packet[] {
  if (cap <= 0) return [];
  if (prev.length < cap) return [...prev, packet];
  return [...prev.slice(prev.length - cap + 1), packet];
}
