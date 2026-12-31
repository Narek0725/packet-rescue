export interface Packet {
  id: string;
  ts: number; // performance.now() in ms
  dir: 'tx' | 'rx';
  bytes: Uint8Array;
  label?: 'A' | 'B';
}

export interface TransportConfig {
  baudRate?: number;
  serviceUuid?: string;
  writeCharUuid?: string;
  notifyCharUuid?: string;
  optionalServices?: string[];
}

export interface TransportAdapter {
  kind: 'sample' | 'serial' | 'ble' | 'usb';
  connect(config?: TransportConfig): Promise<void>;
  disconnect(): Promise<void>;
  send(bytes: Uint8Array): Promise<void>;
  onPacket(cb: (pkt: Packet) => void): () => void;
}