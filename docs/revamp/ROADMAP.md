# Roadmap

Date: 17 October 2026.
Status: phased plan. Later phases are proposals.
This document does not claim that all acceptance criteria have passed.

[Direction](DIRECTION.md) | [Research](RESEARCH.md) | [Specification](PRODUCT-SPEC.md)

## P0 - Live recording and monitoring

The user chose live recording and race monitoring as the lead workflow.
The focused recorded-analysis interface remains part of this scope.
The new live controls and preview handling have a [local validation record](LIVE-VALIDATION.md).
It covers actual F1 replay, browser tasks, production builds, and static Pages isolation.

- Lead the local application with Live. Keep Pages file-analysis-first.
- Check the loop: connect the source, check receiver health, record, monitor, stop, save, and analyse.
- Distinguish service availability, bound ports, idle datagrams, decoded telemetry, and active recording. Confirm the selected-port handoff from Node to native capture.
- Check actual driver identity, available numeric channels, source times, arrival age, stale state, and unavailable state.
- Keep metadata-only batches in a waiting state. Preserve useful driving families in the native preview.
- Keep transient monitor retention separate from full-rate storage and exports.
- Do not generate race gaps, ranks, missing positions, or coaching conclusions.
- Run actual live-session checks for F1, iRacing, and rFactor 2. Keep unrun Windows checks open.
- Check channel add, replace, remove, collapse, focus, reorder, and presets.
- Check shared cursor, range, units, gaps, and original export bytes.
- Check version 2 preferences without removing old keys or library data.
- Check background capture and preservation of an unrelated analysis.
- Check that Analysis charts unmount in Sessions and Live while the library and recorder remain active.
- Check single-lap range entry, clearing unavailable saved charts, live-preview navigation, and complete-first lap-time order.
- Check keyboard use, narrow screens, and Pages API isolation.
- Record build, tests, browser checks, CI, and deployed revision as separate results.

The `verify` command builds Pages before the local app, so its final output supports `npm start`.
Actual-recording checks use the separate `verify:recordings` command with required local inputs.

Exit gate: the [P0 task criteria](PRODUCT-SPEC.md#p0-acceptance-criteria) pass on actual data.
Separate local/replay readiness from live-game acceptance when reporting progress.
The earlier focused-workspace results remain separate.
The new actual-packet checks close only their stated local cases.
Live Windows and continuous game-session checks remain open.
An observed review with drivers or engineers must inform the next interface iteration.
No completed user study is claimed for this revision.

## P1 - Repeatable review

These features are proposed. They are not part of the current implementation.

| Work | Acceptance gate |
| --- | --- |
| Shared selected-row index | Visible charts reuse validated row selection and channel metadata. Sparse-family and source-time behaviour remains unchanged. Compare the same workload before and after. |
| Saved analysis views | Restore reference, selected laps, channels, axis, and range against the same source files. Report missing or changed sources before review. |
| User-defined sections | Save exact distance bounds with known track-layout context. Mark them as user-defined. Do not invent official corner names. |
| Direct Parquet comparison | Read selected laps from separate compatible recordings under the existing memory limits. Keep source identities separate. |
| Channel inspector | Show unit, source, timing, and availability from supported metadata. Unknown remains unknown. |
| Portable review settings | Version and validate the file. Reopen the same evidence with original recordings. Include private data only through an explicit export choice. |
| Lap and run context | Preserve known conditions and user notes separately from measurements. Do not label unknown conditions as matched. |
| Quality model | Define missing, invalid, stale, partial, and unknown where the source supports them. Validate each state with actual inputs. |

Keep original source files available.
Hashes can check byte identity after transfer.
They do not prove source accuracy or authenticity.

## P2 - Accepted capture and engineering tools

These gates remain separate from visual design.

| Work | Acceptance gate |
| --- | --- |
| Broader live acceptance | Extend the initial three-game checks across session states, bridge versions, driver counts, reconnects, and representative Windows systems. |
| Complete-lap finish | Compare recorded start and next-lap evidence with independent source timing. Include interrupted and invalid laps. |
| Sustained capture | Use varied live payloads, useful session length, representative drivers, disk pressure, shutdown, and recovery. |
| Additional native F1 years | Add actual licensed packet coverage and verify decode, capture, storage, import, and analysis together. |
| Derived channels and section summaries | Review formula, unit, timing, coverage, and missing-data rules. Check values independently. Keep derived results distinct from source measurements. |
| Additional engineering views | Add scatter, tyre, fuel, or suspension views only when recorded channels and observed tasks justify them. |

Parser-only benchmarks and short loopback replays do not close these gates.
Do not claim a complete native capture speed advantage from the direct parser result.

## Proposed performance budgets

These are targets for investigation, not measured RaceHub results.
Do not publish them as achieved product performance.

| Operation | Proposed target |
| --- | --- |
| Live status response | Display newly received preview values within 500 ms at p95 after browser receipt. This excludes source, network, and native preview interval delay. |
| Discrete control response | Visible feedback within 200 ms at p95 on a named desktop reference system. |
| Loaded cursor and range review | Frame work within 33 ms at p95 for two laps and four visible channels on that system. |
| Selected-lap read | First useful chart within 2 s for a documented 100,000-row actual-data selection. |
| Long import or export | Visible progress and usable cancellation without a partial saved session. |

Record source bytes, selected rows, channel count, browser build, operating system, CPU, memory, and storage.
Report cold and warm runs separately.
Report p50, p95, and worst observed values.
Measure selected-data size and browser memory separately.
The existing 64 MiB selected-data limit is not a browser heap guarantee.

The 200 ms value follows the response scale in [web.dev INP guidance](https://web.dev/articles/optimize-inp).
This lab task budget is not a measured field INP claim.
Use reproducible local traces first.
Do not require usage analytics or private telemetry uploads.

## Sequence

1. Validate the live-first lead loop and keep the three-game acceptance state explicit.
2. Review actual monitoring tasks and measure preview timing, repeated chart work, and memory costs.
3. Add shared indexing and repeatable recorded-review features in small changes.
4. Broaden live capture, sustained storage, and timing acceptance with recorded evidence.
5. Add engineering views only when their data and task gates pass.

Set dates after the work is measured.
Keep source changes, local checks, CI, deployment, and observed use as separate states.
Keep free local use and optional private self-hosting throughout these phases.
