# Changelog

All notable changes to Packet Rescue Workbench are documented here.

## Unreleased

### Docs & repository polish
- Added an optimized 30-second demo GIF (`docs/demo.gif`) showing the diff → checksum → export flow.
- Fixed placeholder sample links and broken screenshot reference in `README.md`.
- Added a positioning comparison, supported-input/checksum reference, and browser support matrix.
- Removed duplicate license section and outdated known-bug notes that were already fixed in code.
- Added GitHub issue templates (bug, hardware validation, feature request), a pull request template, and this changelog.
- Clarified local-first guarantees and contribution notes in `CONTRIBUTING.md`.

## Previous highlights

- Live packet decode hero, byte diff, counter detection, and background checksum/CRC search in a Web Worker.
- Four built-in synthetic reference samples: LED Strip (XOR-8), E-Scooter (counter + Sum mod 256), Modbus RTU (CRC-16/MODBUS), BLE Thermometer (CRC-8/SMBUS).
- Remote builder with per-control checksum rules, inline hex validation, and standalone offline `.html` export.
- Optional Web Serial / Web Bluetooth live capture (capped at 500 frames).
- Local versioned session save/load and shareable sample URLs.
- CI checks (typecheck, lint, test, Pages build) and GitHub Pages deployment via GitHub Actions.
