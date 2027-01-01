import type { ByteRole } from '../engine/diff';

export const ROLE_STYLES: Record<ByteRole, { label: string; cell: string; badge: string }> = {
  static: {
    label: 'Same both times',
    cell: 'byte-static',
    badge: 'role-badge role-static',
  },
  changed: {
    label: 'Changed — likely the value',
    cell: 'byte-changed',
    badge: 'role-badge role-changed',
  },
  counter: {
    label: 'Counter — goes up each message',
    cell: 'byte-counter',
    badge: 'role-badge role-counter',
  },
  tail: {
    label: 'Tail — usually the checksum',
    cell: 'byte-tail',
    badge: 'role-badge role-tail',
  },
};
