# Packet Rescue Workbench

**Decode undocumented gadget packets right in the browser.** Compare two captures, isolate payload vs. counter vs. checksum bytes, and export a standalone offline `.html` remote — with no backend, accounts, API keys, or cloud services.

**Live demo:** https://narek0725.github.io/packet-rescue/

**Jump straight to a sample:** [LED Strip (XOR-8)](https://narek0725.github.io/packet-rescue/?sample=led-strip) · [E-Scooter (Counter + Sum)](https://narek0725.github.io/packet-rescue/?sample=scooter-telemetry) · [Modbus RTU (CRC-16)](https://narek0725.github.io/packet-rescue/?sample=modbus-rtu) · [BLE Thermometer (CRC-8)](https://narek0725.github.io/packet-rescue/?sample=ble-thermometer)

![Packet Rescue Workbench showing a live byte diff and matched XOR-8 checksum](docs/screenshot.png)

**30-second walkthrough:** load a sample → inspect the byte diff and checksum match → export an offline `.html` remote

![Packet Rescue walkthrough showing the decode, checksum match, and offline remote export](docs/demo.gif)

---

## Why this exists

Cheap hardware often speaks an undocumented binary protocol. Packet Rescue is built for the moment you have two captures — lights off vs. lights on, scooter stopped vs. moving — and need to see which bytes are payload, which are counters, and which are checksums. Everything runs locally in your browser, so classroom, lab, and field captures never leave your machine.

## Worked example: LED Strip (`XOR-8`)

Two 6-byte frames from the built-in **LED Strip** sample:

| Capture | `[0]` | `[1]` | `[2]` | `[3]` | `[4]` | `[5]` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **A · Light Off (0%)** | `AA` | `03` | **`00`** | `00` | `55` | **`FC`** |
| **B · Bright (50%)** | `AA` | `03` | **`80`** | `00` | `55` | **`7C`** |

- **Changed payload byte:** `[2]` flips from `00` → `80`
- **Checksum match:** `XOR-8` across bytes `[0..4]` sits at byte `[5]` (`AA ^ 03 ^ 00 ^ 00 ^ 55 = FC`; changing `00` to `80` yields `7C`)

## Try it in 30 seconds (no hardware needed)

1. Open the [live demo](https://narek0725.github.io/packet-rescue/) in Chromium (or any modern browser for offline sample replay).
2. Pick a built-in sample or paste your own frames:
   - **LED Strip** (`XOR-8`) — 6-byte brightness command
   - **E-Scooter** (counter + `Sum mod 256`) — 7-byte telemetry with uint16 LE speed
   - **Modbus RTU** (`CRC-16/MODBUS`) — 8-byte register write
   - **BLE Thermometer** (`CRC-8/SMBUS`) — 5-byte notify with uint16 BE temperature
   - **Paste hex** — bring your own two captures
3. Inspect the byte diff and matched checksum/CRC, then jump to **Remote** to prefill controls and export a standalone offline `.html` controller.
4. Use **Save**, **Load**, or **Copy link** to keep or share a capture state locally.

## When to use it (and when not to)

| Tool | Best for | Packet Rescue's edge |
| :--- | :--- | :--- |
| **Wireshark** | Network protocols (TCP/IP, BLE HCI, USB captures) | No network stack required; works on raw Serial/BLE payload bytes and locally pasted hex |
| **Saleae Logic / pulseview** | Capturing and decoding electrical signals | Takes the decoded byte frames and helps reverse-engineer the protocol structure and checksum |
| **Python / binwalk scripts** | Automation, large corpora, custom parsers | Zero setup, visual byte diff, instant checksum search, and a shareable standalone HTML remote |
| **Packet Rescue** | Two A/B captures from an undocumented device | Visual payload/counter/checksum isolation + offline `.html` remote export, all in the browser |

Use Packet Rescue when you can produce two or more frames of the same command/telemetry shape and want to find the changing bytes and trailing integrity check quickly. For high-speed streaming or automated fuzzing, export the logic into your own script.

## What it supports

- **Inputs:** built-in reference samples, pasted hex frames (whitespace/comma/semicolon/colon/pipe separators, optional `0x` prefixes, up to 512 bytes per frame), and imported text logs with optional timestamps and `RX`/`TX` prefixes.
- **Analysis:** column-by-column byte diff (static / changed / counter / tail), checksum/CRC detection with confidence levels, protocol findings, revision inspector, and local session save/load.
- **Checksums:** `XOR-8`, `Sum mod 256`, `2's` and `1's` complement (8-bit and 16-bit), plus CRC-8 (`SMBUS`, `MAXIM-DOW`, `ROHC`, `ITU`), CRC-16 (`MODBUS`, `CCITT-FALSE`, `XMODEM`, `ARC`, `KERMIT`, `X25`, `USB`), and CRC-32 (`ISO-HDLC`, `MPEG-2`, `JAMCRC`).
- **Hardware transport (optional):** Web Serial and Web Bluetooth directly from the browser, with live capture capped at 500 frames.
- **Output:** self-contained `.html` remote (buttons, sliders, toggles) with per-control checksum rules, a TX/RX log, and no external dependencies or CDNs.

## Browser support

| Feature | Chrome / Edge (desktop Chromium) | Firefox / Safari |
| :--- | :---: | :---: |
| Built-in samples, paste hex, diff, checksum search, session save/load, remote export | Yes | Yes |
| Live Web Serial | Yes | No |
| Live Web Bluetooth | Yes | No |

Exported `.html` remotes follow the same browser rules: Web Serial / Web Bluetooth need Chrome or Edge; offline frame preview works anywhere.

## How it works

- **Zero-server client app:** Built with TypeScript, React, Vite, and Tailwind CSS; deployed statically on GitHub Pages. No backend, analytics, API keys, or external CDN scripts/fonts.
- **Background checksum/CRC search:** Runs in a Web Worker (`src/engine/crc.worker.ts`) so frame inspection stays responsive.
- **Standalone HTML export (`src/exporter/buildRemoteHtml.ts`):** Generates a self-contained `.html` controller file that opens offline with no external dependencies.
- **Local session format (`src/engine/session.ts`):** Save/load a versioned JSON snapshot of your captures and settings; no upload.

## Status & known limitations

- **Hardware validation:** Built-in samples are synthetic reference captures derived from common protocols (Modbus RTU, XOR/sum checksums, etc.). Live capture/replay against a broad set of physical devices still needs field testing. If you validate a real device, please share the capture log via a [hardware validation issue](.github/ISSUE_TEMPLATE/hardware-validation.yml).
- **Checksum detection assumptions:** The search checks trailing 1/2/4-byte checksums with slice starts `0..4` and common CRC presets. Custom polynomials, checksums placed mid-frame, or authenticated protocols (e.g. AES-CCM) are out of scope for automatic detection. A high-confidence match is evidence, not proof.
- **Alignment:** Frames of differing length are skipped during column diff and checksum search; the most frequent frame length wins.
- **Live capture cap:** 500 frames to keep the browser responsive.

## Local development

```bash
git clone https://github.com/Narek0725/packet-rescue.git
cd packet-rescue
npm install
npm run dev
```

Run checks and production build:

```bash
npm run typecheck
npm run lint
npm test
VITE_BASE=/packet-rescue/ npm run build
```

## Roadmap

- [ ] Publish one verified real-hardware capture log and matching exported `.html` remote
- [ ] Expand the sample library with community-contributed real-device captures
- [ ] Improve counter/payload heuristics for multi-value and little/big-endian fields
- [ ] Document a repeatable hardware validation checklist

## Contributing & License

See [Contributing](CONTRIBUTING.md) for contribution notes and [issue templates](.github/ISSUE_TEMPLATE/) for bug reports and hardware validation logs.  
Released under the [MIT License](LICENSE). Inter and JetBrains Mono are bundled under the SIL Open Font License.
