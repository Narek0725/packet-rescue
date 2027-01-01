# Historical audit and redesign plan (superseded)

> This document is an archived snapshot of an audit against an earlier commit (`c4bf664`). Most issues listed here have since been resolved in `main`. See [CHANGELOG.md](../CHANGELOG.md) and the current [README.md](../README.md) for the present state.

---

# Packet Rescue Workbench — Audit and Redesign Plan

Audit date: 31 December 2026  
Live root: https://narek0725.github.io/packet-rescue/  
Live deep link: https://narek0725.github.io/packet-rescue/?sample=led-strip#how  
Repository HEAD audited: `c4bf664` (`main`, “Guide the live workbench with a clearer decode path (#3)”)  
Method: Chromium 1440×900, 1280×720, and 390×844 against the live GitHub Pages build; source, tests, and a local `VITE_BASE=/packet-rescue/` production build.

Status tags used below:

- **[VERIFIED LIVE]** — observed in Chromium against the public site
- **[VERIFIED IN CODE]** — confirmed in the current source, tests, or build output
- **[UNTESTED / NEEDS REAL HARDWARE]** — requires Firefox, Safari, a physical serial/BLE device, or a real permission prompt

This audit does not change application code. Patches in section 4 are the implementation plan.

---

## 1. Executive Scorecard

| Category | Score | Justification |
| --- | ---: | --- |
| Visual Craft & Typography | 6/10 | The landing page is clean and the dark workbench has a readable byte grid, but the product still reads as a marketing page sitting on top of a dashboard. Candara, pill chrome, aurora decoration, and rounded-3xl cards are pleasant. They are not the density or monospace discipline of a precision instrument. |
| First-Impression Clarity & Onboarding | 5/10 | A visitor can tell this decodes gadget packets, and “Start the 60-second demo” is obvious. On a 1440×900 first paint the live workbench starts at y≈914, so the actual tool is below the fold. The 5-second test fails for a hardware engineer who wants the instrument, not the brochure. |
| Functional Reliability & Edge Cases | 6/10 | The four samples, checksum worker, hex rejection in the remote builder, CSV/HEX import after Analyze, and offline `remote.html` math all work. The remote builder still opens on hardcoded LED XOR frames while Modbus is on screen, an unknown `?sample=` value is silently rewritten, and `#how` does not scroll on first load. |
| Hardware-Tool Ergonomics | 6/10 | Sample → colored bytes → checksum → prefill → download can be done quickly once the user is inside the workbench. The path is longer than it needs to be: landing chrome, a required Prefill click, delayed import errors, and a remote that can export the wrong protocol. |
| Performance & Offline Export Quality | 8/10 | First load was ~0.9 s with six requests, no 404s, and the CRC worker loaded from the `/packet-rescue/` subpath. Sample checksums finished in under 1 ms after the scan started. The exported file ran from `file://` with zero network requests and produced the correct XOR frames. The remaining export defect is behavioral: a disconnected click still logs `TX`. |
| Accessibility & Responsiveness | 6/10 | Skip link, visible 2 px focus rings, Escape/arrow keys, and reduced-motion shutdown all work. The page itself does not overflow at the three tested widths. On 390×844 the scooter byte table is 499 px wide inside a 322 px pane, with no scroll hint. There is no `<main>` landmark, and the preview slider has no accessible name. |

### Top 3 strengths to KEEP untouched

1. **Local-first engine.** Diff, import, CRC worker, session JSON, and HTML export run in the browser. Live load showed no analytics, no third-party scripts, and no API calls. **[VERIFIED LIVE]** **[VERIFIED IN CODE]**
2. **Byte-role language.** Amber / cyan / violet roles, the byte coach, and the four sample checksum answers (XOR-8, Sum mod 256, CRC-16/MODBUS, CRC-8/SMBUS) are the product’s real teaching loop. **[VERIFIED LIVE]**
3. **Per-control checksum export, now actually implemented.** `buildRemoteHtml` embeds each control’s own `checksum`, and Vitest executes the generated `buildFrame` for mixed XOR/SUM and CRC-16/MODBUS. Keep that exporter contract. **[VERIFIED IN CODE]**

### Top 3 reasons it would not win a design or functional award today

1. **The instrument is not the first screen.** Award-level developer tools open on the work. Packet Rescue opens on a headline, then asks the user to scroll or click before the bytes appear. **[VERIFIED LIVE]**
2. **The remote builder can lie about the capture.** Loading `?sample=modbus-rtu` shows CRC-16/MODBUS in the checksum finder, while the remote builder still contains `AA 03 00 00 55 FC` with `xor8`, and Download stays enabled. **[VERIFIED LIVE]**
3. **The signature is still “friendly SaaS,” not “packet instrument.”** The workbench after the demo click is the best part of the product. The first viewport, the README screenshot, and the exported remote do not yet look like one crafted tool. **[VERIFIED LIVE]**

### Named bugs from the brief — current status

The brief asked for the export bug around `buildRemoteHtml.ts` lines 270–286, and for silent hex stripping in the Remote Builder.

- **Mixed checksums collapsing to the first checksum:** already fixed in this revision. Lines 268–286 are now the generated `computeChecksum(algoId, d)` runtime. Embedding keeps `checksum: c.checksum ?? null` per control (`buildRemoteHtml.ts` 293–304). `buildFrame` in the exported script reads `ctrl.checksum` (625–634). Tests cover mixed `xor8`/`sum8` and CRC-16. **[VERIFIED IN CODE]**
- **Remote Builder silently stripping invalid hex:** already fixed in this revision. Typing `AA 03 0G 00 55 FC` keeps the typo, shows `"0G" is not hex.`, and disables Download. Odd length `AA 03 0` shows the odd-length error and disables Download. **[VERIFIED LIVE]** **[VERIFIED IN CODE]**

Those two defects should stay covered by tests. They are not the current blockers. The remaining checksum problem is in the builder UI and in the default remote state, documented below.

---

## 2. Prioritized Issue List

| Priority | Status Tag | Location (URL / file:line) | Repro / Evidence | Impact | Exact Fix |
| --- | --- | --- | --- | --- | --- |
| P0 | [VERIFIED LIVE] [VERIFIED IN CODE] | Live `?sample=modbus-rtu` · `src/components/RemoteBuilder.tsx:80-114` | Open Modbus. Checksum finder shows `CRC-16/MODBUS (LE)`. Remote title stays `My Device Remote`. Templates stay `AA 03 00 00 55 FC` / `AA 03 80 00 55 7C`. Checkboxes stay `Auto checksum (xor8)`. Download stays enabled. Prefill then replaces them with `01 06 00 01 00 00 D8 0A` and `crc:CRC-16/MODBUS`. | A user can download a remote for the wrong protocol while the workbench shows the right one. | When the active capture identity changes, either auto-prefill or mark the remote stale and disable Download until Prefill. Show the stale banner. See patch 4.3. |
| P0 | [VERIFIED LIVE] [VERIFIED IN CODE] | Exported `remote.html` · `src/exporter/buildRemoteHtml.ts:343-346` and `408-411` | Open the downloaded LED remote from `file://` with the network blocked. Status stays `Disconnected`. Click Action A and Action B. Log shows `TX AA 03 00 00 55 FC` and `TX AA 03 80 00 55 7C`. Error box stays empty. | The offline remote reports a successful send when no byte left the browser. | In `sendBytes`, refuse to log TX until the port or write characteristic exists. Show `Connect the device before sending.` See patch 4.1. |
| P1 | [VERIFIED LIVE] [VERIFIED IN CODE] | `https://narek0725.github.io/packet-rescue/?sample=led-strip#how` · `src/App.tsx` has no hash-restore effect | First load keeps `scrollY = 0` after 1.6 s. `#how` top is 560 px. At 1280×720 the step cards are clipped (`howBottom` 914 > viewport 720). Clicking the in-page How it works link does scroll (`scrollY` 429). Hash remains in the URL after reload, still without scrolling. | The advertised deep link does not land on the how section. | After mount, if `location.hash` names an element, call `scrollIntoView`. See patch 4.3. |
| P1 | [VERIFIED LIVE] | 1440×900, 1280×720, 390×844 first paint of `/` and `?sample=led-strip` | Workbench top is 914 px on desktop and laptop, 1484 px on mobile. First viewport is header, hero, and how-it-works cards. | Fails the 5-second instrument test. The demo button helps only after a click. | Collapse the landing block and put the sample rail and first decode row in the first viewport. See section 3. |
| P1 | [VERIFIED LIVE] [VERIFIED IN CODE] | `src/App.tsx:81-85` and `322-324` | Open `?sample=not-a-real-sample`. URL becomes `?sample=led-strip`. LED card is active. No warning. | Shared links with a typo silently show the wrong capture. | Keep the bad query visible, show `Unknown sample “…” — showing LED lights.`, and do not rewrite the URL until the user picks a sample. |
| P1 | [VERIFIED LIVE] [VERIFIED IN CODE] | `src/components/RemoteBuilder.tsx:371-386` | Each control only has an Auto checksum checkbox bound to the single `activeChecksum`. There is no algorithm `<select>`. Live Modbus remote, before Prefill, shows two `xor8` labels and no CRC selector. | The exporter can store different checksums, but the UI cannot assign them. Mixed-protocol remotes cannot be built by hand. | Add a per-control checksum select: None, detected match, and the built-in algorithm list. Keep offsets editable. |
| P1 | [VERIFIED LIVE] [VERIFIED IN CODE] | `src/App.tsx:154-158`, `183-196`, `620-656` | Paste `AA 03 0G 00` and `AA 03 0`. No error appears while typing or after file load. After Analyze Frames: `Line 1: "0G" is not hex.` and `Line 2: "0" has odd hex length.` Valid CSV/HEX files fill the textareas and still wait for Analyze. | Import feels broken until a second click, and file load gives no immediate parse result. | Parse on change and on file load. Show line errors immediately. Analyze can stay as the commit action, or auto-run when both sides have at least one valid frame. |
| P1 | [VERIFIED LIVE] | 390×844 · `?sample=scooter-telemetry` · `src/App.tsx:776-780` | Page width stays 390. Diff pane client width 322. Table scroll width 499. No “scroll sideways” hint. Screenshot of the table region landed on sample cards because the table sits far below the stacked mobile chrome. | Users can miss counter and checksum columns on a phone. | Add a visible overflow hint and a sticky offset header. Keep `overflow-x: auto` on `#diff`. |
| P1 | [VERIFIED LIVE] [VERIFIED IN CODE] | `src/components/ChecksumPanel.tsx:19`, `88-105` | No Cancel control exists. Sample scans show `Scanning…` and then `1 match · 0.30 ms` to `0.90 ms`. Huge import of 250 identical frames analyzed in about 1.0 s and reported the 200-frame cap. | Cancel is unnecessary for current sample sizes. A long custom capture has no way to stop a scan. | Add Cancel that increments `requestId` and ignores the in-flight worker result. Keep the worker; do not move CRC onto the main thread. |
| P1 | [VERIFIED IN CODE] | `src/components/RemoteBuilder.tsx:80-114` | Default controls hardcode LED frames and `xor8` before any sample analysis. | First visit to Remote, and every sample switch without Prefill, shows a demo remote that is not the capture on screen. | Initialize controls from the current report, or start empty with the stale-state rule from the P0 remote fix. |
| P1 | [UNTESTED / NEEDS REAL HARDWARE] | Live capture and exported remote | Chromium on this machine exposes `navigator.serial` and does not expose `navigator.bluetooth`. Connect BLE is disabled at opacity 0.4 and the unsupported banner is shown. Clicking Connect Serial in headless Chromium stayed on `Connecting…` for 2 s with no error, because no port picker appeared. Permission denied, cable unplug, and BLE notify loss were not exercised on a device. | Hardware claims are only partly proven. | On a desktop Chrome machine with a USB serial adapter: cancel the picker and confirm `No device selected`; deny permission and confirm the SecurityError copy; unplug mid-stream and confirm `Serial device disconnected.` Repeat BLE on Android Chrome. |
| P1 | [UNTESTED / NEEDS REAL HARDWARE] | Firefox, Safari, mobile Safari | Firefox and Safari were not installed in the audit environment. Code paths for missing `navigator.serial` / `navigator.bluetooth` exist in `LiveCapturePanel.tsx:347-365` and in the exported remote. | Unsupported-browser copy is implemented, but Firefox/Safari rendering and the mobile layout on a real phone were not opened. | Open the live URL in current Firefox and Safari. Confirm sample replay, import, checksum, and export still work, and that live capture shows the guardrail. |
| P2 | [VERIFIED LIVE] [VERIFIED IN CODE] | `index.html`, `docs/screenshot.png`, `README.md:8` | Favicon, description, canonical, Open Graph, and Twitter tags are present. `favicon.svg` and `og.png` return HTTP 200. The README image is the marketing fold, not the byte grid. | A GitHub or Slack visitor never sees the instrument that makes the tool worth bookmarking. | Replace the README screenshot with the LED diff plus checksum match. Add a second image of the exported remote. |
| P2 | [VERIFIED LIVE] [VERIFIED IN CODE] | `src/App.tsx` document structure | One `h1`, skip link works, first Tab lands on `Skip to workbench` with a 2 px teal outline. `main` landmark count is 0. Two inputs lack names: the hidden session file input, and the remote preview range (`INPUT:w-full accent-emerald-400`). | Keyboard users can operate the page. Screen-reader structure is thinner than the visual structure. | Wrap the workbench in `<main id="workbench">`. Give the preview slider `aria-label={ctrl.label}`. |
| P2 | [VERIFIED IN CODE] | `src/index.css:27` | UI font is `Candara, "Segoe UI", system-ui`. Byte cells use `font-mono` in the table, but the page has no tabular lining figures and no dedicated mono stack for offsets. | Hex columns are readable. They do not yet feel like a logic-analyzer grid. | Adopt the token stack in section 3. Keep system fonts so the zero-CDN rule stays intact. |
| P2 | [VERIFIED IN CODE] | `src/App.tsx` (~1148 lines) | One component owns URL state, import, diff, inspector, session files, and keyboard shortcuts. | Future award-level polish will keep colliding inside this file. | Split URL/sample state, import panel, and diff table into modules after the P0/P1 fixes. Do not rewrite the stack. |
| P2 | [VERIFIED IN CODE] | Test suite: 9 files, 40 tests, all passing | Engine coverage is real: hex, import, diff, CRC vectors, findings, session, capture cap, exporter. There are no component tests for URL fallback, hash restore, remote stale state, import error timing, or disconnected export sends. | The current suite would not have caught the Modbus/LED remote mismatch or the `#how` scroll miss. | Add the Vitest cases in section 4. |
| P2 | [VERIFIED LIVE] | Production build | `index-DYdSuSU8.js` is 326.30 kB (97.88 kB gzip). CSS is 45.71 kB (9.29 kB gzip). Worker is 3.50 kB (1.34 kB gzip). 40 modules. | Acceptable for a local React tool. Not a performance emergency. | Leave the stack. Avoid new runtime dependencies. Re-measure after the layout pass. |
| P2 | [VERIFIED LIVE] | Root URL | Opening `/` immediately becomes `/?sample=led-strip` via `history.replaceState`. Reload keeps the sample. | Share links work. The bare root never stays bare, which is fine if the LED sample is the intended default. | Keep the default sample. Stop rewriting unknown sample ids. |
| P2 | [VERIFIED LIVE] | `public/404.html` | Unknown paths return the custom 404 page with HTTP 404. | Subpath hosting is intact. | Keep `404.html` and `VITE_BASE=/packet-rescue/`. |

### Flows that passed

- Root and deep-link sample selection for `led-strip` loads with no console errors, no page errors, and no HTTP ≥ 400. Assets resolve under `/packet-rescue/assets/`. The CRC worker script returns 200. **[VERIFIED LIVE]**
- `?sample=modbus-rtu` survives reload. **[VERIFIED LIVE]**
- All four samples render aligned rows and the expected checksum name. **[VERIFIED LIVE]**
- Custom frames with no trailing checksum show `0 matches` and the no-match explanation. **[VERIFIED LIVE]**
- Empty file upload clears the Action A textarea. Empty Analyze shows `No aligned frames yet`. **[VERIFIED LIVE]**
- 250-line import stops at 200 frames and shows `Stopped after 200 frames (limit reached).` **[VERIFIED LIVE]**
- Valid `.csv` and `.hex` files parse after Analyze and recover the LED XOR match. **[VERIFIED LIVE]**
- Remote add toggle, then Remove, returns the control count from 2 to 3 to 2. **[VERIFIED LIVE]**
- Download from GitHub Pages produces `led-strip-xor-remote.html`. Opening it as `file://` with external requests blocked makes no network requests. Action frames match the XOR preview. **[VERIFIED LIVE]**
- Escape clears the selected byte. Arrow-key byte movement was confirmed in the earlier live pass and the handler is still in `App.tsx:332-358`. **[VERIFIED LIVE]** **[VERIFIED IN CODE]**
- `prefers-reduced-motion: reduce` sets animation to none. **[VERIFIED LIVE]**
- No horizontal page overflow at 1440, 1280, or 390. **[VERIFIED LIVE]**
- `npm test`: 40/40. `VITE_BASE=/packet-rescue/ npm run build` succeeds. **[VERIFIED IN CODE]**
- MIT `LICENSE` is present and matches the README. **[VERIFIED IN CODE]**

### Contrast note

A canvas contrast probe that ignored stacked backgrounds reported false failures near 1.4:1 for workbench text. Screenshots show `#cbd5e1` copy on the dark stage as readable. This audit does not claim a WCAG text failure from that probe. The confirmed visual risks are 11 px ticker labels, 9 px `CHK`/`IN` marks, and the mobile table overflow. A later pass should measure contrast with the element’s actual painted background. **[VERIFIED LIVE]** for the false-probe behavior; full WCAG AA sign-off remains incomplete.

---

## 3. Concrete Redesign Blueprint

The product should open as an instrument. The explanation can sit beside the first capture, not above it.

### Above-the-fold wireframe — desktop 1440×900

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Packet Rescue          LED lights ▾   Import   Live     Save  Share  GitHub│
│ Local-only packet diff · checksum · offline remote                         │
├───────────────┬──────────────────────────────────────────┬───────────────┤
│ CAPTURES      │ ACTION A  Light Off (0%)                 │ BYTE [2]      │
│ ● LED lights  │ AA  03  [00]  00  55  FC                 │ A 00  B 80    │
│   Scooter     │ ACTION B  Bright (50%)                   │ Changed       │
│   Modbus      │ AA  03  [80]  00  55  7C                 │ Likely value  │
│   Thermometer │                                          │               │
│   Paste hex   │ [2] changed   [5] checksum               │ XOR-8         │
│   Live device │ 1 match · 0.9 ms                         │ [0..4] → [5]  │
│               │                                          │               │
│               │ Play decode    Inspect [2]    Prefill    │ Download      │
└───────────────┴──────────────────────────────────────────┴───────────────┘
  How it works, FAQ, and the full matrix live below this instrument fold.
```

### Above-the-fold wireframe — mobile 390×844

```
┌─────────────────────────────┐
│ Packet Rescue        Menu   │
│ LED lights · local only     │
├─────────────────────────────┤
│ [LED] [Scooter] [Modbus] →  │
├─────────────────────────────┤
│ A  AA 03 [00] 00 55 FC      │
│ B  AA 03 [80] 00 55 7C      │
│ Byte [2] changed · 00 → 80  │
│ XOR-8 · 1 match             │
├─────────────────────────────┤
│ Full matrix  swipe for [5] →│
│ Prefill remote              │
│ Download remote.html        │
└─────────────────────────────┘
```

### Copy rewrites

| Slot | Current | Replacement |
| --- | --- | --- |
| Hero headline | Your gadget's secret messages, decoded in the browser. | Compare two captures. See the byte that changed. |
| Hero subheadline | Still staring at hex dumps in a serial monitor? Packet Rescue compares two actions, shows which bytes changed, finds the checksum, and exports a remote you can actually use. | Packet Rescue lines up Action A and Action B, marks payload, counter, and checksum bytes, and exports an offline remote. Nothing leaves this browser. |
| Primary CTA | Start the 60-second demo | Open the LED capture |
| Secondary CTA | See how it works | How the byte colors work |
| Workbench intro | Follow the five steps. Each step says what to do in plain language, and the hex stays on screen for the technical view. | LED lights is loaded. Click the amber byte, then confirm the checksum. |
| Unknown sample | *(silent rewrite to LED)* | Unknown sample “not-a-real-sample”. Showing LED lights. |
| Import idle error | *(none until Analyze)* | Line 1: "0G" is not hex. |
| Empty import | No aligned frames yet | Paste one frame per line for Action A and Action B, then analyze. |
| Remote stale | *(none)* | This remote still contains the LED example. Prefill from the Modbus capture before download. |
| Remote invalid hex | "0G" is not hex. | Keep this. It is already the right error. |
| Export blocked | Download remote.html *(disabled, easy to miss)* | Download blocked: fix the hex template in Send Action. |
| Checksum scanning | Scanning… | Scanning checksums… |
| Checksum none | No standard trailing checksum matched every frame. … | No built-in checksum matched every aligned frame. Check for a custom CRC, a non-trailing byte, or a damaged frame. |
| Disconnected remote | *(TX is logged, no error)* | Connect the device before sending. |
| Mobile matrix | *(none)* | Swipe sideways to see every byte. |
| Download success | *(browser download only)* | Saved led-strip-xor-remote.html. Open it locally to preview frames before connecting hardware. |

### Design tokens

Use these as Tailwind v4 `@theme` values and CSS variables. Stay on system fonts. Do not add a font CDN.

```css
@theme {
  --font-sans: "Segoe UI", "Helvetica Neue", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "Cascadia Mono", "SFMono-Regular", Menlo, Consolas, ui-monospace, monospace;

  --color-canvas: #f3f6f6;
  --color-ink: #102022;
  --color-muted: #3f5858;
  --color-line: #d5e0e0;
  --color-stage: #071314;
  --color-panel: #0c1c1d;
  --color-panel-line: #1c3334;

  --color-accent: #0f766e;
  --color-accent-strong: #115e59;
  --color-focus: #0f766e;

  --color-byte-static: #94a3b8;
  --color-byte-changed: #fbbf24;
  --color-byte-counter: #22d3ee;
  --color-byte-checksum: #c4b5fd;
  --color-byte-invalid: #fb7185;
  --color-byte-selected: #f8fafc;

  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 14px;
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 24px;
  --space-6: 32px;
  --border-hairline: 1px;
}

:root {
  --bg: var(--color-canvas);
  --ink: var(--color-ink);
  --muted: var(--color-muted);
  --stage: var(--color-stage);
  --teal: var(--color-accent);
}

.byte-cell,
.hex-readout,
.offset-label {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
}
```

Spacing rhythm: 4 / 8 / 12 / 16 / 24 / 32. Panels use 1 px borders and `--radius-md`. Reserve large radii for the outer stage only. Elevation is a single stage shadow, not a stack of glowing cards.

Semantic diff colors stay tied to role, and the legend must use the same words as the coach: same, changed, counter, checksum, invalid.

### Interaction and motion spec

| Interaction | Spec |
| --- | --- |
| First paint | No entrance animation on the instrument fold. The bytes are visible immediately. |
| Sample switch | Crossfade the two decode rows over 160 ms. Recolor changed bytes over 120 ms. |
| Byte select | 120 ms outline and background change. No scale bounce. |
| Checksum scan | Show `Scanning checksums…` immediately. Keep the previous match visually muted until the new result arrives. |
| TX preview | 160 ms background flash on the hex readout. |
| Toast | 180 ms rise, 1800 ms lifetime, already close to current behavior. |
| Download | Button label becomes `Saved remote.html` for 1600 ms. |
| Hash / in-page jump | `scroll-behavior: smooth` only when motion is allowed. |
| `prefers-reduced-motion: reduce` | Keep the current global rule: animation and transition durations become 0, smooth scroll becomes auto. Also disable the packet ticker and aurora drift. |

Do not add looping glow on every changed byte. One selected byte may hold a static highlight. Motion should explain a state change.

### Differentiation

The bookmarkable signature is a two-row capture with one glowing offset and a checksum verdict on the same screen. CRC RevEng asks for polynomials. nRF Connect asks for a live radio. Packet Rescue should answer, in one glance: this byte changed, this byte counts, this byte is the checksum, and this button rebuilds the frame. The landing page currently spends that glance on a slogan.

---

## 4. Implementation-Ready Code Fixes

These patches address the current P0/P1 defects. They leave the Vite + React + TypeScript + Tailwind v4 stack unchanged.

### 4.1 Disconnected export must not look like a successful send

File: `src/exporter/buildRemoteHtml.ts`

Replace both `sendBytes` implementations.

Serial branch, currently lines 343–354:

```ts
async function sendBytes(bytes) {
  if (!port || !port.writable) {
    setError('Connect the device before sending.');
    return;
  }
  setError('');
  appendLog('TX', bytes);
  var writer = port.writable.getWriter();
  try {
    await writer.write(bytes);
  } catch (err) {
    setError(err && err.message ? err.message : String(err));
  } finally {
    writer.releaseLock();
  }
}
```

BLE branch, currently lines 408–419:

```ts
async function sendBytes(bytes) {
  if (!writeChar) {
    setError('Connect the device before sending.');
    return;
  }
  setError('');
  appendLog('TX', bytes);
  try {
    if (writeChar.properties.writeWithoutResponse && !writeChar.properties.write) {
      await writeChar.writeValueWithoutResponse(bytes);
    } else {
      await writeChar.writeValueWithResponse(bytes);
    }
  } catch (err) {
    setError(err && err.message ? err.message : String(err));
  }
}
```

Keep the existing escaping helpers. `escapeHtml` and `safeJsonForScript` already cover titles, labels, and the embedded profile. Add one numeric guard when interpolating slider attributes so a non-finite `min` / `max` / `step` cannot break out of the attribute:

```ts
function safeNumber(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
```

Use `safeNumber(ctrl.min, 0)`, `safeNumber(ctrl.max, 255)`, and `safeNumber(ctrl.step, 1)` in the slider HTML.

Also reject export when a control id is empty or duplicated, because the generated script binds with `querySelector('button[data-id="…"]')`.

### 4.2 Remote Builder: keep the current hex validation, add per-control checksum choice, block a stale export

File: `src/components/RemoteBuilder.tsx`

The live hex field already preserves typos and blocks export. Keep `parseHexTemplate`, the rose border, the inline error, and `disabled={!canExport}`. Do not strip characters in `onChange`.

Add these pieces:

```tsx
import { CRC_PRESETS, type ChecksumAlgoId } from '../engine/checksums';

const CHECKSUM_CHOICES: { id: ChecksumAlgoId; label: string }[] = [
  { id: 'xor8', label: 'XOR-8' },
  { id: 'sum8', label: 'Sum mod 256' },
  { id: 'twos8', label: "Two's complement 8" },
  { id: 'ones8', label: "One's complement 8" },
  { id: 'sum16', label: 'Sum mod 65536' },
  { id: 'twos16', label: "Two's complement 16" },
  { id: 'ones16', label: "One's complement 16" },
  ...CRC_PRESETS.map((preset) => ({
    id: `crc:${preset.name}` as ChecksumAlgoId,
    label: preset.name,
  })),
];
```

Extend props:

```tsx
interface RemoteBuilderProps {
  report: DiffReport | null;
  activeChecksum: ChecksumMatch | null;
  sourceTitle: string;
  liveConfig?: LiveCaptureState;
  captureKey: string;
}
```

Track whether the visible remote belongs to the capture on screen:

```tsx
const [boundCaptureKey, setBoundCaptureKey] = useState<string | null>(null);
const remoteIsStale = boundCaptureKey !== captureKey;
const canExport = exportErrors.length === 0 && !remoteIsStale;
```

Call `setBoundCaptureKey(captureKey)` at the end of a successful `handlePrefill`. In `App.tsx`, pass `captureKey={`${sourceMode}:${sampleId}:${report?.frameLength ?? 0}:${report?.packetsA.length ?? 0}:${report?.packetsB.length ?? 0}`}`.

Show this banner above the control list when `remoteIsStale`:

```tsx
{remoteIsStale && (
  <p className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/40 rounded-lg px-3 py-2">
    This remote does not match the capture on screen. Prefill from the current sample or capture before download.
  </p>
)}
```

Replace the Auto checksum checkbox with a select. When the user picks an algorithm, reuse the current match offsets if the algorithm matches `activeChecksum`; otherwise fit a trailing checksum to the template length:

```tsx
<label className="flex flex-col gap-1 text-xs text-slate-400">
  Checksum
  <select
    value={ctrl.checksum?.algoId ?? ''}
    onChange={(e) => {
      const algoId = e.target.value as ChecksumAlgoId | '';
      if (!algoId) {
        updateControl(ctrl.id, { checksum: null });
        return;
      }
      const parsed = parseHexTemplate(ctrl.hexTemplate);
      const base =
        activeChecksum && activeChecksum.algoId === algoId
          ? toChecksumConfig(activeChecksum, ctrl.hexTemplate)
          : fitChecksumToFrame(
              {
                algoId,
                endian: algoId.startsWith('crc:') || algoId.endsWith('16') ? 'LE' : 'NA',
                sliceStart: 0,
                sliceEnd: parsed.ok ? Math.max(1, parsed.bytes.length - 1) : 1,
                outOffset: parsed.ok ? Math.max(0, parsed.bytes.length - 1) : 0,
              },
              parsed.ok ? parsed.bytes.length : 1,
            );
      updateControl(ctrl.id, { checksum: base });
    }}
    className="rounded-md bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-slate-100"
  >
    <option value="">None</option>
    {CHECKSUM_CHOICES.map((choice) => (
      <option key={choice.id} value={choice.id}>
        {choice.label}
      </option>
    ))}
  </select>
</label>
```

Give the preview slider an accessible name:

```tsx
<input
  type="range"
  aria-label={ctrl.label}
  ...
/>
```

### 4.3 Highest-impact layout and workflow fixes

#### A. Restore the hash on first load

File: `src/App.tsx`

```tsx
useEffect(() => {
  const id = window.location.hash.replace(/^#/, '');
  if (!id) return;
  const frame = window.requestAnimationFrame(() => {
    document.getElementById(id)?.scrollIntoView({ block: 'start' });
  });
  return () => window.cancelAnimationFrame(frame);
}, []);
```

`#how` exists only after React mounts, which is why the browser’s native hash scroll misses it. **[VERIFIED LIVE]**

#### B. Stop silently rewriting unknown samples

File: `src/App.tsx`

```tsx
function readSampleRequest(): { id: string; unknown: string | null } {
  if (typeof window === 'undefined') return { id: SAMPLES[0].id, unknown: null };
  const requested = new URLSearchParams(window.location.search).get('sample');
  if (!requested) return { id: SAMPLES[0].id, unknown: null };
  if (SAMPLES.some((sample) => sample.id === requested)) return { id: requested, unknown: null };
  return { id: SAMPLES[0].id, unknown: requested };
}
```

Store `unknownSample` in state. Render:

```tsx
{unknownSample && (
  <p className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/40 rounded-lg px-3 py-2">
    Unknown sample “{unknownSample}”. Showing LED lights.
  </p>
)}
```

Change the URL-writing effect so it does not replace an unknown `sample` value until the user picks a card.

#### C. Put the instrument in the first viewport

Files: `src/components/Hero.tsx`, `src/components/HowItWorks.tsx`, `src/App.tsx`, `src/index.css`

- Reduce hero padding from `pt-12 sm:pt-16` to `pt-6`.
- Move `HowItWorks` below `#workbench`.
- Change the primary CTA label to `Open the LED capture` and keep `startDemo`, which already scrolls to the decode stage. **[VERIFIED LIVE]**
- On desktop, use the three-column instrument layout from section 3: captures, two decode rows, selected-byte coach.
- On mobile, keep the sample chips in one horizontal scroller and show the two decode rows before the full matrix.
- Add this hint above `#diff` when the table overflows:

```tsx
<p className="md:hidden text-xs text-slate-400">Swipe sideways to see every byte.</p>
```

#### D. Validate import text immediately

File: `src/App.tsx`

```tsx
useEffect(() => {
  if (sourceMode !== 'custom') return;
  setImportErrorsA(parseHexLines(rawA).errors);
  setImportErrorsB(parseHexLines(rawB).errors);
}, [rawA, rawB, sourceMode]);
```

Keep Analyze Frames as the action that commits packets. The errors should already be visible before that click.

### 4.4 New Vitest cases

Add these to `src/exporter/buildRemoteHtml.test.ts`:

```ts
it('disconnected serial remote refuses to log TX', () => {
  const html = buildRemoteHtml(mixedProfile());
  expect(html).toContain("Connect the device before sending.");
  expect(html).toMatch(/if \(!port \|\| !port\.writable\)/);
  const sendIndex = html.indexOf('async function sendBytes');
  const logIndex = html.indexOf("appendLog('TX', bytes)", sendIndex);
  const guardIndex = html.indexOf('Connect the device before sending.', sendIndex);
  expect(guardIndex).toBeGreaterThan(sendIndex);
  expect(guardIndex).toBeLessThan(logIndex);
});

it('escapes a hostile control label and keeps each checksum', () => {
  const profile = mixedProfile();
  profile.controls[0].label = `<img src=x onerror=alert(1)>`;
  const html = buildRemoteHtml(profile);
  expect(html).not.toContain('<img src=x onerror=alert(1)>');
  expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  const embedded = extractEmbeddedProfile(html);
  expect(embedded.controls[0].checksum?.algoId).toBe('xor8');
  expect(embedded.controls[1].checksum?.algoId).toBe('sum8');
});

it('rejects non-finite slider bounds instead of writing raw attributes', () => {
  const html = buildRemoteHtml({
    title: 'Slider',
    transport: 'serial',
    baudRate: 115200,
    serviceUuid: '',
    writeCharUuid: '',
    notifyCharUuid: '',
    controls: [
      {
        id: 'bright',
        type: 'slider',
        label: 'Brightness',
        hexTemplate: 'AA 03 00 00 55 FC',
        payloadOffset: 2,
        min: Number.NaN,
        max: 255,
        step: 1,
      },
    ],
  });
  expect(html).toContain('min="0"');
  expect(html).not.toContain('min="NaN"');
});
```

Add `src/engine/sampleUrl.test.ts` after extracting the URL helpers from `App.tsx`:

```ts
import { describe, expect, it } from 'vitest';
import { resolveSampleRequest } from './sampleUrl';

describe('resolveSampleRequest', () => {
  it('keeps a known sample id', () => {
    expect(resolveSampleRequest('modbus-rtu')).toEqual({ id: 'modbus-rtu', unknown: null });
  });

  it('reports an unknown sample instead of pretending the link was valid', () => {
    expect(resolveSampleRequest('not-a-real-sample')).toEqual({
      id: 'led-strip',
      unknown: 'not-a-real-sample',
    });
  });
});
```

Add `src/components/remoteBuilderState.test.ts` for the stale-export rule. Keep the helper pure so Vitest does not need a DOM:

```ts
import { describe, expect, it } from 'vitest';
import { canDownloadRemote } from './remoteBuilderState';

describe('canDownloadRemote', () => {
  it('blocks download when the remote is bound to a different capture', () => {
    expect(
      canDownloadRemote({
        exportErrors: [],
        boundCaptureKey: 'sample:led-strip:6:2:2',
        captureKey: 'sample:modbus-rtu:8:2:3',
      }),
    ).toBe(false);
  });

  it('allows download after the remote is prefilled from the current capture', () => {
    expect(
      canDownloadRemote({
        exportErrors: [],
        boundCaptureKey: 'sample:modbus-rtu:8:2:3',
        captureKey: 'sample:modbus-rtu:8:2:3',
      }),
    ).toBe(true);
  });

  it('still blocks invalid hex after prefill', () => {
    expect(
      canDownloadRemote({
        exportErrors: ['Send Action: "0G" is not hex.'],
        boundCaptureKey: 'sample:led-strip:6:2:2',
        captureKey: 'sample:led-strip:6:2:2',
      }),
    ).toBe(false);
  });
});
```

Add `src/engine/importText.test.ts` coverage already exists for per-line errors. Add one UI-facing assertion in a small helper test that `parseHexLines` returns those errors before any analyze step, so the live-validation effect has a locked contract:

```ts
it('returns line errors without dropping the need to show them before analyze', () => {
  const parsed = parseHexLines('AA 03 0G 00\nAA 03 0');
  expect(parsed.frames).toHaveLength(0);
  expect(parsed.errors).toEqual([
    'Line 1: "0G" is not hex.',
    'Line 2: "0" has odd hex length.',
  ]);
});
```

Keep the existing mixed-checksum and invalid-hex tests. They are the regression net for the two bugs named in the brief.

---

## 5. Step-by-Step Build Order and Quick Verification Checklist

Each session is one focused sitting. Run the commands at the end of the session. Do not start the next session on a red test or a broken Pages build.

### Session 1 — Stop the remote from lying

1. Add the disconnected `sendBytes` guard and the slider number guard in `buildRemoteHtml.ts`.
2. Add the stale-capture banner and disable Download until Prefill.
3. Add the Vitest cases for disconnected TX, hostile labels, and stale download.

```bash
npm test
npm run typecheck
npm run lint
VITE_BASE=/packet-rescue/ npm run build
```

Manual check:

- Open `?sample=modbus-rtu`. Download stays disabled until Prefill.
- Prefill, download, open the file offline, click Action A while disconnected. The log stays empty and the error says to connect first.

### Session 2 — Make bad input and bad links visible

1. Show import errors while typing and immediately after file load.
2. Show the unknown-sample banner and stop rewriting that query value.
3. Restore `#how` after mount.
4. Add the URL helper tests.

```bash
npm test
npm run build
npm run preview
```

Manual check:

- `?sample=not-a-real-sample` keeps that query and shows the warning.
- `?sample=led-strip#how` lands on the how section at 1280×720.
- Pasting `0G` shows the line error before Analyze.

### Session 3 — Per-control checksums and import-to-remote continuity

1. Replace the Auto checksum checkbox with the algorithm select.
2. Let two controls keep different algorithms, including one CRC and one XOR.
3. Confirm Prefill still fits Modbus CRC-16 offsets to the 8-byte frame.

```bash
npm test
npm run typecheck
```

Manual check:

- Prefill Modbus, set one control to `sum8` and leave the other on CRC-16, download, and confirm the exported profile JSON contains both `algoId` values.
- Type `AA 03 0` and confirm Download stays blocked.

### Session 4 — First viewport becomes the instrument

1. Move How it works below the workbench.
2. Shorten the hero and rename the primary CTA.
3. Add the mobile swipe hint on the byte table.
4. Replace `docs/screenshot.png` with the LED diff and checksum match.

```bash
npm run lint
VITE_BASE=/packet-rescue/ npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

Manual check at 1440×900, 1280×720, and 390×844:

- The LED decode rows are visible without scrolling on desktop.
- The page does not overflow horizontally.
- The scooter table can be swiped, and the hint is visible.

### Session 5 — Accessibility, motion, and hardware pass

1. Add the `<main>` landmark and slider labels.
2. Confirm reduced motion still kills ticker, aurora, and byte animations.
3. On real Chrome hardware, test serial picker cancel, permission denial, and unplug. Test BLE on a device that exposes `navigator.bluetooth`.
4. Open the same flows in Firefox and Safari.

```bash
npm test
npm run typecheck
npm run lint
VITE_BASE=/packet-rescue/ npm run build
```

Manual check:

- Tab order reaches sample cards, byte cells, checksum actions, and Download.
- Escape clears the selected byte.
- Exported remote still works from `file://` for preview, and from localhost or HTTPS for the actual serial/BLE connect.

### Release gate

Ship only when all of these are true:

- `npm test` passes, including the new cases.
- `npm run lint` and `npm run typecheck` pass.
- `VITE_BASE=/packet-rescue/ npm run build` emits asset URLs under `/packet-rescue/`.
- Live or preview load has no console errors and no 404s.
- Modbus cannot download the LED XOR remote.
- Disconnected remote clicks do not log TX.
- `#how` scrolls on first load.
- The four samples still report XOR-8, Sum mod 256, CRC-16/MODBUS, and CRC-8/SMBUS.

---

## Appendix — Evidence log

| Check | Result |
| --- | --- |
| Live root console / network | No console errors, no failed requests, 6 requests, worker 200. Load ~888 ms. **[VERIFIED LIVE]** |
| GitHub Pages base path | CSS, JS, favicon, and `crc.worker-wdszAZCy.js` served under `/packet-rescue/`. **[VERIFIED LIVE]** |
| Deep link hash | Sample query works. `#how` does not scroll on first load. **[VERIFIED LIVE]** |
| Unknown sample | Rewritten to `?sample=led-strip` with no warning. **[VERIFIED LIVE]** |
| Samples | All four checksum answers match the README claims. **[VERIFIED LIVE]** |
| Import | Valid CSV/HEX works after Analyze. Malformed lines error only after Analyze. Empty file clears the field. 250 frames hit the 200-frame cap. **[VERIFIED LIVE]** |
| Checksum worker | Match, no-match, and `Scanning…` states observed. No cancel button. **[VERIFIED LIVE]** |
| Remote hex | Typo and odd length stay visible and block download. **[VERIFIED LIVE]** |
| Remote defaults | Modbus page still shows LED XOR templates until Prefill. **[VERIFIED LIVE]** |
| Offline export | Download works. `file://` runs with no network. Disconnected clicks log TX. **[VERIFIED LIVE]** |
| Bluetooth in this Chromium | API absent. Guardrail shown. Connect BLE disabled. **[VERIFIED LIVE]** |
| Serial device flows | **[UNTESTED / NEEDS REAL HARDWARE]** |
| Firefox / Safari | **[UNTESTED / NEEDS REAL HARDWARE]** |
| Tests | 40 passed. **[VERIFIED IN CODE]** |
| Pages build | Succeeded with `VITE_BASE=/packet-rescue/`. **[VERIFIED IN CODE]** |
