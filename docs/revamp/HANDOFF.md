# RaceHub redesign handoff

Date: 2026-10-18. This revision implements the redesign in the Web app. The design as built is in [DESIGN.md](DESIGN.md).

## 1. Changed areas

The redesign changes the Web app only. It does not change the server, the Rust capture, the readers, file schemas, units, capture rates or export bytes.

| Folder | Change |
| --- | --- |
| `src/app/` | New shell: top bar, recording strip, routes and redirects, document titles, route focus, shortcuts, announcer, shared formatting. |
| `src/components/ui/` | New shared controls (buttons, fields, status glyphs, check steps, notices, menus, popovers, sheets, drawers, confirms, drop zone, progress) and focus hooks. |
| `src/styles/` | New token set and mixins. Old colour and gradient files removed. |
| `src/components/Home/` | New entry page: Record and Analyse cards, Continue and Library lines, project footer. |
| `src/components/Canvas/Recorder/`, `src/recorder/` | New Live view: capture bar, source setup, receiver checks with the headline rule, drivers table and phone cards, focused driver, freeze, result card, timing details. One recorder store drives every surface. |
| `src/components/Canvas/Explorer/`, `src/library/` | New Sessions view: list, filters, detail, import dialog, Parquet pre-check, same-ID prompt, add from recorder, export menu, comparison, rename and remove. |
| `src/components/Canvas/`, `src/analysis/`, `src/workspace/` | New Analyse view: header, toolbar, laps panel, chart workspace, channel finder, delta and map eligibility, linked cursor, values at cursor, range stats, banners, and the open-session slot with Return. |
| `src/components/Help/` | Help drawer, Help page and eight topics, with bundled licence texts in About. |
| `src/modules/context.tsx`, `src/telemetry/useParquetSelection.ts` | Typed state, series colours per selected lap, a preferred lap for the live preview, and an optional read argument. Existing actions, signatures and the `racehub:selection:<id>` key are kept. |
| `docs/` | README and wiki pages name the new labels. `docs/docs-labels.test.mjs` checks them. This file and DESIGN.md are new. |

Counts: 38 tracked files modified, 10 removed, 263 files added (including 41 new test files).

## 2. Checks run

All checks used the licensed fixtures `tests/recordings/2024.json` and `2025.json`, or the MIT packet captures from the f1-telemetry-client mocks. Private recordings were read locally only. No private value, name or image is in the repository.

| Check | Result |
| --- | --- |
| `npm run verify` (type check, tests, Pages build, local build) | Pass. `dist` ends in local mode. |
| `npm test` | 329 tests: 319 pass, 10 skipped, 0 fail. The skipped tests need the native binary or private recordings. |
| `npm test` with the native binary and the private recordings set | 329 tests: 329 pass. |
| Baseline before the redesign | 31 tests in 6 files. |
| Full loop in a browser (configure, check, record, monitor, change views, stop from Live and from the strip, Show in Sessions, Open in Analyse, export) | 35 of 36 pass. |
| Live preview, Return with laps and colours, unsaved comparison, reload texts | 13 of 13 pass. |
| Native F1 25 rejection, remove keeps recorder files, no DELETE request | 14 of 17 pass. |
| Receiver states (port held, idle, packets, recorder down while idle and while recording) | 12 of 13 pass. |
| Setup kept across views, reload while recording, one Start gives one request | 6 of 6 pass. |
| Pages: no Live, import a capture part, export equals the file, zero `/api/` requests, no event stream | 4 of 4 pass. |
| Export bytes compared with the previous app (original part, selected laps JSON and CSV, normalized JSON and CSV) | 5 of 5 byte-equal. |
| Data checks (import, export, readers, Analyse with private and fixture data, comparison, Pages) | 326 of 343 pass. |
| Accessibility checks (axe with WCAG 2.2 AA tags, keyboard, focus, names, phone, reduced motion, forced colours, zoom) | 730 of 745 pass, 1 skipped. Axe found 0 violations in every scanned state. |
| Final screenshots with fixture data (entry local and Pages, Live idle, recording, saved, Sessions list and detail, import, Analyse, Help About) at 1440, 768 and 390 px | 30 screenshots. No page-level horizontal overflow. Zero `/api/` requests on Pages. |

Failures that remain in the scripted checks:

- The Age column shows "8.3 s ago" for a car whose driving values are retained. Every value cell shows "old 8.3 s". The script also expects "old" in the Age column.
- Some scripts were written before later fixes. They expect the old behaviour: no pre-check for a single Parquet part with a gap, error notices without the "Error:" word, range stats as one text line, "Player" without a car slot, a Start click while the port is held, a list that starts at the first row and does not wrap.
- Some accessibility heuristics flag correct output: a neutral bar with no glyph, a busy label that is in the DOM but hidden, lap names that spell out "seconds" for "s", a session row whose hit area covers the whole row, and a 0 s animation that the browser still lists.
- The receiver checks collapse under "Checks" while recording. On desktop they open by themselves when a check turns to fail or warn. A script that reads a neutral check row while recording finds the list closed.
- The thin fixtures have no lap with a drawable line on the distance axis, so two decimation checks and one cursor table check cannot run on them.
- CSV and gzip imports take the session name from the file name, and ".csv.gz" keeps ".csv" in the name. The reader sets this name. The reader is not part of this change. See BP-26.

## 3. Remaining limits

- No continuous live-game acceptance for F1, iRacing or rFactor 2. All recording checks used loopback replays of recorded packets.
- No Windows run of the iRacing bridge or the rFactor 2 plug-in.
- No screen-reader run. Accessibility evidence comes from axe, keyboard scripts and contrast tests.
- Thin fixtures: the 2024 replay has no drawable Speed line and no complete lap, and one coordinate per driver. Delta, map and decimation need the private recordings or new real sessions.
- Native capture accepts F1 24 packets only. F1 25 packets are rejected. Sampled JSON reads F1 2018 to F1 25.
- Decoded monitoring needs a recording. Idle packets are counted, not decoded.
- The Live setup choice resets on a full page reload.
- When the game pauses, the drivers table shows one "old `<age>`" tag per cell.
- The dependency licence file is not generated. About says "Dependency licences: not yet generated."
- No claim of certified accuracy, proven performance or professional validation is made.

## 4. Proposed features (not implemented)

- Keep the Live setup choice across reloads (per-tab storage).
- Show a short "old" tag in desktop table cells and keep the exact age in the Age column, the focused panel and the spoken text. This needs a design decision first.
- Per-family stale thresholds for native rows.
- Workspace v3 with ordered delta and map panels, a v2 read path and kept old keys.
- "Delete from recorder disk" on the existing DELETE route, with its own confirm.
- A light theme.

## 5. Backend, reader and build proposals

Each item is PROPOSED, NOT IMPLEMENTED. Each needs its own review and tests. The interface shows the gap as text until it lands.

- BP-1 - PROPOSED, NOT IMPLEMENTED: add a recorder phase (idle, starting, recording, stopping) to status and send status on each change.
- BP-2 - PROPOSED, NOT IMPLEMENTED: check packet headers while idle without writes, and report valid packets, last valid time, format and the last reject reason.
- BP-3 - PROPOSED, NOT IMPLEMENTED: an optional monitor mode that decodes and writes nothing.
- BP-4 - PROPOSED, NOT IMPLEMENTED: structured errors with code, severity, message, time and source, plus a separate notice.
- BP-5 - PROPOSED, NOT IMPLEMENTED: a last completed recording record with reason and error; optional event IDs to recover a missed save.
- BP-6 - PROPOSED, NOT IMPLEMENTED: start time, source session ID, track and session type for the active recording.
- BP-7 - PROPOSED, NOT IMPLEMENTED: list native captures with zero rows and their raw files, and return them from stop.
- BP-8 - PROPOSED, NOT IMPLEMENTED: pass the manifest counters and raw files in the session descriptor and event.
- BP-9 - PROPOSED, NOT IMPLEMENTED: a per-participant restricted-telemetry flag in rows.
- BP-10 - PROPOSED, NOT IMPLEMENTED: in the sampled F1 adapter, do not treat a car as visible before its participants packet.
- BP-11 - PROPOSED, NOT IMPLEMENTED: count JSON preview drops and Node row slices; add arrival time to native preview rows.
- BP-12 - PROPOSED, NOT IMPLEMENTED: read participant names while indexing Parquet, keep the ID as identity.
- BP-13 - PROPOSED, NOT IMPLEMENTED: export an index-without-save function, so a Parquet import can ask before it replaces an entry.
- BP-14 - PROPOSED, NOT IMPLEMENTED: part number and total in each Rust part header.
- BP-15 - PROPOSED, NOT IMPLEMENTED: bind a receiver port while idle, or change the server port error text that names a control the interface does not have.
- BP-16 - PROPOSED, NOT IMPLEMENTED: native engine path, version and preview format in status.
- BP-17 - PROPOSED, NOT IMPLEMENTED: Parquet index support for pit status and sector fields.
- BP-18 - PROPOSED, NOT IMPLEMENTED: an owner decision on the lap validity alias in the reader.
- BP-19 - PROPOSED, NOT IMPLEMENTED: one documented zero-versus-absent rule per bridge field.
- BP-20 - PROPOSED, NOT IMPLEMENTED: capabilities per engine and simulator, UDP host and data folder in status.
- BP-21 - PROPOSED, NOT IMPLEMENTED: generate a dependency licence file at build time and link it from About.
- BP-22 - PROPOSED, NOT IMPLEMENTED: write the Pages build to its own folder, so it cannot replace the local `dist`.
- BP-23 - PROPOSED, NOT IMPLEMENTED: validate the recording name length in bytes in the server and return 400.
- BP-24 - PROPOSED, NOT IMPLEMENTED: set the source ref from the release tag or commit in local builds.
- BP-25 - PROPOSED, NOT IMPLEMENTED: send actual F1 25 packets in the 2024 format to native capture and record the header game year.
- BP-26 - PROPOSED, NOT IMPLEMENTED: strip the gzip extension and the format extension from the session name. When the file content has no session name, the reader takes the name from the file name. `src/telemetry/data.ts:419` strips one extension only: `file.name.replace(/\.(jsonl?|ndjson|csv|parquet|gz|rhc)$/gi, "")`. So "lap.csv.gz" becomes "lap.csv", and "lap.json.gz" becomes "lap.json". Proposed fix: `file.name.replace(/(?:\.(?:jsonl?|ndjson|csv|parquet|rhc))?(?:\.gz)?$/i, "")`. It gives "lap" for "lap.csv.gz", "lap.json.gz", "lap.csv" and "lap.gz", and keeps "a.txt" as it is. Add a reader test with these names in `src/telemetry/data.test.mjs`. Sessions that are already in a library keep their names.
