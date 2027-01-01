# Hardware validation guide

Packet Rescue ships with synthetic reference samples so anyone can try the workbench without hardware. To build trust in real-device decoding, we want verified capture logs from physical gadgets.

## How to validate a real device safely

1. **Capture two similar states** of the same command or telemetry frame (for example, lights off vs. 50% brightness). Keep framing identical.
2. **Sanitize the bytes.** Remove Wi-Fi credentials, device secrets, serial numbers, or personal identifiers. If a field contains a secret, note its offset and replace it with a fixed placeholder byte.
3. **Record the environment:** device model/firmware if known, transport (Web Serial / Web Bluetooth / logic analyzer / serial monitor), browser + OS, and the two actions that produced each capture.
4. **Run Packet Rescue** on A/B frames and note:
   - the changing byte offsets and your interpretation (payload, counter, endianness),
   - the detected checksum/CRC (algorithm, slice, output offset, endian),
   - whether replaying the frame or exported `.html` remote actually changed the device state.
5. **Open a [Hardware validation issue](https://github.com/Narek0725/packet-rescue/issues/new?template=hardware-validation.yml)** with the raw hex, results, and (optionally) the exported remote HTML.

A capture counts as **verified** only when someone independently confirmed the checksum rule and replayed a generated frame on real hardware. Until then, label it clearly as *unverified*.

## Capture log format

One frame per line. Timestamps and `RX`/`TX` prefixes are optional; Packet Rescue's importer accepts them.

```
12:04:11.102 RX AA 03 00 00 55 FC
12:04:18.441 RX AA 03 80 00 55 7C
```

Plain hex also works:

```
AA 03 00 00 55 FC
AA 03 80 00 55 7C
```

See `docs/captures/example-led-strip.txt` for a worked (synthetic) reference example.
