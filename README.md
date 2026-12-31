# Packet Rescue Workbench

Local-first, zero-server browser workbench for diffing Serial/BLE hardware packets, detecting checksums/CRCs, capturing live data, and exporting offline HTML remotes.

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
npx tsc --noEmit
npx vitest run
npm run build
```

## Hosting on GitHub Pages
A static GitHub Pages workflow is included at `.github/workflows/deploy.yml`. It sets `VITE_BASE=/<repo-name>/` during the Vite build so assets resolve cleanly on project subpaths.

## Hardware Testing Note
Live Web Serial and Web Bluetooth hardware testing requires a **Chromium-based browser** (or Bluefy on iOS for BLE) served over **HTTPS or `localhost`**. If a browser blocks hardware access when opening an exported `remote.html` via `file://`, serve it from `localhost` or host it on GitHub Pages.
