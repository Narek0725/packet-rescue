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

## Pull requests

1. Keep changes focused.
2. Add or update tests for parser, checksum, exporter, or session behavior.
3. Verify sample replay in the browser if you change the UI.
