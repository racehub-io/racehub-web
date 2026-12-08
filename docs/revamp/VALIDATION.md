# Revision validation

Date: 17 October 2026.
Status: local revision. No commit, push, CI run, merge, or public deployment was made for this revision.
The public Pages site still uses the earlier published source.

Branch: `revamp/session-workspace`.
Base: `d8a5eb44cb0d29611ddf1443383b570beeba89db`.

## Scope update - 17 October 2026

The user then selected live recording and race monitoring as the lead workflow.
The results below cover the earlier focused-workspace revision.
They do not establish acceptance of the new live cockpit, per-channel age display, metadata-only waiting state, or revised native sparse-preview handling.
The new source, test, and browser results are in [Live revision validation](LIVE-VALIDATION.md).
Actual live sessions remain required for all three simulators. Windows iRacing and rFactor 2 acceptance remains open.
Read the [updated P0 scope](ROADMAP.md#p0---live-recording-and-monitoring) before interpreting these results.

## Local checks

| Check | Result |
| --- | --- |
| Fresh install | `npm ci --ignore-scripts` passed with 75 packages. |
| Type check | Passed. `npm run check` now runs ESLint with `npm run lint`. |
| Check and both builds | `npm run verify` passed. The default suite passed 17 tests and skipped 7 optional actual-input tests. |
| Actual-input acceptance | `npm run verify:recordings` passed 24 tests with no failures or skips. |
| Missing-input guard | `verify:recordings` failed before tests when the required actual inputs were absent. |
| Documentation | Markdown and local-link checks passed for the revision documents and changed wiki pages. |
| Secret scan | Final scan is recorded in the private review evidence. |

Environment: Node.js 22.14.0 on macOS ARM64.
Browser: Chromium 155.
Both normal production assets and static Pages assets were checked.
A clean install is not a native game or SDK acceptance test.

## Browser checks with actual data

- Empty Sessions showed import controls without channel charts or a map.
- An actual JSON recording loaded 3,982 rows. Its selected driving lap showed Speed, Throttle, and Brake.
- Presets, channel add, collapse, focus, remove, reorder, and reset worked. Collapsed charts had no mounted SVG.
- A reference change, distance/time axis, shared range, and keyboard cursor worked. Range remained available with one selected lap.
- Moving a chart to the list boundary kept focus on that chart. Closing a channel returned focus to Add channel.
- Sessions and Capture had no mounted analysis charts. The recorder and library stayed mounted.
- A legacy F1 Parquet file loaded and exported 181 selected rows.
- A multipart actual-packet replay imported 100,103 rows in two parts. A three-segment selection loaded 5,005 rows. Sparse channels without usable axes stayed unavailable.
- Both original Parquet downloads matched the source SHA-256 hashes.
- A JSON export kept the 3,982 source rows and their driving measurements. Its normal export removes repeated row metadata. It is not an original-byte archive.
- Static Pages used its `/racehub-web/` subpath. File import, selection, reload, and export made no recorder API requests. Capture was absent.
- Reload restored saved chart choices, selected laps, reference, and axis after the recording was reopened. An active recording is not reopened automatically on page load.
- A full 12-chart preference list could clear unavailable channels and add a channel from the current recording.
- At 390 px and 720 px, the observed analysis and open channel picker had no page-level horizontal overflow. Long source identities stayed inside the page.
- The final production preview had no browser console warnings or errors.

The recording checks replayed unchanged licensed F1 24 packet bytes.
They were loopback replays, not live game sessions.
Native recording continued across view changes. It received 11 packets and wrote 103 rows in one checked replay.
Stopping and saving kept an unrelated analysis open.
Sampled-recording live preview entered Analyse and kept capture active. Returning to Capture kept Pause live view available.

## Open checks and limits

- In this earlier check, a native preview batch containing only metadata produced no supported driving channels. The new [live validation record](LIVE-VALIDATION.md) covers the corrected actual-F1 path. Other simulator live acceptance remains open.
- Sparse multipart import and export passed. This does not prove that every sparse channel has enough measured axis context for a useful plot.
- No observed driver or engineer study, screen-reader review, coarse-pointer device review, or browser zoom review ran.
- No new cursor latency, browser memory, sustained capture, or comparative speed measurement ran.
- Live Windows iRacing and rFactor 2 checks and complete-lap finish acceptance remain open.
- The upgrade notice and malformed preference fallback have source review. They do not have a separate browser acceptance result.
- Current source review found no blocking issue in the corrected navigation, chart lifecycle, saved-recording guard, range, and chart-slot handling.

Private recordings, browser downloads, screenshots, test logs, and source hashes stay outside the Git worktree.
The reviewed source manifest and reproducible actual-input command are in the local review folder.
Do not add those private inputs to a public repository or Pages artifact.
