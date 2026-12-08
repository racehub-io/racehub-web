# RaceHub interface design

Status: this file describes the interface as the code implements it in this revision. It does not describe proposals. The handoff file lists checks, limits and proposals: [HANDOFF.md](HANDOFF.md).

## 1. Product direction

RaceHub is a calm engineering tool for three jobs: record a session, find it, and analyse it. Live recording and race monitoring lead. Lap analysis follows the session.

Design choices:

- One dark theme with restrained colour. Colour marks state only. Every status colour has a text word and a glyph.
- Numbers use tabular figures. Units show in column headers, axis titles and readouts.
- The active session, the recording state and the next action have the strongest weight on each page.
- The interface shows only data that a source sent. Missing is not zero. Zero shows as a value.
- Project terms, source links and licences live in Help, About and the entry page footer. The workspace has no project banner.
- The same code serves the local app and the static Pages build. The Pages build hides Live and makes no recorder request.

## 2. Information structure and routes

The top bar has three modes: Live, Sessions and Analyse. The brand link opens the entry page. Help opens a drawer.

| Route | View | Notes |
| --- | --- | --- |
| `/` | Entry page | Heading "Start". |
| `/live` | Live | Local build only. The Pages build redirects it to `/sessions`. |
| `/sessions` | Session library | List, filters and import. |
| `/sessions/:id` | Session library with one session selected | Detail in a column, a drawer or a page, by width. |
| `/analyse` | Analyse with nothing open | Recent sessions and a link to Sessions. |
| `/analyse/:id` | Analyse with a library session | The route is the only source of truth for the open session. |
| `/analyse?preview=live` | Bounded live preview | Local build only. After a reload: "The live preview ended when the tab closed." |
| `/analyse?comparison=unsaved` | Unsaved comparison | After a reload: "The unsaved comparison ended when the tab closed." |
| `/help`, `/help/:topic` | Help as a full page | Same content as the Help drawer. |

- Old `analyser` links redirect. `?view=sessions` goes to Sessions. Other `analyser` links go to Live (local) or Sessions (Pages).
- Unknown routes show "Page not found".
- The document title names the view, for example "Brazil - Analyse - RaceHub". While a recording runs, the title starts with "Recording - ".
- Help topics: Get started, Sources, Files and formats, Data and units, Live status (local only), Keyboard, Troubleshooting, About.

## 3. Three jobs and transitions

The core loop: configure source, check receiver, record, monitor, stop and save, find session, analyse, export.

| From | Action | Result |
| --- | --- | --- |
| Entry | Go to Live | Opens Live. Nothing starts. |
| Entry | Choose or drop files | Imports into the browser library. Open in Analyse is a separate button. |
| Entry | Continue: `<session>` - Open in Analyse | Opens the last opened session. The line hides while a recording runs. |
| Live | Start recording | Starts a recording. Recording never starts by itself. |
| Any view except Live | Recording strip - Stop and save... | Inline confirm: "Stop recording and save `<name>`?" Focus moves to Cancel. |
| Live | Stop and save | Saves. The result card shows on Live. The URL stays on Live. |
| Result card | Show in Sessions | Selects the new entry with the "New" mark. |
| Result card | Open in Analyse | Opens `/analyse/:id`. |
| Live | Open live preview in Analyse | If a session is open, an inline confirm says "This replaces `<name>` in Analyse. You can return to it." |
| Analyse banner | Return to `<name>` | Restores the earlier session or unsaved comparison with its laps and colours. |
| Sessions | Open in Analyse | Opens the session. If an unsaved comparison would be lost, a confirm offers Save comparison, Discard or Cancel. |
| Sessions | Compare with the open session | Builds an unsaved comparison and opens it in Analyse. |
| Analyse | Breadcrumb "Sessions" | Opens the session in Sessions. |

Rules that hold across views:

- A recording continues when the user changes views. The strip shows on every route except Live.
- Stop and save never replaces the session that is open in Analyse. Opening the saved recording is an explicit action.
- The live preview is separate from the recording. It holds the latest 3,000 preview rows only and has no export.

## 4. Shell

- Sticky top bar, 48 px high. Brand "RaceHub" ("RH" below 600 px), the three mode links, and Help. The Live link shows a "REC" badge while recording.
- Recording strip below the top bar (local build only, not on Live). It shows the name, game, engine, rows and the age of the last row. Phone widths keep the name, Live and Stop.
- When the recorder stops answering during a recording, the strip turns to a warn line with the last known state and Retry. It never claims a fresh recording.
- "Skip to main content" is the first Tab stop.
- After a route change, focus moves to the view heading. A polite live region speaks state messages, for example "Recording started" and "Saved `<name>`".
- A route that fails to load shows "This view could not load" with Reload page.

## 5. Entry page

Two cards in a row on desktop and in a column on phones.

- **Record from a game** - "F1, iRacing and rFactor 2 over UDP."
  - Local build: the receiver for one game with three checks: Recorder reachable, Port listening, Packets arriving. Then the state line ("Not recording.", "Starting...", "Saving...") and Go to Live.
  - Recorder down: the failed check, Retry now and Go to Live.
  - While recording: "Recording `<name>` - `<n>` rows" in the recording style, and Go to Live.
  - Pages build: "Needs the local RaceHub app. A hosted page cannot receive game UDP." and How to set it up.
- **Analyse a file** - "RaceHub JSON, NDJSON, CSV, gzip of these, Parquet. Files stay in this browser."
  - Drop zone with Choose files. On Pages this button is primary and the card comes first.
  - Parquet hint: "For Parquet, select every part of one recording together."
  - Pre-check for Parquet parts, the same-ID prompt (Replace, Keep both, Cancel) and a part progress bar, as in Sessions.
  - After import: "`<name>` is in the library." with Open in Analyse.
- Lines below the cards: "Continue: `<session>`" with Open in Analyse, and "Library: `<n>` sessions in this browser" with Go to Sessions.
- Footer: "RaceHub is open source. Its own contributions are dedicated under CC0 1.0." and links to Source, Licence, Notices, Docs, Contribute, Security and About.

## 6. Live

### 6.1 Layout

- Heading "Live", then the capture bar. The capture bar is sticky. It holds the state lead, the setup summary and the one primary action: Start recording or Stop and save.
- Idle: two numbered stages side by side on desktop. "1 Source" holds the setup form. "2 Receiver" holds the checks. The drivers section and "Timing and capture details" follow.
- Recording: the receiver headline with a "Checks" disclosure, then the drivers section, then the locked setup ("1 Source - Setup locked"). On desktop the checks list opens when a check turns to fail or warn.
- Below 600 px the setup collapses to a summary, and the drivers show as cards. "Table view" switches to a table in its own scroll area.

### 6.2 Source setup

- Game: F1, iRacing, rFactor 2. Engine (F1): Native Parquet - source rate, or Sampled JSON with Rows per second. Drivers: Your car only or All drivers. Name, 120 characters or fewer. Empty name: the recorder uses the game name and the start time.
- Source notes come from the code, for example: "Native capture accepts F1 24 packets only. Sampled JSON reads other F1 years. Only F1 24 and F1 25 have replay checks."
- Start is aria-disabled with a reason when it cannot work, for example "Start is not available: port 20777 is not bound."
- The setup stays in memory for the tab across route changes. A full reload resets it.

### 6.3 Receiver checks

Each check proves one thing. A check never turns ok because another check passed.

| Check | Ok means |
| --- | --- |
| Recorder reachable | The status request answered within 5 s. |
| Live updates connected | The event stream is open. Otherwise status refreshes every 5 s. |
| Port listening | The recorder or the native engine holds the UDP port. |
| Packets arriving | The packet counter rose. The rate uses counter changes over at least 1 s. |
| Valid telemetry | Rows are decoded. Checked only while recording. |
| Recording | The recorder reports an active recording and its engine. |

Headline rule:

- "All checks pass" in the ok style shows only while recording, when every other check is ok.
- Idle: "Ready to record" plus the packet state, or a short failure line such as "Port 20777 is not bound."
- Recording without proven decoding: "Recording. `<check text>`".
- All packets rejected: "Recording. All packets rejected." in the danger style.
- No new packets for 10 s or more is neutral: "The game can be paused or in a menu."
- After a stop, "Last recording: ..." and "Receiver now: ..." show as two separate lines.

### 6.4 Drivers, values and age

- Table columns: Pos, Driver, Lap, Lap dist (m), Speed (km/h), Throttle (%), Brake (%), Gear, Engine (rpm), Age. When the table does not fit, it drops Lap dist and Engine. iRacing has no Pos column.
- The table is one Tab stop with row focus. It scrolls inside its own area, and the header and the first columns stay in view.
- "YOU" marks your car. The focused driver panel shows all eight retained channels with a value, a state word and an age, and a 60 s speed trace on browser receive time.
- Value states:

| State | Display |
| --- | --- |
| Current | The value, 3 s old or less. |
| Retained | The value plus "old `<age>`" in the warn colour. |
| Not received | "Not received". No value for this channel arrived. |
| No position | The game sent a position below 1 or not a whole number. |
| Metadata only | Session or lap packets arrived, but no driving values. |
| Zero | "0.0". Zero is a value. |

- New metadata never refreshes the age of a driving value. Sampled JSON rows show arrival age. Measurement age is unknown for them.
- Freeze display stops display updates. The recording continues. A notice says "Display frozen at `<time>`. Values can be old. Recording continues."

### 6.5 States and results

State IDs in the code: pages, checking, disconnected, disconnected-recording, waiting, packets-idle, starting, recording-no-packets, recording-no-rows, metadata-only, recording, recording-quiet, rejecting, saving, saved, import-failed, stopped-no-rows, stopped-by-recorder.

- Saved, native: "Saved `<name>`. `<n>` rows. The Parquet files stay on the recorder disk. This browser keeps an index."
- Saved, Sampled JSON: "Saved `<name>`. `<n>` rows. The recorder keeps the original files on disk. This browser keeps a copy."
- Saved on the recorder disk, browser add failed: Add from recorder.
- No rows: native keeps the original packets; Sampled JSON deletes the empty files. These cards have no action.
- Native F1 with all packets rejected: "Nothing decoded. Native capture accepts F1 24 packets only. Stop, then select Sampled JSON."

## 7. Sessions

### 7.1 Layout

- Desktop (1024 px and up): list and detail side by side.
- Tablet (600 to 1023 px): list, and the detail in a right drawer.
- Phone: list, then the detail as its own page with a "Sessions" back link.
- Header: "Sessions" and Import files. Files can also be dropped on the view.

### 7.2 List and detail

- Search (name, track, game, date), Game, Storage and Sort (Newest, Oldest, Name, Track). Up and Down move in the list.
- Each row: name, "New" mark, game - track - rows - lap segments, storage chip and date.
- Storage chips separate the two kinds: "On recorder disk" (this browser keeps an index; the recorder keeps the Parquet files) and "Browser copy".
- Detail: name, facts, Open in Analyse, Export, Rename, Remove from this browser, Contents, Storage, Parts (Parquet) and Compare.
- Driver names show only when the file has them. Otherwise the line counts participant IDs.
- Remove confirms by kind. Remove never deletes recorder files.
- Local build: "On the recorder, not in this browser (`<n>`)" lists recorder sessions with Add and Add all.
- While a recording runs, a row says "Recording `<name>` now. It joins the library after Stop and save." with Go to Live.

### 7.3 Import

- Readers: RaceHub JSON, NDJSON or JSONL, CSV with commas, gzip of these, JSON in a `.rhc` file, and Parquet.
- Raw F1 packet files and raw packet archives are refused with a reason and a next action.
- A pre-check shows for two or more Parquet parts, or for one part with a warning. It lists the parts in file-name order with sizes, warns on numbering gaps and same-size copies, and blocks duplicate names. Actions: Import `<n>` parts, Import without the copies, Cancel.
- The pre-check states its limit: "It cannot prove that every part is here."
- A session with a known ID asks: Replace, Keep both or Cancel.
- Parquet import shows a part progress bar. Screen readers hear progress at most every 5 s.

### 7.4 Export and comparison

- JSON entries: RaceHub JSON and CSV, both "normalized copy".
- Parquet entries: "Original Parquet parts - `<n>` files, `<size>` - unchanged bytes", plus selected laps as JSON or CSV after laps are selected in Analyse.
- The live preview has no export.
- Comparison works for JSON sessions with the same game and the same recorded track. Parquet recordings cannot join a comparison. Each blocked case shows its reason.

## 8. Analyse

### 8.1 Layout

- Header: breadcrumb "Sessions / `<name>`", the track as the heading, then game, storage, rows and lap segments, Export, and Save comparison when it applies.
- Desktop: the Laps panel on the left (Hide and Show), the workbench on the right.
- Tablet: lap chips above the toolbar. The Laps panel opens in a left drawer.
- Phone: a compact toolbar with a View sheet, an axis and range summary, "+ Chart", and the Laps panel in a full sheet.

### 8.2 Toolbar and workspace

- X axis: Distance (m) or Lap time (s).
- Range chip: "Range: Full lap" or "Range `<from>-<to>` m". Set opens a small form. When no range is possible, Set is aria-disabled with the reason.
- Delta to reference toggle, or the reason, for example "Delta: needs two laps with shared measured distance."
- Track map toggle, or the reason, for example "Map: no world coordinates in these laps."
- View menu: chart sets (Driver inputs, Braking, Powertrain) and Reset workspace ("Speed only. Recordings are unchanged.").
- "+ Add chart" opens the channel finder with search, groups and recommended channels. Each channel shows its availability for the current axis.
- The default workspace holds Speed only. The workspace holds at most 12 charts. Each chart has Up, Down, Collapse, Focus, Remove and Replace channel.
- A chart with no line for the selected laps names the reason per lap. A workspace chart whose channel is absent from the session is listed in one line: "`<n>` chart hidden: no values for these laps." with Show list and Remove.

### 8.3 Laps

- The Laps panel lists laps per driver with search, a Driver filter and an order choice.
- Each lap row states complete or partial, validity when the source reports it, and the recorded time. The reference lap shows "Ref".
- Single-lap inspection works without delta. Delta shows only when two selected laps share measured distance.

### 8.4 Charts, cursor and range

- Charts are custom SVG. A y-axis title carries the unit. Lines connect recorded samples only. Single recorded samples show as dots.
- The drawn path uses about 2 points per plot pixel. Readouts and exports use the recorded values.
- The cursor links all charts. "Values at cursor" lists each lap and chart. Range stats show Min, Max, Mean and Samples per lap.
- Charts outside the viewport, collapsed charts and closed panels do not render their plots.

### 8.5 Banners and states

- Live preview: "Live preview - not saved - latest 3,000 preview rows. ... It is not the recording." with Return to `<name>`.
- After the recording stops: "The live preview ended. It held the latest 3,000 preview rows only." with Open the saved recording, Return and Keep preview.
- Unsaved comparison: "Unsaved comparison of `<a>` and `<b>`. Save it to keep it."
- Empty and wait states: "No session open.", "No lap selected. Choose a lap in the Laps panel.", "Reading selected laps...", read errors with Go to Sessions.

## 9. Pages build

- The top bar has Sessions and Analyse only. The entry page leads with Analyse a file.
- The build makes no `/api/` request and opens no event stream. The live preview route redirects to `/analyse`.
- A recorder reference entry on Pages asks the user to import the original Parquet files.

## 10. Tokens

Tokens live in `src/styles/_tokens.scss`. `src/index.scss` writes them as `--rh-*` custom properties. Components use the custom properties, not colour literals.

### 10.1 Colour roles

| Role | Value | Role | Value |
| --- | --- | --- | --- |
| bg | #0b0f14 | text | #e7edf4 |
| surface | #121922 | text-muted | #a0adbc |
| raised | #1a2430 | text-faint | #8494a3 |
| inset | #0e141b | ok | #5fcf8e |
| selected | #223044 | warn | #f2b85b |
| border | #2c3a49 | danger | #ff8a7a |
| control | #6f8399 | rec | #ff5f6d |
| control-hover | #8a9db2 | ok-fill / warn-fill | #10261b / #2a2112 |
| on-primary | #0b0f14 | danger-fill / rec-fill | #2c1614 / #2b1318 |
| primary-hover | #ffffff | grid | #243140 |
| primary-pressed | #c9d3de | range | #24364d |
| cursor | #e7edf4 | | |

Series lines: #4f8ff0, #92e0ea, #e46fb6, #d9c2ff. Dash patterns: solid, "8 4", "2 3". A lap swatch always shows its dash too.

### 10.2 Contrast (WCAG 2.x formula)

| Foreground | on bg | on surface | on raised | on selected |
| --- | --- | --- | --- | --- |
| text | 16.31 | 15.00 | 13.31 | 11.32 |
| text-muted | 8.42 | 7.74 | 6.87 | 5.84 |
| text-faint | 6.17 | 5.68 | 5.04 | 4.29 (not used on selected) |
| ok | 9.89 | 9.09 | 8.07 | 6.86 |
| warn | 10.78 | 9.92 | 8.80 | 7.48 |
| danger | 8.39 | 7.72 | 6.85 | 5.82 |
| rec | 6.51 | 5.99 | 5.31 | 4.52 |
| control (boundary) | 4.93 | 4.53 | 4.02 | 3.42 |
| series 1 to 4 | 5.97 to 12.88 | 5.49 to 11.85 | 4.87 to 10.51 | 4.14 to 8.94 |

- on-primary on the white primary button: 16.31:1. Status text on its own fill: 5.88:1 (rec) to 8.89:1 (warn).
- `src/styles/tokens.test.mjs` checks every text pair at 4.5:1 or more and every control, state and line pair at 3:1 or more.

### 10.3 Type, space and other scales

- Fonts: the system UI stack and the system monospace stack. No web font loads.
- Type: xs 12/16 500, sm 13/18, md 14/20, lg 16/24 600, xl 20/28 600, 2xl 28/34 600. Inputs use 16 px on coarse pointers.
- Space: 4, 8, 12, 16, 24, 32, 48 px. Radii: 4, 6, 10 px.
- Lines: border 1 px, focus ring 2 px with a 2 px offset, selection bar 3 px.
- Heights: top bar 48, strip 36 (44 on phones), capture bar 64 (52 on phones), control 32, row 36. Coarse pointers raise controls and rows to 44 px.
- Breakpoints: tablet from 600 px, desktop from 1024 px. Gutter 16 px, 24 px from tablet up. Content width up to 1600 px.
- Motion: 120 ms and 180 ms with one easing curve. `prefers-reduced-motion: reduce` sets all durations to 0.
- Layers: sticky 10, popover 20, drawer 30, modal 40.
- Forced colours: focus and selection use the system Highlight colour.

## 11. Reusable controls

All controls are in `src/components/ui/`.

| Control | States and rules |
| --- | --- |
| Button | primary, secondary, quiet, danger. Busy with a busy label. Inactive buttons use `aria-disabled` and keep focus; a disabled reason is linked with `aria-describedby`. The reason shows next to the button by default. `hideDisabledReason` keeps it for screen readers only, for self-evident limits such as Up on the first chart. |
| ToggleButton, Segmented | `aria-pressed` or radio group. |
| Field, SearchField, Select | Label always visible. Error text is linked to the field. |
| StatusGlyph, StatusBadge | Tones: proven, not-checked, unknown, neutral, warn, failed, recording, saving. Each has its own shape. |
| CheckStep | One receiver check: glyph, an optional check name, text, proof details and next action. The name is a muted label before the text, for example "Valid telemetry - Checked only while recording. Idle packets are counted, not decoded." |
| Notice | info, ok, warn, error, rec, progress. Errors start with "Error:". |
| EmptyState | loading, empty, unavailable, error. |
| Panel | ready, loading, updating, empty, unavailable, error. |
| Chip, StorageChip | Lap chips with swatch, dash and stale glyph; storage kind chips. |
| Menu, Popover, Sheet, Drawer | Escape closes the top layer. Focus returns to the control that opened it. Sheets and modal drawers trap focus. `triggerDescribedBy` on Menu and Popover links the trigger to an element outside. With a disabled reason, the trigger then points at that element and shows no second reason. |
| InlineConfirm | Message, confirm, Cancel. Focus starts on Cancel. |
| ProgressBar | Determinate when the part count is known. Error line with a glyph. |
| DropZone | Drop target plus Choose files. Shows the reason when import is not available. |
| Disclosure | Button with `aria-expanded`. Content mounts only while open. |

## 12. Keyboard and focus

- Tab and Shift+Tab move through controls. The focus ring is 2 px in the text colour. The sticky bars set a scroll padding, so a focused control scrolls into view below them.
- Character shortcuts: g then l, s or a (Live, Sessions, Analyse; Pages has no l), ? (Help), / (search field of the view). They work only outside text fields and when no menu, sheet, drawer or confirm is open. The Keyboard help topic turns them off; the browser keeps the setting.
- No key starts or stops a recording.
- Live drivers table: Up, Down, Home, End, Page Up, Page Down; Enter or Space selects the driver.
- Sessions list: Up, Down, Home, End, Enter. Escape cancels Rename.
- Analyse plot (with focus on the plot): Left and Right move the cursor 1 %; Shift or Page keys move 10 %; Home and End; Enter sets the range start, then the end; Escape cancels; Delete or Backspace clears; f focuses the chart.
- Analyse lap list: Up, Down, Home, End; Space or Enter selects; r sets the reference.
- Escape leaves a focused chart.

## 13. Copy rules

- Short sentences. One idea per sentence. Active voice. Simple tenses.
- Regular hyphen only. No long dash. `src/components/Help/topics/topics.test.mjs` checks the topic files.
- Name the next action when a user can act, for example "Start it with npm start in the racehub-web folder."
- State what a check does not prove. Do not claim certified accuracy, proven speed or live-game acceptance.
- Label a replay as a replay and the preview as a preview. Say "Not received" for absent values and "0.0" for zero.
- A number and its unit stay on one line. The formatters in `src/app/format.ts` put a no-break space between them, for example "2.9 s ago" and "84.0 KiB".
- One term per concept: "browser copy" and "recorder reference" (shown as "On recorder disk"), "lap segment", "Stop and save", "Open in Analyse".
- Keep infrastructure details in Timing and capture details, proof lines and Help.

## 14. Where the code lives

| Folder | Content |
| --- | --- |
| `src/app/` | Shell, routes, top bar, recording strip, shortcuts, announcer, formatting. |
| `src/components/ui/` | Shared controls and hooks. |
| `src/components/Home/` | Entry page. |
| `src/components/Canvas/Recorder/`, `src/recorder/` | Live view, receiver checks, recorder state and API. |
| `src/components/Canvas/Explorer/`, `src/library/` | Sessions view, import, export, library catalogue. |
| `src/components/Canvas/`, `src/analysis/`, `src/workspace/` | Analyse view, chart models, the open-session slot. |
| `src/components/Help/` | Help drawer, Help page and topic content. |
| `src/styles/` | Tokens and mixins. |

## 15. Audit and directions

This section records why the interface looks as it does. The audit read the previous revision, so the file references in 15.1 point at that revision. The right column and 15.4 describe the code as built.

### 15.1 Audit highlights

| Area | Previous revision (evidence) | As built |
| --- | --- | --- |
| Shell | Live, Sessions and Analyse were component state. The URL did not change, and a reload closed the open session (`Canvas.tsx:30-31`, `Root.tsx:13-17`). | Routes for every view (2). |
| Shell | The header was not sticky. The pill kept "Recording" when polls failed (`UserPanel.tsx:17`, `:35`). The brand link unmounted the Recorder, so a save could be missed (`Root.tsx:14-15`). | Sticky top bar and recording strip with an unreachable state. One recorder store above the routes (4). |
| Live | One green "Receiving UDP packets" label at 0.0/s and with 13 of 13 packets rejected (`Recorder.tsx:219-222`). | Six receiver checks and the headline rule (6.3). |
| Live | Start and Stop always rendered. The disabled Start kept its fill (`Recorder.tsx:267-268`). | One primary action that swaps (6.1). |
| Live | "View live samples" replaced the open analysis (`Recorder.tsx:116-131`). | The live preview has its own slot and a Return (3, 8.5). |
| Live | "Unavailable" merged not sent and not received (`Recorder.tsx:227`). Metadata rows refreshed the row age (`monitor.ts:37-38`). | Value states. Metadata never refreshes a driving age (6.4). |
| Sessions | Import opened Analyse at once (`Explorer.tsx:52-65`). A known ID replaced an entry without a prompt (`library.ts:52-53`). Multipart import accepted a missing or repeated part. | Import selects. Open in Analyse is a separate action. Same-ID prompt and Parquet pre-check (7.3). |
| Analyse | Each cursor move re-rendered the app (`context.tsx:158-163`). Decimation ignored the range and the width (`LineChartPanel.tsx:80-81`). The map drew laps with one point (`Canvas.tsx:136-143`). | Cursor store, about 2 points per plot pixel, and a map only for a real path (8.2, 8.4). |
| Styles | 8 tokens, 19 font sizes, 10 radii. Disabled was opacity 0.45 (`index.scss:24`). Lap colours were 1.04-1.07:1 from the accent, stale and recording hues. | One token set (10). |

### 15.2 Two directions

- **Direction A - Session-centred workspace.** One shell with two slots: the active recording and the open session. A sticky recorder strip outside Live, a library rail, and Export in the Analyse header. Its wireframes had invented rates, a real value shown as missing, and a "Player" badge.
- **Direction B - Task-staged console.** Three workspaces with one primary action each, numbered idle stages, table-first Sessions, a fixed bottom status line and neutral controls. Its wireframes had invented telemetry, file sizes and a recording, green at 0.0/s, and a workspace v3 migration.

### 15.3 Judge totals

| Judge | Lens | A | B |
| --- | --- | --- | --- |
| Task judge | Core loop, state honesty, no invented data, Pages | 47 | 42 |
| Build judge | Code fit, risk, keyboard, contrast, 390 px | 41 | 43 |
| Sum | | 88 | 85 |

### 15.4 Why A with B's grafts

- A won the sum of both verdicts, 88 to 85.
- From save to export, A needs one navigation step. B needs three.
- A's two slots fix the preview bug at its cause. B's Return could not restore an unsaved comparison.
- A keeps the workspace format (charts, delta and map flags) and the existing folders.
- B's strengths moved into A: the headline rule, "YOU" and "Your car", phone driver cards with Table view, the numbered stages "1 Source" and "2 Receiver", shortcuts that the user can turn off, and neutral controls.
- Not taken: the library rail in Live, because it takes width during a race. B's fixed bottom status line, because it can hide focus.

### 15.5 Reasons for the palette and layout

- **Neutral controls.** The previous accent `#83dfbc` was 1.04:1 from lap colour 1. Now borders, the focus ring, the selection bar and the cursor use the text tone. Focus or selection never looks like a lap colour.
- **Status hue only with words.** ok, warn, danger and rec always come with a glyph shape and a word. Danger and rec are close for deuteranopes, so rec marks only an active recording and has its own filled glyph.
- **Series colours away from status hues.** Blue, light cyan, magenta and lavender. No series uses green, amber, salmon or red. When laps share a colour, the next one gets the dash "8 4", then "2 3".
- **Sticky recorder surfaces.** The top bar, the recording strip and the Live capture bar stay in view, so the recording state never scrolls away. `scroll-padding-top` follows the measured sticky height, so a focused control stays visible below them. No bar is fixed at the bottom.
- **Pages leads with file analysis.** The hosted build cannot receive game UDP. Its entry page puts "Analyse a file" first, with Choose files as the primary button.
