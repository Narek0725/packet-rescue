# Contributing

Packet Rescue is a local-first browser workbench. Please keep that guarantee:

- No backend, analytics, API keys, or external CDN scripts/fonts
- MIT-compatible code only
- Do not add WebUSB until the Windows driver story is ready

## Setup

```bash
npm install
npm run dev
```

## Checks

```bash
npm run typecheck
npm run lint
npm test
VITE_BASE=/packet-rescue/ npm run build
```

## Helpful contributions

- **Real-device validation:** Use the [Hardware validation](.github/ISSUE_TEMPLATE/hardware-validation.yml) issue template and include raw hex frames, browser/device details, and the checksum rule you confirmed. Verified captures are the highest-value contribution right now.
- **Bugs:** Use the [Bug report](.github/ISSUE_TEMPLATE/bug_report.yml) template. Include sample frames that reproduce the problem.
- **Features:** Use the [Feature request](.github/ISSUE_TEMPLATE/feature_request.yml) template and explain the protocol/capture that motivates it.

## Pull requests

1. Keep changes focused.
2. Add or update tests for parser, checksum, exporter, or session behavior.
3. Verify sample replay in the browser if you change the UI.
4. Screenshots or short clips help for visual changes.
