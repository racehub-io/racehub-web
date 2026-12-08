# Live revision validation

Date: 17 October 2026.
Status: local implementation with actual-packet replay checks.
This record claims no CI result, merge, or public deployment.

This record follows the [earlier focused-workspace checks](VALIDATION.md).
Those results remain separate from the live interface changes.

## Paired source revisions

| Module | Local branch | Base commit |
| --- | --- | --- |
| Web live workspace | `revamp/session-workspace` | `d8a5eb44cb0d29611ddf1443383b570beeba89db` |
| Native preview | `revamp/live-preview` | `241afe7b32adbdadbe7f278361ad2dafb32b76d4` |

The live workspace uses the matching new Rust executable for its native preview checks.
The original Rust worktree and its original binary remain unchanged.
The public site still uses the earlier published source.

## Automated checks

| Check | Observed result |
| --- | --- |
| Native aggregator tests | Seven passed. Actual unchanged F1 fixture packets check preview families and saved source values. |
| Web actual-input suite | 31 passed, zero failed, zero skipped. It includes seven monitor cases and native HTTP/SSE integration checks. |
| Monitor cases | Actual F1 packets cover sparse families, older packets, repeated source times, source-session changes, metadata waiting, and counter windows. |
| Final builds | Local and Pages production builds passed after the final age-copy change. |
| Type check | Passed for the Web revision. `npm run check` now runs ESLint with `npm run lint`. |
| Secret scan | Both source worktrees passed. The scan covered 1.63 MB and found no leaks. |
| Local production entry | `/analyser` opened Live. It did not start recording automatically. |
| Final Pages isolation | The static `/racehub-web/#/analyser` build showed Sessions and Analyse only. Its Recorder component was unmounted. Actual JSON charts worked without API requests or API performance entries. |
| Browser console | The final checked local and Pages production flows had no warnings or errors. |

These are local checks on macOS ARM64.
Packet replays are not continuous live game sessions.
The seven native tests and 31 Web tests are separate totals.

## Native F1 replay in the browser

The check replayed 11 unchanged actual F1 24 packets with all-driver scope.
The native recording saved 103 rows.

- The table displayed 20 actual driver identities and reported positions.
- Private driving channels for other drivers showed Unavailable.
- Recorded zero values for the player remained valid values.
- Retained channel ages advanced and became stale without a newer channel timestamp.
- The speed trace was off by default. When opened, it showed one actual observed speed point.
- View live samples opened Analyse while native capture continued.
- Switching to Sessions kept capture active. Returning retained the 20 driver rows.
- Stop and save stayed in Live and produced the saved 103-row session.
- Open saved sessions entered the library without starting another capture.

The preview remains coalesced and bounded.
These rows do not establish a full lap, every source channel, or a continuous race-monitoring result.

## Sampled JSON replay in the browser

An actual player packet replay exercised the sampled path.
The interface labelled sampled row arrival age.
It stated that measurement age could be unknown.
The checked flow produced no alert and stopped successfully.
This does not establish that every cached channel in every simulator has a known measurement time.

## Metadata-only browser replay

The production check started native player recording and sent one unchanged actual F1 24 `sessionHistory` packet.
Status showed one received packet, zero rows, an observed packet time, and no sample time.
The interface showed **Waiting for driver channels**.
It created no driver rows and showed no alert.
Stop and save stayed in Live and showed **No samples saved** without an error.
This establishes the waiting behaviour for that checked F1 packet, not every simulator metadata state.

## Narrow-screen check

At 390 px, the observed live workspace had no page-level horizontal overflow.
The driver table kept its 1,120 px width inside its own horizontal scroll area.
This is one observed viewport check, not a full accessibility or device acceptance result.

## Source and timing boundaries

- The Node service can count datagrams while idle. Decoded channel monitoring requires recording.
- Native preview retains at most 512 participant and packet-family keys.
- A 500 ms flush can emit several messages. Each serialized sample message is at most 128 KiB.
- Node retains its 256 KiB native IPC guard and forwards at most 512 rows per message.
- Preview omissions have their own diagnostic counter. They do not remove full-rate stored rows.
- The driver monitor retains at most 256 identities.
- The detailed analysis preview retains at most 3,000 rows.
- The optional speed trace retains at most 120 observed points per driver over 60 seconds.
- Same-timestamp source packets do not refresh a channel's age.
- Channel age shows when a newer timestamp was first observed by this browser. It is not network latency.
- Sampled row arrival can be known while the measurement age of cached context remains unknown.

Metadata-only waiting and useful sparse native preview are covered by the actual F1 fixture checks.
The earlier no-driving-preview limitation is resolved for those checked F1 packet families.
The production metadata-only browser case above also passed for one actual F1 24 packet.
This is not a claim that all simulator streams have passed browser acceptance.

## Still open

- Actual continuous live-game monitoring for F1, iRacing, and rFactor 2.
- Live Windows iRacing bridge and rFactor 2 plug-in acceptance.
- Complete-lap finish checks against independent source timing.
- Sustained varied-data capture, reconnects, disk pressure, and recovery under representative race load.
- Measured display latency, CPU use, browser memory, and comparative performance.
- A driver or engineer task study and full accessibility review.
- CI and publication.

Private recordings, screenshots, downloads, and logs stay outside source and deployment artifacts.
Read the [product specification](PRODUCT-SPEC.md) and [roadmap](ROADMAP.md) for the exact scope and remaining gates.
