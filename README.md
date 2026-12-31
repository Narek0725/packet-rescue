# Packet Rescue Workbench

**Decode gadget packets in the browser.** Beginners can follow a 3-step demo. Enthusiasts still get byte diffs, checksum/CRC search, and an offline remote export — with no backend, API keys, or cloud services.

**Live demo:** [https://narek0725.github.io/packet-rescue/](https://narek0725.github.io/packet-rescue/)  
Share a sample directly: [LED Strip](https://narek0725.github.io/packet-rescue/?sample=led-strip) · [E-Scooter](https://narek0725.github.io/packet-rescue/?sample=scooter-telemetry) · [Modbus RTU](https://narek0725.github.io/packet-rescue/?sample=modbus-rtu) · [BLE Thermometer](https://narek0725.github.io/packet-rescue/?sample=ble-thermometer)

![Packet Rescue first screen showing the changed LED brightness byte and checksum](docs/screenshot.png)

## Why this exists

Cheap hardware often speaks an undocumented binary protocol. Packet Rescue is built for the moment you have two captures — lights off vs lights on, scooter stopped vs moving — and need to see which bytes are payload, which are counters, and which are checksums. Everything runs locally, so classroom, lab, and field captures never leave the machine.

## 60-second demo

1. Open the [live demo](https://narek0725.github.io/packet-rescue/?sample=led-strip) or run `npm run dev`. The LED capture is already decoded: Action A, Action B, the changed brightness byte `[2]`, and the checksum.
2. Press **Decode the recorded gadget log** to run the same compare on a timestamped USB-serial dump of that protocol. **Capture my gadget** opens live Serial or Bluetooth when you have a device.
3. The remote builder prefills from the capture on screen; then use **Copy lab notes** or **Download remote.html**.

No hardware is required for this path. Keyboard: `←` `→` to move bytes, `1` `2` `4` to change span, `Esc` to clear.

## Features

- Action A vs Action B byte diff with static / changed / counter / tail roles
- Protocol findings card with copyable lab notes
- Guided live workbench: sample cards, a two-action decode stage, and a plain-language byte coach
- First-screen packet theater: messages assemble, a scan compares them, the changed byte lifts, and the checksum locks
- Playable byte animation, sticky section nav, and reduced-motion support
- Editorial first screen, 3-step walkthrough, and FAQ for beginners, with offsets and CRC details kept for enthusiasts
- Multi-byte inspector with endianness, signed values, ASCII, and linear scaling
- Checksum and CRC solver (XOR, sums, complements, and 14 CRC presets) in a Web Worker
- Four built-in captures: LED XOR, scooter telemetry, Modbus RTU, BLE thermometer
- Shareable sample URLs (`?sample=led-strip`)
- Paste or import `.hex` / `.csv` / `.txt` / `.log` frames with per-line error reporting
- Live capture over Web Serial or Web Bluetooth, with a bounded packet buffer
- Save and load a captured session as a local JSON file
- Remote builder with per-control checksums, hex validation, and a live TX preview
- Export a single offline `remote.html` that talks to hardware over Web Serial or Web Bluetooth

## Zero-Server Guarantee
- No backend servers, no cloud APIs, no API keys, no analytics, and no external CDN scripts or fonts.
- All parsing, diffing, CRC solving, live device capture, and HTML remote generation run 100% locally in your browser.
- Pure MIT-friendly TypeScript only (no GPLv3 / CRC RevEng WASM bundled).

## Supported Browsers
| Mode | Supported Browsers |
| --- | --- |
| Sample Replay, Paste/Import, Diff, Inspector, CRC Solver, Remote Exporter | All modern desktop & mobile browsers |
| **Web Serial** (live capture & exported serial remote) | Desktop **Chrome** / **Edge** (Chromium) |
| **Web Bluetooth** (live capture & exported BLE remote) | **Chrome** / **Edge** (desktop & Android), **Bluefy** (iOS) |

Safari and Firefox do not support Web Serial or Web Bluetooth; an inline guardrail banner guides users to compatible browsers or Sample Replay mode. WebUSB is currently a typed stub only (deferred to v1.1 due to Windows WinUSB/Zadig driver requirements).

## Local Development
```bash
npm install
npm run dev
```

## Verification & Build
```bash
npm run typecheck
npm run lint
npm test
npm run build
```

`npm run typecheck` runs `tsc -b` so the app and Vite config are actually checked. The root `tsconfig.json` is a solution file (`"files": []` plus project references), so `npx tsc --noEmit` does not type-check the project.

For a GitHub Pages production build:

```bash
VITE_BASE=/packet-rescue/ npm run build
```

## Hosting on GitHub Pages
A static GitHub Pages workflow is included at `.github/workflows/deploy.yml`. It type-checks, lints, and runs tests before building with `VITE_BASE=/<repo-name>/` so assets resolve on project subpaths. Pull requests run the same checks in `.github/workflows/ci.yml`.

If a deploy fails with `Branch "main" is not allowed to deploy to github-pages`, allow `main` under **Settings → Environments → github-pages**, set **Settings → Pages → Source** to **GitHub Actions**, then re-run the workflow.

The live demo is [https://narek0725.github.io/packet-rescue/](https://narek0725.github.io/packet-rescue/). After merging UI changes, wait for the Pages workflow on `main` to finish before expecting the public site to update.

## Hardware Testing Note
Live Web Serial and Web Bluetooth hardware testing requires a **Chromium-based browser** (or Bluefy on iOS for BLE) served over **HTTPS or `localhost`**. If a browser blocks hardware access when opening an exported `remote.html` via `file://`, serve it from `localhost` or host it on GitHub Pages.

## Contributing
See [CONTRIBUTING.md](CONTRIBUTING.md).

## License
MIT. See [LICENSE](LICENSE).

Inter and JetBrains Mono are bundled under the SIL Open Font License.
