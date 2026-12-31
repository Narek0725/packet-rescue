import type { Packet, TransportAdapter, TransportConfig } from './types';

/**
 * WebUSB transport stub (deferred to v1.1).
 *
 * Note for Windows users: WebUSB requires the device to be bound to the WinUSB
 * driver (commonly installed via Zadig on Windows) instead of a vendor/HID/CDC
 * driver, which can temporarily break the vendor's native desktop software.
 * No UI is exposed for WebUSB in v1.0.
 */
export class WebUsbAdapter implements TransportAdapter {
  readonly kind = 'usb' as const;

  async connect(_config?: TransportConfig): Promise<void> {
    throw new Error('WebUSB transport is planned for v1.1 and is not enabled yet.');
  }

  async disconnect(): Promise<void> {
    // Nothing to release in stub.
  }

  async send(_bytes: Uint8Array): Promise<void> {
    throw new Error('WebUSB transport is planned for v1.1 and is not enabled yet.');
  }

  onPacket(_cb: (pkt: Packet) => void): () => void {
    return () => {};
  }
}
