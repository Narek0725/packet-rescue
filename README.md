# Packet Rescue Workbench

**Decode undocumented gadget packets right in the browser.** Compare two captures, isolate payload vs. checksum/CRC bytes, and export a standalone offline `.html` remote — with no backend, accounts, API keys, or cloud services.

**Live demo:** https://narek0725.github.io/packet-rescue/  
**Quick sample:** [LED Strip (XOR-8)](https://narek0725.github.io/packet-rescue/?sample=led-strip#how) · [E-Scooter](<E_SCOOTER_LINK>) · [Modbus RTU](<MODBUS_LINK>) · [BLE Thermometer](<THERMOMETER_LINK>)

![Packet Rescue Workbench showing a live byte diff and matched XOR-8 checksum](<YOUR_CURRENT_IMAGE_PATH>)

---

## Why this exists

Cheap hardware often speaks an undocumented binary protocol. Packet Rescue is built for the moment you have two captures — lights off vs. lights on, scooter stopped vs. moving — and need to see which bytes are payload, which are counters, and which are checksums. Everything runs locally in your browser, so classroom, lab, and field captures never leave your machine.

## Worked example: LED Strip (`XOR-8`)

Two 6-byte frames from the built-in **LED lights** sample:

| Capture | `[0]` | `[1]` | `[2]` | `[3]` | `[4]` | `[5]` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **A · Light Off (0%)** | `AA` | `03` | **`00`** | `00` | `55` | **`FC`** |
| **B · Bright (50% / 100%)** | `AA` | `03` | **`80`** | `00` | `55` | **`7C`** |

- **Changed payload byte:** `[2]` flips from `00` → `80`
- **Checksum match:** `XOR-8` across bytes `[0..4]` sits at byte `[5]` (`AA ^ 03 ^ 00 ^ 00 ^ 55 = FC`; changing `00` to `80` yields `7C`)

## Try it in 30 seconds (no hardware needed)

1. Open the [live demo](https://narek0725.github.io/packet-rescue/) in a Chromium browser (or any modern browser for offline sample replay).
2. Pick a built-in capture tab:
   - **LED lights** (`LED Strip` — `XOR-8`)
   - **Scooter speed** (`E-Scooter` — counter + sum)
   - **Industrial write** (`Modbus RTU` — `CRC-16`)
   - **Thermometer** (`BLE Thermometer`)
   - Or paste your own frames under **Paste hex**.
3. Inspect the byte diff and matched checksum/CRC, or jump to **Remote** to build and export a standalone offline `.html` controller.
4. Use **Save**, **Load**, or **Copy link** to keep or share a capture state locally.

## How it works

- **Zero-server client app:** Built with TypeScript, React, Vite, and Tailwind CSS; deployed statically on GitHub Pages.
- **Background checksum/CRC search:** Runs off the main UI thread so frame inspection stays responsive.
- **Standalone HTML export (`src/exporter/buildRemoteHtml.ts`):** Generates a self-contained `.html` controller file that opens offline with no external dependencies.
- **Optional live hardware transport:** Uses Web Serial / Web Bluetooth directly from the browser via the **Live gadget** tab on supported browsers.

## Status & known limitations

- **Browser support:** Live Web Serial and Web Bluetooth require a desktop Chromium browser (Chrome or Edge). Firefox and Safari users can still use all built-in samples, **Paste hex**, and file-based workflows.
- **Hardware validation:** Built-in samples are synthetic reference captures. Live capture/replay against a broad set of third-party physical devices still needs field testing.
- **Open export bugs (tracked for next fix):**
  - When multiple Remote Builder controls use *different* checksums, the exported `.html` file currently keeps only the first checksum (`src/exporter/buildRemoteHtml.ts`).
  - The Remote Builder hex input silently strips invalid characters instead of showing an inline validation error and blocking export.

## Local development

```bash
git clone [https://github.com/Narek0725/packet-rescue.git](https://github.com/Narek0725/packet-rescue.git)
cd packet-rescue
npm install
npm run dev
```

Run checks and production build:

```bash
npm test
npm run build
```

## Roadmap

- [ ] Emit per-control checksum helpers in `src/exporter/buildRemoteHtml.ts` + regression tests
- [ ] Add inline hex validation and block invalid remote exports
- [ ] Publish one verified real-hardware capture log (e.g., STM32 Nucleo or ESP32) and matching exported `.html` remote
- [ ] Replace the README screenshot with a tighter view showing the full diff grid, checksum result, and exported offline remote
- [ ] Align UI tab labels (`Industrial write` → `Modbus RTU`, etc.) with the sample link names

## Contributing & License

See [Contributing](CONTRIBUTING.md) for contribution notes.  
Released under the [MIT License](LICENSE).
## License
MIT. See [LICENSE](LICENSE).

Inter and JetBrains Mono are bundled under the SIL Open Font License.
