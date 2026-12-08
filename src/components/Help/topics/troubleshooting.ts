import { repoFileUrl } from "../../../app/buildInfo.ts";
import { browserOnly } from "../../../runtime.ts";
import type { HelpTopic } from "../helpTypes";
import { rawPacketAction } from "../../../library/importChecks.ts";

const recorderRows: string[][] = [
  ["Recorder not reachable", "Start it with npm start in the racehub-web folder. Keep the terminal open. Then select Retry now."],
  ["The recorder is shutting down", "Wait for the process to end. Then start it again with npm start."],
  ["Port is not bound", "Another program can hold the UDP port. Close it, or restart the recorder with --f1-port, --iracing-port or --rfactor2-port. Do not run two recorders on one port."],
  ["No packets yet", "Check the game's UDP output, the destination address and the port. For iRacing and rFactor 2, check that the bridge or plug-in runs."],
  ["All packets rejected", "Native capture accepts packets from F1 24 only. For another F1 game, stop and use Sampled JSON."],
  ["Waiting for your car", "Your car only drops rows until the game names your car. Enter a session, or use All drivers."],
  ["Metadata only so far", "Session and lap packets arrived. Driving values appear when the game sends them."],
  ["Native engine not found", "Build the racehub-rust aggregator, then restart the recorder. Set RACEHUB_NATIVE_BINARY if the build is in another folder."],
  ["Live updates not connected", "If many RaceHub tabs are open, live updates can fail. The recorder accepts 8 live connections. Close other tabs."],
  ["The recorder files for this session are missing", "Start the recorder that saved the session, and restore its files at the saved place."],
];

const fileRows = (pagesBuild: boolean): string[][] => [
  ["This file holds raw F1 UDP packets", `The browser reads decoded telemetry only. ${rawPacketAction(pagesBuild)}`],
  ["This file holds raw packets from the recorder", "The browser reads decoded telemetry only. Import the Parquet parts of this recording instead."],
  ["This file is not UTF-8 text", "Save the file as UTF-8 text, then import it again."],
  ["The Parquet parts do not belong to the same recording and game", "Select the parts of one recording only."],
  ["Select fewer laps", "One selected Parquet view holds at most 500,000 rows and 64 MiB. Select fewer laps. The original files stay unchanged."],
  ["Browser storage is full", "Export a session. Remove it with Remove from this browser in Sessions. Then retry. The input file is unchanged."],
  ["The library looks empty", "Each site address has its own library. Use the same address as before, or import your exports."],
  ["This browser cannot open gzip files", "Decompress the file first, then import it."],
];

export function troubleshootingTopic(pagesBuild: boolean): HelpTopic {
  const rows = pagesBuild ? fileRows(true) : [...recorderRows, ...fileRows(false)];
  return {
    id: "troubleshooting",
    title: "Troubleshooting",
    summary: "Find the message that you see, then try the action next to it.",
    blocks: [
      { kind: "table", caption: "Messages and actions", head: ["Message or problem", "What to do"], rows },
      { kind: "paragraph", text: "For a bug report, give the app version, the operating system, the game, the engine and the steps. Attach a recording only when you have permission to share it." },
      { kind: "links", items: [{ label: "Troubleshooting guide", href: repoFileUrl("docs/wiki/Troubleshooting.md") }] },
    ],
  };
}

const topic: HelpTopic = troubleshootingTopic(browserOnly);

export default topic;
