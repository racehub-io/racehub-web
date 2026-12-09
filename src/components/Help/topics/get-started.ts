import { repoFileUrl } from "../../../app/buildInfo.ts";
import { browserOnly } from "../../../runtime.ts";
import type { HelpBlock, HelpTopic } from "../helpTypes";

const setupGuide = { label: "Setup guide in the README", href: `${repoFileUrl("README.md")}#quick-start` };

const localBlocks: HelpBlock[] = [
  { kind: "paragraph", text: "The local app records from a game and analyses files. It needs no account and no cloud service." },
  { kind: "preformatted", label: "Start the recorder in the racehub-web folder", text: "npm ci --ignore-scripts\nnpm run build\nnpm start" },
  { kind: "list", items: [
    "Keep the terminal open while you use the app.",
    "Open http://127.0.0.1:8081 in your browser. The recorder sets this port with --port.",
    "Open Live. Choose the game, the engine and the drivers.",
    "Set the game or its bridge to send UDP to the port that Live shows. Help > Sources gives the setup for each game.",
    "Read the receiver checks. Packets arriving proves only that datagrams reach the port.",
    "Select Start recording. Recording never starts by itself. Decoded values appear after you start recording.",
    "Watch the drivers and the checks. The recording continues when you open Sessions, Analyse or Help.",
    "Select Stop and save. Sessions lists the saved recording. An open analysis does not change.",
    "Select Open in Analyse, or open the session from Sessions. Select laps. Speed is the first chart.",
    "Use Export in Sessions or Analyse to save a copy.",
  ] },
  { kind: "paragraph", text: "Native Parquet needs the racehub-rust aggregator. Build it beside the racehub-web folder, then restart the recorder." },
  { kind: "preformatted", label: "Build the native engine in the racehub-rust folder", text: "cargo build --release --locked -p aggregator" },
  { kind: "paragraph", text: "Without the native engine, use Sampled JSON. Help > Sources explains both engines." },
  { kind: "links", items: [setupGuide] },
];

const pagesBlocks: HelpBlock[] = [
  { kind: "paragraph", text: "This hosted version analyses files. It cannot receive UDP or record. Use the local app to record." },
  { kind: "list", items: [
    "Open Sessions and select Import files.",
    "For a native recording, select every Parquet part of that one recording together.",
    "Select the session, then select Open in Analyse.",
    "Select laps. Speed is the first chart.",
    "Use Export in Sessions or Analyse to save a copy.",
  ] },
  { kind: "paragraph", text: "Imported files stay in this browser. This hosted site has its own library. A local app has a separate library." },
  { kind: "paragraph", text: "To record from a game, get the source from the setup guide. Then run these commands in the racehub-web folder." },
  { kind: "preformatted", label: "Start the local app", text: "npm ci --ignore-scripts\nnpm run build\nnpm start" },
  { kind: "links", items: [setupGuide] },
];

export function getStartedTopic(pagesBuild: boolean): HelpTopic {
  return {
    id: "get-started",
    title: "Get started",
    summary: pagesBuild ? "Import a file, analyse its laps and export a copy." : "Record a session from a game, then analyse it.",
    blocks: pagesBuild ? pagesBlocks : localBlocks,
  };
}

const topic: HelpTopic = getStartedTopic(browserOnly);

export default topic;
