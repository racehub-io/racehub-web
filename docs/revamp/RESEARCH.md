# Workflow research

Date: 17 October 2026.
Method: current-source inspection and review of official product documentation.
No competitor application was installed or operated.
No user interviews, usage study, or comparative performance test ran.

[Direction](DIRECTION.md) | [Specification](PRODUCT-SPEC.md) | [Roadmap](ROADMAP.md)

## Problem evidence

The user reported that all charts appeared at once.
The user also rejected the repeated open-source banner in the working view.
The user then chose live recording and race monitoring as the lead workflow.
That direct answer changes the priority of the local application.
The initial recorded-analysis review remains useful after capture.

The source before this revision confirms the display problem.
`config.tsx` defined delta and six channel charts as a fixed panel set.
`Canvas.tsx` rendered that full set and required saved layouts to contain every panel.
Channel selection lived inside each chart.
Move and resize controls could not remove a chart.
The header repeated the project's access and licence message.

The web baseline used for the audit was `d8a5eb44cb0d29611ddf1443383b570beeba89db`.
These findings describe that baseline, not the revised interface.

## Official documentation

The final column contains a RaceHub design inference.
It is not a claim that RaceHub has each external product's features.

| Source | Documented pattern | RaceHub implication |
| --- | --- | --- |
| [ATLAS introduction](https://docs.atlas.mclarenapplied.com/introduction/) and [live session loading](https://docs.atlas.mclarenapplied.com/key-functionality/analyse/viewer/handling-data/sessions/loading-sessions/) | Capture, live data movement, and analysis have distinct phases. Session loading depends on recorder configuration and can wait for a trigger. | Lead locally with source and receiver state. Distinguish waiting, active recording, live observation, and saved-data analysis. |
| [MoTeC i2](https://www.motec.com.au/products/I2) | Configurable workbooks, worksheets, channel displays, and time variance. | Use focused views and explicit channel selection. Keep lap delta close to the review task. |
| [ATLAS quick start](https://docs.atlas.mclarenapplied.com/key-functionality/analyse/viewer/quick-start/) | Load sessions, then add displays and parameters to a workbook. | Let the user choose data before mounting analysis charts. |
| [ATLAS display essentials](https://docs.atlas.mclarenapplied.com/key-functionality/analyse/viewer/displays/essentials/) | Search parameters, add or remove displays, and save display choices. Its performance guidance recommends closing unused displays. | Provide channel search and panel controls. Unmount closed or collapsed chart content. |
| [ATLAS waveform guide](https://docs.atlas.mclarenapplied.com/key-functionality/analyse/viewer/displays/waveform/) | Time or distance views, reference cursors, and selected ranges. | Keep axis, reference, cursor, and range explicit. |
| [ATLAS parameter configuration](https://atlas.motionapplied.com/key-functionality/integrate/rta/introduction/configuration/) | Parameters have descriptions, units, formats, and expected ranges. | Keep channel meaning and timing separate from display style. |
| [Garage 61 lap filtering](https://garage61.net/docs/usage/filtering) | Filters cover lap state and recorded session conditions. | Help the user select comparable laps. Do not invent missing conditions. |
| [Track Titan analysis tutorial](https://www.tracktitan.io/post/how-to-analyse-telemetry-for-sim-racing) | Session and reference selection lead into a section review using related telemetry. | Move from an overview to one driving question. A lap difference alone does not establish its cause. |
| [AiM RaceStudio 3 analysis](https://www.aim-sportline.com/docs/racestudio3/manual/html/analysis.html) | A session library, selectable channels, reference laps, shared cursors, and saved task layouts. | Separate session management from a focused analysis view. |

The MoTeC page exceeded the fetch response limit.
Its official indexed text supplied the recorded evidence.
The Garage 61 page required JavaScript in the direct response.
Its official indexed documentation supplied the filtering evidence.
The Track Titan tutorial establishes a documented workflow, not a current screen-by-screen audit.

## Design choices from the evidence

1. Lead the local application with Live: connect, check the receiver, record, and monitor actual telemetry.
2. Keep Pages file-analysis-first. It cannot receive game UDP.
3. Separate Live, Sessions, and Analyse without stopping an active recording during navigation.
4. Distinguish service availability, a bound port, observed datagrams, decoded channel freshness, and durable storage. Node listens before recording; decoded monitoring requires recording.
5. Keep saved-data analysis focused. Start with Speed and add recorded channels through search or task presets.
6. Preserve panel controls, explicit reference selection, and maps based on actual coordinates.
7. Keep source data, transient preview, and workspace preferences separate.
8. Keep project terms in documentation and Help.

These choices address the reported problem.
They still need observed tasks with drivers and engineers.
The documents do not establish feature parity or live acceptance.
The user selected the local lead workflow. Its interface still needs actual-task review.

## Questions to validate

- Can a user configure the game, bridge, and receiver without confusing service availability, idle datagrams, valid decoded telemetry, and active capture?
- Can the user distinguish a stale channel from a fresh packet in another family?
- Does a metadata-only preview show a useful waiting state?
- Can the user monitor a real driver and verify that values belong to that driver?
- Does the user understand that preview rate and storage rate are different?
- Can the user stop, save, and open the durable result without replacing another analysis unexpectedly?
- Can a user import a recording and identify the reference without help?
- Can the user add a channel, confirm its unit, and remove an unused chart?
- Does collapse preserve channel choice and stop chart work?
- Can the user inspect one section without losing the selected laps?
- Can a user distinguish an incomplete lap from an invalid lap?
- Can recording continue while the user inspects another session?
- Can the user export the evidence and reopen the same source files?
- Does a narrow screen keep the task usable without a wall of empty charts?

Use actual telemetry with permission.
Record observed task failures and comments before making further layout decisions.
Do not report the proposed study as completed research.

No evidence here establishes that iRacing disk-only channels are available in its live SDK stream.
The bridge's actual live protocol defines the available channels.
All three simulator paths need real live-session checks. Windows bridge acceptance remains open.

## Browser constraints

Browser storage has quotas and eviction rules.
Keep useful storage errors and an independent-file export workflow.
[Source: MDN storage quotas](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria).

Web performance guidance uses 200 ms as the good INP threshold.
The roadmap uses a similar scale for a proposed lab response budget.
It does not claim a measured RaceHub field result.
[Source: web.dev INP](https://web.dev/articles/optimize-inp).
