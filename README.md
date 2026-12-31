# Packet Rescue Workbench

Diff Serial/BLE hardware packets in the browser, find the checksum or CRC, and export a standalone offline remote — with no backend, API keys, or cloud services.

**Live demo:** [https://narek0725.github.io/packet-rescue/](https://narek0725.github.io/packet-rescue/)  
The demo goes live once GitHub Pages is enabled for this repository (see [Hosting on GitHub Pages](#hosting-on-github-pages)).

![Packet Rescue Workbench showing the LED Strip sample replay](docs/screenshot.png)

## Quick start (sample replay)

1. Open the app (`npm run dev` locally, or the live demo once Pages is enabled).
2. Click **LED Strip (XOR)**. The workbench replays built-in Action A / Action B frames and highlights the brightness byte plus the trailing XOR checksum.
3. Click a byte in the diff table to inspect it, then use **Prefill from current sample/capture** and **Download remote.html** to export an offline remote.

No hardware is required for this path. The other built-in samples cover a rolling counter with Sum-8 and a Modbus RTU CRC-16 frame.

## Features

- Action A vs Action B byte diff with static / changed / counter / tail roles
- Multi-byte inspector with endianness, signed values, ASCII, and linear scaling
- Checksum and CRC solver (XOR, sums, complements, and 14 CRC presets) in a Web Worker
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
A static GitHub Pages workflow is included at `.github/workflows/deploy.yml`. It type-checks, lints, and runs tests before building with `VITE_BASE=/<repo-name>/` so assets resolve on project subpaths.

The last deploy failed with `Branch "main" is not allowed to deploy to github-pages due to environment protection rules`. That is a repository settings issue, not a workflow bug. The owner needs to:

1. Open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Open **Settings → Environments → github-pages**.
3. Under **Deployment branches and tags**, allow `main` (choose **No restriction**, or **Selected branches and tags** and add `main`).
4. Re-run the **Deploy to GitHub Pages** workflow, or push to `main`.

Until those settings are saved, the live demo URL will not publish.

## Hardware Testing Note
Live Web Serial and Web Bluetooth hardware testing requires a **Chromium-based browser** (or Bluefy on iOS for BLE) served over **HTTPS or `localhost`**. If a browser blocks hardware access when opening an exported `remote.html` via `file://`, serve it from `localhost` or host it on GitHub Pages.

## License
MIT. See [LICENSE](LICENSE).
