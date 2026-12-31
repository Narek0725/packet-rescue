import { describe, expect, it } from 'vitest';
import { appendPacketCapped, LIVE_CAPTURE_PACKET_CAP } from './captureBuffer';
import type { Packet } from '../transports/types';

function pkt(id: string): Packet {
  return { id, ts: 0, dir: 'rx', bytes: new Uint8Array([0xaa]) };
}

describe('appendPacketCapped', () => {
  it('appends until the cap is reached', () => {
    let packets: Packet[] = [];
    packets = appendPacketCapped(packets, pkt('1'), 3);
    packets = appendPacketCapped(packets, pkt('2'), 3);
    packets = appendPacketCapped(packets, pkt('3'), 3);
    expect(packets.map((p) => p.id)).toEqual(['1', '2', '3']);
  });

  it('drops the oldest packet once the cap is exceeded', () => {
    let packets: Packet[] = [pkt('1'), pkt('2'), pkt('3')];
    packets = appendPacketCapped(packets, pkt('4'), 3);
    expect(packets.map((p) => p.id)).toEqual(['2', '3', '4']);
    expect(packets).toHaveLength(3);
  });

  it('uses the default live-capture cap', () => {
    let packets: Packet[] = [];
    for (let i = 0; i < LIVE_CAPTURE_PACKET_CAP + 5; i++) {
      packets = appendPacketCapped(packets, pkt(String(i)));
    }
    expect(packets).toHaveLength(LIVE_CAPTURE_PACKET_CAP);
    expect(packets[0].id).toBe('5');
    expect(packets[packets.length - 1].id).toBe(String(LIVE_CAPTURE_PACKET_CAP + 4));
  });
});
