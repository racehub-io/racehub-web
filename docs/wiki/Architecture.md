# Architecture

RaceHub separates game capture, file storage, and browser analysis.
Each part can be inspected or used on its own.

[Wiki home](Home.md) | [Modules](Modules.md) | [Data and units](Data-and-Units.md)

## Runtime paths

```mermaid
flowchart TB
  Game["Game or Windows bridge UDP"] --> Native["Rust aggregator process"]
  Game --> Sampled["Node sampled collector"]
  Native --> Raw["Original packet archive"]
  Native --> Parts["Zstd Parquet parts and session.json"]
  Sampled --> Json["Portable JSON file"]
  Server["Local Node HTTP server"] -->|"start, status, stop"| Native
  Parts -->|"bounded HTTP ranges"| Worker["Browser Parquet worker"]
  Json --> Library["Browser library"]
  Import["Imported files"] --> Library
  Library -->|"Parquet input"| Worker
  Library -->|"JSON rows"| Laps
  Worker --> Laps["Selected lap samples"]
  Laps --> Charts["Charts, delta, map, exports"]
```

Choose one recording mode for a session.
The diagram shows alternatives. It does not send the same UDP stream to two processes automatically.

### Native capture

Node binds UDP listeners at local server startup.
It counts datagrams and records their last arrival even while recording is idle.
It does not decode or publish monitor rows in that idle state.
Before native capture, Node releases the selected UDP port.
The Rust `aggregator` process then owns that receiver.
It receives packets, checks the selected protocol, and builds canonical rows.
It writes original packets and Parquet parts to disk.
The Node server starts the process, receives status, and requests a clean stop.
The browser receives a bounded preview while recording continues on disk.
The preview frequency does not set the stored frequency.

### Sampled capture

The Node server owns the UDP socket in this mode.
Its adapters decode supported F1, iRacing, or rFactor 2 data.
F1 parsing uses `@racehub-io/f1-telemetry-client`.
The collector selects samples at the configured rate and writes portable JSON.
Use this path for convenience or F1 formats outside the native F1 24 decoder.
Use the native path when you need source-rate storage.

### File analysis

The browser imports supported JSON or Parquet files.
It stores the library in IndexedDB for that site origin.
Parquet indexing and selected-lap reads run in a worker.
Charts consume the selected rows through a common lap and participant model.
The chart display can reduce plotted points. The original recording stays intact.

## Web application modules

| Module | Responsibility | Source |
| --- | --- | --- |
| Application entry and routes | Local browser routes or Pages hash routes | [Root](../../src/Root.tsx) |
| Analysis workspace | Add, remove, collapse, focus, reorder, and save chart choices | [Canvas](../../src/components/Canvas/Canvas.tsx) |
| Session library | Import, open, rename, compare, export, and remove browser entries | [Explorer](../../src/components/Canvas/Explorer/Explorer.tsx) |
| Live | Choose a source, engine, rate, and driver scope; check the receiver; record and monitor | [Recorder](../../src/components/Canvas/Recorder/Recorder.tsx) |
| Session and lap controls | Select laps and a reference | [Session panel](../../src/components/Canvas/SessionPanel/SessionPanel.tsx) |
| Charts and delta | Render recorded channels, a shared cursor, and distance comparisons | [Analysis functions](../../src/components/Canvas/LineChartPanel/analysis.ts) |
| Track map | Display a path from recorded world coordinates | [Map panel](../../src/components/Canvas/MapPanel/MapPanel.tsx) |
| Portable format | Validate and normalize supported JSON and CSV data | [Data](../../src/telemetry/data.ts) |
| Browser storage | Store sessions, Parquet files, and catalogue entries | [Library](../../src/telemetry/library.ts) |
| Parquet reader | Index parts and load bounded selections | [Parquet](../../src/telemetry/parquet.ts) |
| Worker interface | Run Parquet operations without parsing them on the UI thread | [Worker client](../../src/telemetry/parquetClient.ts) |
| Local service | Serve the application, recorder API, status events, and disk files | [Server](../../server/index.mjs) |
| Simulator adapters | Map source packets to portable measurements | [Adapters](../../server/adapters.mjs) |
| Native process and files | Find the native executable and serve safe part ranges | [Native service](../../server/native.mjs) |
| Sampled disk storage | Save and recover JSON recording files | [Storage](../../server/storage.mjs) |

## Local and hosted builds

Live, Sessions, Analyse, and Help are separate routes: `/live`, `/sessions`, `/analyse`, and `/help`.
The entry page at `/` offers recording first in the local build and file analysis first on Pages.
The recorder provider and the open-session provider stay mounted above the routes.
This preserves background recording and the selected reads of the open session.
Charts mount only for available selected data. Collapsed charts unmount their content.
The whole Analysis view unmounts on every other route.
**Open live preview in Analyse** navigates to `/analyse?preview=live`.
It changes the route without stopping the recorder stream.
Saving a recording only refreshes the library. It does not open that session automatically.

The new live cockpit uses bounded monitor state separate from durable recording storage.
Retained values need per-channel source, packet-family, and arrival context.
Its sparse native-preview handling is separate from the full Parquet and raw-writing path.
The revised cockpit and preview path have [local actual-F1 validation evidence](../revamp/LIVE-VALIDATION.md).
Live-game and Windows bridge acceptance remains open.

Version 2 preferences store chart IDs, channels, order, collapsed state, and delta/map choices.
The current cursor and range are not persisted.
Old freeform-layout keys remain for rollback, separate from the recording library.
The interface shows an upgrade notice when an old layout key exists but no version 2 preference has been saved.
See the [product specification](../revamp/PRODUCT-SPEC.md) for the implemented scope and proposed work.

| Property | Local build | GitHub Pages build |
| --- | --- | --- |
| Recording controls | Available when the local service runs | Hidden |
| Entry page | Record from a game first | Analyse a file first |
| Collector API | Local Node server | None |
| Routes | `/`, `/live`, `/sessions`, `/analyse`, `/help`; `/analyser` redirects to `/live` | `/#/`, `/#/sessions`, `/#/analyse`, `/#/help`; `/#/analyser` redirects to `/#/sessions` |
| Parquet input | Imported files or recorder file ranges | Imported files |
| Source and setup links | `VITE_RACEHUB_SOURCE_REF` when set, else the `telemetry/local-platform` branch | Deployed source revision |
| Storage | Recorder disk and browser origin | Browser origin |

The hosted page cannot start a native process or read a local recorder file reference.
Export the original files locally. Then import them into the hosted page.
Pages and local sites have separate browser libraries.

## Extension boundaries

To add a simulator, define its source decoder and documented units.
Preserve participant identity, session identity, source time, and missing channels.
Add actual packet recordings that you have permission to share.
Then verify conversion, storage, import, and lap comparison together.

A new Node F1 format does not update the native Rust decoder automatically.
A bridge channel is unavailable until that bridge sends it.
A decoder cannot recover measurements that the source withheld.
