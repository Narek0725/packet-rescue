import { SERIAL_RX_FRAME_CAP } from '../engine/captureBuffer';
import type { Packet, TransportAdapter, TransportConfig } from './types';

export interface SerialFramingOptions {
  baudRate?: number;
  idleTimeoutMs?: number;
  delimiterByte?: number | null;
}

export class WebSerialAdapter implements TransportAdapter {
  readonly kind = 'serial' as const;
  private port: SerialPort | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private listeners = new Set<(pkt: Packet) => void>();
  private readLoopPromise: Promise<void> | null = null;
  private disconnectHandlers = new Set<() => void>();
  private rxBuffer: number[] = [];
  private idleTimer: number | null = null;
  private idleTimeoutMs = 30;
  private delimiterByte: number | null = null;
  private closing = false;
  private seq = 0;

  private readonly onPortDisconnect = () => {
    this.flushBuffer();
    this.port = null;
    this.reader = null;
    for (const cb of this.disconnectHandlers) cb();
  };

  isConnected(): boolean {
    return this.port !== null;
  }

  updateFraming(opts: { idleTimeoutMs?: number; delimiterByte?: number | null }): void {
    if (opts.idleTimeoutMs !== undefined && Number.isFinite(opts.idleTimeoutMs)) {
      this.idleTimeoutMs = Math.max(5, Math.min(2000, Math.round(opts.idleTimeoutMs)));
    }
    if (opts.delimiterByte !== undefined) {
      this.delimiterByte = opts.delimiterByte;
    }
  }

  onDisconnect(cb: () => void): () => void {
    this.disconnectHandlers.add(cb);
    return () => {
      this.disconnectHandlers.delete(cb);
    };
  }

  async connect(config?: TransportConfig & SerialFramingOptions): Promise<void> {
    if (!navigator.serial) {
      throw new Error(
        'Web Serial is not supported in this browser. Use desktop Chrome or Edge, or switch to Sample Replay mode.',
      );
    }

    if (this.port) {
      await this.disconnect();
    }

    this.closing = false;
    this.updateFraming({
      idleTimeoutMs: config?.idleTimeoutMs ?? 30,
      delimiterByte: config?.delimiterByte ?? null,
    });

    const baudRate = config?.baudRate ?? 115200;
    if (!Number.isFinite(baudRate) || baudRate <= 0) {
      throw new Error(`Invalid baud rate: ${baudRate}`);
    }

    // Must be called from a user gesture (click handler).
    const port = await navigator.serial.requestPort();
    await port.open({ baudRate });

    port.addEventListener('disconnect', this.onPortDisconnect);
    this.port = port;
    this.readLoopPromise = this.startReading(port);
  }

  private async startReading(port: SerialPort): Promise<void> {
    const readable = port.readable;
    if (!readable) return;

    const reader = readable.getReader();
    this.reader = reader;

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value && value.length > 0) {
          this.handleChunk(value);
        }
      }
    } catch (err) {
      if (!this.closing) {
        const message = err instanceof Error ? err.message : String(err);
        // Surface unexpected disconnects to UI listeners.
        if (message) {
          for (const cb of this.disconnectHandlers) cb();
        }
      }
    } finally {
      this.flushBuffer();
      try {
        reader.releaseLock();
      } catch {
        // Ignore if already unlocked.
      }
      if (this.reader === reader) {
        this.reader = null;
      }
    }
  }

  private handleChunk(chunk: Uint8Array): void {
    for (let i = 0; i < chunk.length; i++) {
      const byte = chunk[i];
      this.rxBuffer.push(byte);
      if (this.delimiterByte !== null && byte === this.delimiterByte) {
        this.flushBuffer();
      } else if (this.rxBuffer.length >= SERIAL_RX_FRAME_CAP) {
        this.flushBuffer();
      }
    }

    if (this.rxBuffer.length > 0) {
      this.resetIdleTimer();
    }
  }

  private resetIdleTimer(): void {
    if (this.idleTimer !== null) {
      window.clearTimeout(this.idleTimer);
    }
    this.idleTimer = window.setTimeout(() => {
      this.idleTimer = null;
      this.flushBuffer();
    }, this.idleTimeoutMs);
  }

  private flushBuffer(): void {
    if (this.idleTimer !== null) {
      window.clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (this.rxBuffer.length === 0) return;

    const bytes = new Uint8Array(this.rxBuffer);
    this.rxBuffer = [];
    this.emit({
      id: `ser-rx-${++this.seq}`,
      ts: performance.now(),
      dir: 'rx',
      bytes,
    });
  }

  async send(bytes: Uint8Array): Promise<void> {
    if (!this.port || !this.port.writable) {
      throw new Error('Serial port is not connected.');
    }
    const writer = this.port.writable.getWriter();
    try {
      await writer.write(bytes);
      this.emit({
        id: `ser-tx-${++this.seq}`,
        ts: performance.now(),
        dir: 'tx',
        bytes: bytes.slice(),
      });
    } finally {
      writer.releaseLock();
    }
  }

  async disconnect(): Promise<void> {
    this.closing = true;
    this.flushBuffer();

    const reader = this.reader;
    const port = this.port;
    this.reader = null;
    this.port = null;

    if (reader) {
      try {
        await reader.cancel();
      } catch {
        // Ignore cancel errors during teardown.
      }
    }

    if (this.readLoopPromise) {
      try {
        await this.readLoopPromise;
      } catch {
        // Ignore read loop errors during teardown.
      }
      this.readLoopPromise = null;
    }

    if (port) {
      port.removeEventListener('disconnect', this.onPortDisconnect);
      try {
        await port.close();
      } catch {
        // Ignore close errors if port was already removed.
      }
    }
  }

  onPacket(cb: (pkt: Packet) => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private emit(pkt: Packet): void {
    for (const cb of this.listeners) cb(pkt);
  }
}
