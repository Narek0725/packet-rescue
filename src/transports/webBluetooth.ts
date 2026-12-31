import type { Packet, TransportAdapter, TransportConfig } from './types';

export interface DiscoveredCharacteristic {
  serviceUuid: string;
  uuid: string;
  canRead: boolean;
  canWrite: boolean;
  canWriteWithoutResponse: boolean;
  canNotify: boolean;
}

export interface DiscoveredService {
  uuid: string;
  characteristics: DiscoveredCharacteristic[];
}

export interface BleConnectOptions extends TransportConfig {
  namePrefix?: string;
}

export const BLE_PRESETS = [
  {
    label: '0xFFE0 (HM-10 / JDY / LED)',
    serviceUuid: '0000ffe0-0000-1000-8000-00805f9b34fb',
    shortUuid: '0xFFE0',
  },
  {
    label: 'Nordic UART (NUS)',
    serviceUuid: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
    shortUuid: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
  },
] as const;

export function parseOptionalServices(raw: string): BluetoothServiceUUID[] {
  return raw
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((token) => {
      if (/^0x[0-9a-f]{4,8}$/i.test(token)) {
        return parseInt(token, 16);
      }
      if (/^[0-9a-f]{4}$/i.test(token)) {
        return parseInt(token, 16);
      }
      return token.toLowerCase();
    });
}

export class WebBluetoothAdapter implements TransportAdapter {
  readonly kind = 'ble' as const;
  private device: BluetoothDevice | null = null;
  private server: BluetoothRemoteGATTServer | null = null;
  private writeChar: BluetoothRemoteGATTCharacteristic | null = null;
  private notifyChar: BluetoothRemoteGATTCharacteristic | null = null;
  private charMap = new Map<string, BluetoothRemoteGATTCharacteristic>();
  private services: DiscoveredService[] = [];
  private listeners = new Set<(pkt: Packet) => void>();
  private disconnectHandlers = new Set<() => void>();
  private seq = 0;

  private readonly onGattDisconnected = () => {
    this.notifyChar = null;
    this.writeChar = null;
    this.server = null;
    this.charMap.clear();
    this.services = [];
    for (const cb of this.disconnectHandlers) cb();
  };

  private readonly onCharacteristicValueChanged = (event: Event) => {
    const target = event.target as BluetoothRemoteGATTCharacteristic | null;
    const view = target?.value;
    if (!view) return;
    const bytes = new Uint8Array(view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength));
    this.emit({
      id: `ble-rx-${++this.seq}`,
      ts: performance.now(),
      dir: 'rx',
      bytes,
    });
  };

  isConnected(): boolean {
    return this.server?.connected === true;
  }

  getDeviceName(): string | null {
    return this.device?.name ?? this.device?.id ?? null;
  }

  getDiscoveredServices(): DiscoveredService[] {
    return this.services;
  }

  onDisconnect(cb: () => void): () => void {
    this.disconnectHandlers.add(cb);
    return () => {
      this.disconnectHandlers.delete(cb);
    };
  }

  async connect(config?: BleConnectOptions): Promise<void> {
    if (!navigator.bluetooth) {
      throw new Error(
        'Web Bluetooth is not supported in this browser. Use Chrome/Edge (desktop/Android), Bluefy on iOS, or Sample Replay mode.',
      );
    }

    if (this.device) {
      await this.disconnect();
    }

    const optionalServices =
      config?.optionalServices && config.optionalServices.length > 0
        ? parseOptionalServices(config.optionalServices.join(','))
        : parseOptionalServices(BLE_PRESETS.map((p) => p.serviceUuid).join(','));

    const namePrefix = config?.namePrefix?.trim();
    const requestOptions: BluetoothRequestDeviceOptions = namePrefix
      ? {
          filters: [{ namePrefix }],
          optionalServices,
        }
      : {
          acceptAllDevices: true,
          optionalServices,
        };

    const device = await navigator.bluetooth.requestDevice(requestOptions);
    if (!device.gatt) {
      throw new Error('Selected Bluetooth device does not expose a GATT server.');
    }

    device.addEventListener('gattserverdisconnected', this.onGattDisconnected);
    const server = await device.gatt.connect();

    this.device = device;
    this.server = server;
    await this.enumerateServices(server);

    if (config?.notifyCharUuid) {
      await this.selectNotifyCharacteristic(config.notifyCharUuid);
    }
    if (config?.writeCharUuid) {
      this.selectWriteCharacteristic(config.writeCharUuid);
    }
  }

  private async enumerateServices(server: BluetoothRemoteGATTServer): Promise<void> {
    this.charMap.clear();
    const discovered: DiscoveredService[] = [];
    const primaryServices = await server.getPrimaryServices();

    for (const service of primaryServices) {
      const chars: DiscoveredCharacteristic[] = [];
      try {
        const list = await service.getCharacteristics();
        for (const ch of list) {
          this.charMap.set(ch.uuid.toLowerCase(), ch);
          chars.push({
            serviceUuid: service.uuid,
            uuid: ch.uuid,
            canRead: ch.properties.read,
            canWrite: ch.properties.write,
            canWriteWithoutResponse: ch.properties.writeWithoutResponse,
            canNotify: ch.properties.notify || ch.properties.indicate,
          });
        }
      } catch {
        // Some protected services reject characteristic enumeration.
      }
      discovered.push({ uuid: service.uuid, characteristics: chars });
    }

    this.services = discovered;
  }

  selectWriteCharacteristic(uuid: string): void {
    const ch = this.charMap.get(uuid.toLowerCase()) ?? null;
    this.writeChar = ch;
  }

  async selectNotifyCharacteristic(uuid: string): Promise<void> {
    if (this.notifyChar) {
      this.notifyChar.removeEventListener(
        'characteristicvaluechanged',
        this.onCharacteristicValueChanged,
      );
      try {
        await this.notifyChar.stopNotifications();
      } catch {
        // Ignore stop errors when switching characteristics.
      }
      this.notifyChar = null;
    }

    if (!uuid) return;
    const ch = this.charMap.get(uuid.toLowerCase());
    if (!ch) return;

    ch.addEventListener('characteristicvaluechanged', this.onCharacteristicValueChanged);
    await ch.startNotifications();
    this.notifyChar = ch;
  }

  async send(bytes: Uint8Array): Promise<void> {
    if (!this.server?.connected) {
      throw new Error('Bluetooth device is not connected.');
    }
    if (!this.writeChar) {
      throw new Error('Select a writable BLE characteristic before sending.');
    }

    const payload = bytes.slice();
    if (this.writeChar.properties.writeWithoutResponse && !this.writeChar.properties.write) {
      await this.writeChar.writeValueWithoutResponse(payload);
    } else if (this.writeChar.properties.write) {
      await this.writeChar.writeValueWithResponse(payload);
    } else {
      await this.writeChar.writeValue(payload);
    }

    this.emit({
      id: `ble-tx-${++this.seq}`,
      ts: performance.now(),
      dir: 'tx',
      bytes: payload,
    });
  }

  async disconnect(): Promise<void> {
    if (this.notifyChar) {
      this.notifyChar.removeEventListener(
        'characteristicvaluechanged',
        this.onCharacteristicValueChanged,
      );
      try {
        await this.notifyChar.stopNotifications();
      } catch {
        // Ignore teardown errors.
      }
      this.notifyChar = null;
    }

    this.writeChar = null;
    this.charMap.clear();
    this.services = [];

    if (this.device) {
      this.device.removeEventListener('gattserverdisconnected', this.onGattDisconnected);
      if (this.device.gatt?.connected) {
        this.device.gatt.disconnect();
      }
      this.device = null;
    }

    this.server = null;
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
