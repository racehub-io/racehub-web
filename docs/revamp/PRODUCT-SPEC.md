# Product specification

Date: 17 October 2026.
Scope: live recording and race monitoring, followed by detailed recorded analysis.
The focused analysis revision is retained.
The live cockpit is implemented locally with actual-F1 replay and browser checks.
Build, browser, CI, and deployment evidence must be reported separately.

[Direction](DIRECTION.md) | [Research](RESEARCH.md) | [Roadmap](ROADMAP.md)

## Product task

Connect the simulator, check the receiver, start recording, and monitor actual telemetry.
Stop and save. Then choose comparable laps, inspect a section, and export the evidence.
Keep original measurements and files intact throughout that loop.

The user chose live recording and race monitoring as the local lead workflow.
This direct preference updates the initial recorded-analysis priority.
Pages stays file-analysis-first because static hosting cannot run a UDP collector.

The intended users are drivers, coaches, engineers, and tool developers.
These roles are planning assumptions.
No user study has verified their task order for RaceHub.

## Live-first contract

The following is the required live interface behaviour.
The checked local cases are recorded in [Live revision validation](LIVE-VALIDATION.md).
Do not extend those results to unrun simulator or session states.

| Step | Required behaviour |
| --- | --- |
| Connect | Show the selected game, required bridge, destination, and port. State whether the local service is reachable, the port is bound, and datagrams arrive. A listening socket or observed traffic does not establish valid telemetry or active capture. |
| Check receiver | Separate service availability, receiver state, packet arrival, rejected packets, queue drops, and last observation. Zero queue drops do not establish that every source packet arrived. |
| Record | Keep Start recording and Stop and save prominent. Show the mode, driver scope, and recording state. Storage errors remain visible. |
| Monitor | Show actual drivers and measured channels with explicit identity. Retain sparse values with their own timing. Show unavailable or stale state beside the affected channel. |
| Save | Stop and finish durable files. Refresh the library. Keep an unrelated open analysis unchanged. |
| Analyse | Open the saved recording for reference laps, focused channels, ranges, maps, and exports. |

The local entry page at `/` offers **Record from a game** first. `/live`, `/sessions`, `/analyse`, and `/help` are direct routes.
The earlier `/analyser` link redirects to **Live**, and `/analyser?view=sessions` to **Sessions**.
The Pages entry page offers **Analyse a file** first. Pages has no Live route.
Node binds UDP listeners at server startup.
It counts arriving datagrams and records their last arrival while recording is idle.
Decoded channel monitoring currently requires recording.
Before native capture, Node releases the selected UDP port for the native process.
Starting the local server or observing traffic alone does not establish valid telemetry or active capture.

### Live data and timing

- Show only drivers and channels supplied by the selected protocol.
- Keep a driver's player-only measurements attached to that actual driver.
- Show a reported position only when the source supplies it. Missing position and race gap remain unknown.
- Keep source time, packet family, and browser arrival time distinct.
- A new metadata packet must not refresh an older driving measurement's age.
- A stale label is a display-age policy, not a proof of source or network failure.
- Label retained values so the user can distinguish them from a new observation.
- Keep an optional selected-driver trace bounded and based on actual samples.
- Wait for driving channels when a batch contains only metadata.
- Do not infer live channel support from an offline iRacing recording format.

The native path stores the received source rate.
The sampled JSON path stores the configured rate.
Neither storage rate is set by the browser preview.
The detailed live-preview view remains limited to 3,000 rows.
It is transient and cannot replace original source files or a saved session export.
Monitor retention is separate from recording storage and export data.

The current cockpit shows source-aware counters, observed packet rates, and actual per-driver values.
Unavailable controls and positions stay unavailable. Recorded zero remains a valid value.
The table retains at most 256 driver identities.
Each retained channel has its own age. The current stale threshold is three seconds without a newer channel timestamp.
Same-timestamp source packets do not refresh that age.
For sampled JSON, row arrival age can be known while measurement age remains unknown.
**Timing and capture details** is closed by default. It shows source or row clocks, packet family, and capture counters.
The focused driver panel shows a speed trace. It is collapsed on phones and retains at most 120 observed points per driver over 60 seconds.
Its horizontal axis is browser receive time.

The native preview now retains the latest actual row for up to 512 participant and packet-family keys.
A 500 ms drain can emit several serialized messages, each at most 128 KiB.
The Node bridge keeps its 256 KiB IPC guard and forwards at most 512 rows per message.
`previewDropped` reports preview-capacity and oversized-row omissions separately from writer-queue loss.
Original rows, source times, raw archives, and Parquet writes remain independent of coalescing.
Native and Node integration checks use unchanged actual F1 fixture packets.
Separate browser checks exercised the native all-driver and sampled-player flows.
The local [validation record](LIVE-VALIDATION.md) gives the observed scope.
These checks do not establish real live-session acceptance for all three games.
The earlier focused-workspace validation does not cover the new cockpit requirements.

## Retained analysis foundation

| Area | Source behaviour |
| --- | --- |
| Navigation | Live, Sessions, and Analyse separate monitoring, file management, and detailed review. Analysis charts unmount outside Analyse. The library and local recorder stay mounted. |
| Empty analysis | No channel charts mount before an open recording has selected rows. With no open session, Analyse offers **Go to Sessions** and lists recent sessions. |
| Channels | Speed is the only default channel chart. **+ Add chart** searches channels found in actual selected rows. Saved charts without values in the current selection stay hidden, with **Remove** to clear them. |
| Task presets | Driver inputs, Braking, and Powertrain select available recorded channels. A preset replaces the current chart list. |
| Chart controls | Remove, collapse, focus, and reorder control the chart list. A collapsed chart unmounts its content. |
| Chart identity | Channel choice belongs to the workspace chart. It survives collapse and restore. Separate chart instances use distinct SVG clip IDs. |
| Delta | A toggle controls delta. It renders with two or more selected laps when enabled. It uses shared recorded distance and a reference lap. |
| Range | The toolbar has range inputs for one or more selected laps. Delta retains its own range inputs and drag selection. |
| Track path | A toggle controls the map. The panel requires recorded world coordinates. |
| Lap controls | Driver search and filtering support selection. Selected and reference states use text as well as colour. Time order puts complete laps before partial segments. |
| Preferences | Version 2 saves chart IDs, channels, order, collapsed state, and delta/map choices. Local and Pages use separate keys. |
| Background capture | The recorder stays mounted when its view is hidden. A saved recording updates the library without automatically opening any analysis. |
| Capture actions | Stop and save finishes recording and stays in Live. The saved card offers **Show in Sessions** and **Open in Analyse**. **Open live preview in Analyse** explicitly opens the preview without stopping capture. |
| Pages | File analysis remains independent of the recorder API. Live is absent from this build. |
| Working copy | The repeated open-source banner and permanent drag instructions are removed from the analysis view. Documentation retains the project terms. |

The new responsive workspace replaces freeform panel movement and resizing.
Old layout keys remain in browser storage for rollback.
The new reader does not convert their geometry into version 2 chart choices.
It does not claim to recover old channel selections that were never saved.
The browser recording library and per-session lap preferences stay separate.
An upgrade notice appears when an old layout key exists and no version 2 preference has been saved.

The default delta preference is enabled.
It appears only when at least two laps are selected.
The default map preference is disabled.
**Reset workspace** in **View** restores the focused default without deleting recordings.

## Lead local workflow

1. Open **Live** and select the simulator and storage mode.
2. Configure the game's UDP output or required Windows bridge.
3. Check service availability, the bound port, destination, and any arriving traffic. Start recording to enable decoded channel monitoring.
4. Confirm actual packet arrival and source-aware status. Wait for driving data when only metadata arrives.
5. Monitor actual drivers, available channels, per-channel age, and recording counters.
6. Select **Stop and save**. Open its saved item in **Sessions** for detailed review.

Use **Open live preview in Analyse** only when an explicit bounded preview in Analyse is useful.
It must not stop capture or turn transient samples into an original archive.

## Recorded analysis workflow

1. In **Sessions**, select **Import files** or a saved recording. Then select **Open in Analyse**.
2. In **Analyse**, choose laps and a reference. Read partial and invalid labels separately.
3. Start with Speed. Use **+ Add chart** or a preset in **View**.
4. Select laps with shared measured distance. Turn on **Delta to reference** to locate a change.
5. Use **Range** for a section review, including a single lap. Inspect linked channel values. Turn on **Track map** when the laps have a recorded path.
6. Use **Export** in the Analyse header to export the selected data or original files.
7. Return to local **Live** when another recording is needed.

**Open live preview in Analyse** is an explicit request to inspect the bounded live preview.
It enters Analyse while recording continues.
Stopping and saving does not imply a request to replace an unrelated open analysis.
It stays in Live. Open a saved session explicitly from Sessions.

One-lap inspection does not require a reference.
Delta needs usable measured overlap and a selected reference.
The current interface can show more than two selected laps.
It does not impose a new two-slot lap model.

## Data contract

- Preserve session, participant, lap, packet-family, and source-time identity.
- Keep missing measurements absent. Do not replace them with zero or generated values.
- Keep F1 fuel mass separate from rFactor 2 fuel volume.
- Keep iRacing steering degrees separate from normalized steering.
- Preserve source-specific clutch units and documented conversions.
- Interpolate only within usable recorded segments. Do not stretch endpoints or extrapolate.
- Keep display reduction separate from source values and exports.
- Preserve exact large source identifiers.
- Preserve original raw archives and Parquet part bytes.
- Keep browser-library removal separate from disk-file deletion.
- Keep actual recordings private unless sharing rights are clear.

Parquet indexing and selected-lap reads stay in a worker.
The existing selection, batch, and row-group limits remain in force.
A closed chart must not trigger a full-session load.
The native capture rate remains separate from the display preview rate.

See [Data and units](../wiki/Data-and-Units.md) for the exact current limits.

## P0 acceptance criteria

These are verification requirements for the revision.
The source list above does not replace test evidence.

| Task | Required result |
| --- | --- |
| Local first use | The entry page and **Live** show honest service, bound-port, traffic, and recording state. Idle datagrams do not appear as verified telemetry or active capture. |
| Game connection | The actual source identity, port, and received packet evidence agree for F1, iRacing, and rFactor 2. Required Windows checks remain open until run. |
| Driver monitoring | Displayed measurements stay with the correct participant. No generated ranks, race gaps, or unavailable channel values appear. |
| Sparse preview | Paced actual packet families preserve useful driving data. Metadata-only batches show a waiting state. Per-channel age remains attached to its own observation. |
| Save and reopen | Stop and save finishes files. The saved recording contains its full stored data, separately from the bounded preview. |
| Empty library | Import remains clear. No empty channel wall or map consumes the workspace. |
| Open one actual lap | Speed displays when recorded. A missing channel remains unavailable. |
| Add and replace channels | Labels and units match the current source. No invented numeric series appears. |
| Clear unavailable charts | Analyse lists saved charts that lack values in the current selection. **Remove** clears them. Recordings and lap selection stay intact. |
| Remove, collapse, focus, and reorder | Lap selection remains intact. Restored content uses the saved channel. Keyboard activation works. |
| Select a reference and range | Sparse gaps, overlap rules, cursor values, and interpolation remain unchanged. A single lap can use the toolbar range without delta. |
| Partial-only recording | Recorded segments remain selectable. They are not presented as an empty file or a verified complete lap. |
| Multipart Parquet | Source identity checks, selected-lap reads, cancellation, and unchanged original-byte export still pass. |
| Background recording | View changes do not stop capture. Saving it does not replace an unrelated session or unsaved comparison. |
| View change workload | Analysis charts unmount in Live and Sessions. The library and local recorder preserve their work. |
| Pages file workflow | Import, navigation, analysis, reload, and export make no recorder API or EventSource requests. |
| Preferences | Valid version 2 choices restore. Invalid choices fall back safely. Old layout and library data remain untouched. |
| Narrow screen | Navigation, lap choice, channel controls, and export remain usable without page-level horizontal overflow. |

`npm run verify` runs the check suite, then the Pages build, then the local build.
This leaves the output suitable for `npm start`.
The separate `verify:recordings` command requires actual recording inputs and a native executable.
Its result remains separate from browser or live-game acceptance.

Use actual continuous recordings and licensed packet replays for these checks.
Label a replay as a replay.
Do not include private test files in source or deployment artifacts.

## Current limits

- There is no complete new sample-quality model. Per-channel display-age labels do not establish sensor quality or upstream packet-loss detection.
- Sparse native-preview handling and the cockpit passed the recorded actual-F1 local cases. Live streams from all three games still need acceptance.
- Each chart still performs its own row selection and channel work. There is no shared selected-row index for all charts.
- The current cursor and distance range are not saved in version 2 workspace preferences.
- There are no user-defined saved sections, corner names, automatic coaching, or causal diagnoses.
- There are no new derived channels, section reports, or engineering statistics.
- Direct cross-recording Parquet comparison still needs selected-lap JSON export and import.
- Source metadata does not establish every car, setup, fuel, tyre, or weather condition.
- A successful import or zero writer queue drops does not establish complete data capture.
- The map is a recorded path. It is not surveyed circuit geometry.
- Native F1 capture supports F1 24. Other native years need decoder work and actual recordings.
- Real live-session monitoring checks remain required for all three simulators. Windows iRacing and rFactor 2, complete-lap finish, and sustained capture acceptance remain open.

The [roadmap](ROADMAP.md) defines later work.
Do not describe those items as shipped features.
