# Product direction

Date: 17 October 2026.
Status: local live-first implementation with actual F1 replay checks. Live-game acceptance remains open.

RaceHub is a local workspace for live racing telemetry and recorded analysis.
Connect a simulator, check the receiver, record, and monitor actual drivers and channels.
Stop and save the recording. Then compare laps and inspect a section in detail.
Keep live observation and durable recording separate.

The user chose live recording and race monitoring as the lead workflow.
This direct preference changes the product priority.
It is not a user-study result or proof that the new interface has passed acceptance.

## Keep the foundation

- Keep F1, iRacing, and rFactor 2 in one analysis application.
- Keep native Rust capture, original packet archives, and Parquet storage.
- Keep source times, units, participant identity, and missing measurements intact.
- Keep local use without an account. Keep private self-hosting optional.
- Keep the Pages build useful for file analysis without a collector.
- Keep reusable modules, including the F1 Node.js client, separate from the web interface.

The project terms belong in Help, About, the README, and the wiki.
The working header should show navigation and the active session.
It should not repeat a licence or access message above every chart.

## Organize the work

Lead the local application with **Live**.
Use it to configure the source, check receiver health, start recording, and monitor actual telemetry.
Use **Sessions** to import, find, and export saved recordings.
Use **Analyse** for detailed lap comparison and selected-channel review.
Pages keeps Sessions first because it has no UDP receiver or collector API.
The Node service listens for UDP datagrams before recording starts.
Port and arrival status can help check the source configuration.
Decoded channel monitoring currently requires recording.
Observed traffic alone does not establish valid telemetry or active capture.
Keep a recording active when the user changes workspace views.
Do not replace an unrelated analysis when a background recording is saved.

Start recorded analysis with Speed as the only default channel chart.
Let the user add channels or choose a small task preset.
Keep delta and the recorded track path optional.
Do not reserve screen space for unavailable maps or compulsory charts.

## Live observation rules

Show only drivers, channels, positions, and session facts received from the source.
Keep missing positions, race gaps, and other unavailable facts unknown.
Do not invent a leaderboard or infer race order from a partial stream.
Keep a retained channel value attached to its own source and arrival time.
An overall recent packet does not make every cached channel fresh.
Show stale or unavailable state at the affected channel.

The live display is a bounded preview.
It does not set the stored frequency or replace raw archives and Parquet files.
Transient preview samples are not an original-recording export.
Metadata-only packets must show a waiting state instead of an empty driving chart.
The cockpit and sparse native-preview path have local actual-F1 replay checks.
Those results establish only the checked cases.
Read [Live revision validation](LIVE-VALIDATION.md) for the browser, test, and production-build evidence.

## What makes the tool useful

Detailed review needs a path from a source measurement to an inspection that can be repeated.
RaceHub retains original files and uses a common lap model for recorded channels.
It can compare elapsed time over shared distance and export the supporting rows.
Source code and documented units make those operations open to inspection.

These properties support serious driver and engineering review.
They do not establish certified timing, measurement accuracy, or an automatic cause for a lap difference.
Real live sessions remain required for F1, iRacing, and rFactor 2.
Live Windows iRacing and rFactor 2 acceptance remains open.
Complete-lap finish accuracy and sustained varied-data capture still need their own evidence.

## Plan and evidence

- [Research](RESEARCH.md) records official-document evidence and its limits.
- [Product specification](PRODUCT-SPEC.md) separates this revision from proposed features.
- [Roadmap](ROADMAP.md) gives phases and acceptance gates.
- [Live revision validation](LIVE-VALIDATION.md) records the local results and open checks.
- [Project wiki](../wiki/Home.md) explains modules, capture, data, and validation.

No user interviews or competitor application tests were performed for this direction.
The next design check must use actual recordings and observed review tasks.
