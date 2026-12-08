import { moduleLinks, repoFileUrl } from "../../../app/buildInfo.ts";
import type { ModuleLink } from "../../../app/buildInfo.ts";
import { browserOnly } from "../../../runtime.ts";
import type { HelpBlock, HelpTopic } from "../helpTypes";

function moduleLink(id: ModuleLink["id"], label: string): { label: string; href: string } {
  const module = moduleLinks.find(item => item.id === id);
  return { label, href: module ? `${module.url}#readme` : repoFileUrl("docs/wiki/Modules.md") };
}

const overview: HelpBlock = {
  kind: "table",
  caption: "Sources",
  head: ["Source", "Sender", "Default UDP port", "Platform", "Acceptance"],
  rows: [
    ["F1", "The game's UDP telemetry output", "20777", "The computer that runs the game",
      "Replay checked with recorded F1 24 and F1 25 packets. Continuous live-game checks are open."],
    ["iRacing", "The RaceHub iRacing bridge (racehub-iracing-udp)", "20900", "Windows, beside iRacing",
      "Windows only. Live acceptance is open."],
    ["rFactor 2", "The RaceHub broadcaster plug-in (rfactor2-udp-broadcaster)", "20888", "Windows, inside rFactor 2",
      "Windows only. Live acceptance is open."],
  ],
};

const engines: HelpBlock = {
  kind: "table",
  caption: "Engines",
  head: ["Engine", "What it stores", "Games"],
  rows: [
    ["Native Parquet - source rate",
      "Every decoded row at the source rate, plus the original packets. The live preview shows about 2 updates per second per driver and packet family. The preview never changes the capture rate.",
      "F1 24 packets only for F1. iRacing and rFactor 2 through their bridges. Needs the racehub-rust aggregator."],
    ["Sampled JSON",
      "1 to 60 rows per second per driver. The default is 10. Lap changes can add rows. By default it stops at 500,000 rows or 128 MiB.",
      "F1 2018 to F1 25 through the F1 parser. The 2026 Season Pack layout is experimental. iRacing and rFactor 2 through their bridges."],
  ],
};

const f1Blocks: HelpBlock[] = [
  { kind: "paragraph", text: "F1: in the game, turn on UDP telemetry. Send it to the computer that runs the recorder, on port 20777 or the port set with --f1-port." },
  { kind: "list", items: [
    "Native capture accepts F1 24 packets only. Sampled JSON reads other F1 years. Only F1 24 and F1 25 have replay checks.",
    "Native Parquet has replay checks with recorded F1 24 packets. Sampled JSON has replay checks with recorded F1 24 and F1 25 packets.",
    "Sampled JSON reads F1 2018 to F1 25 packets through the F1 parser. The 2026 Season Pack layout is experimental.",
    "Your car only records your car. All drivers records every car that the game sends.",
    "Other cars' private values can be withheld by the game's telemetry setting. RaceHub shows them as Not received.",
    "In Sampled JSON, values that arrive before the participants packet can be zeros from that setting. RaceHub cannot tell them apart yet.",
  ] },
];

const iracingBlocks: HelpBlock[] = [
  { kind: "paragraph", text: "iRacing needs the RaceHub iRacing bridge on Windows. Live acceptance is open." },
  { kind: "list", items: [
    "Install Python 3.11 or 3.12 on the Windows computer that runs iRacing.",
    "Get the racehub-iracing-udp source. Install it in a virtual environment, as its README shows.",
    "Start iRacing and enter a session. Then run the bridge, and keep its terminal open.",
    "The bridge sends to 127.0.0.1:20900. Change address and port in Documents\\RaceHub\\iracing_config.json, then restart the bridge.",
    "Speed, engine rpm, gear, pedals and lap time come from your car only. Other cars do not have these values.",
    "The bridge sends no race position and no world coordinates. iRacing sessions have no track map.",
    "Lap distance comes from the lap distance fraction and the track length. Steering stays in degrees.",
    "Your car only waits until the bridge identifies your car. Use All drivers for a spectator capture.",
  ] },
  { kind: "preformatted", label: "Install and run the bridge in PowerShell, in the racehub-iracing-udp folder",
    text: "py -3.11 -m venv .venv\n.\\.venv\\Scripts\\python.exe -m pip install .\n.\\.venv\\Scripts\\python.exe -m racehub_iracing_udp.main" },
];

const rfactorBlocks: HelpBlock[] = [
  { kind: "paragraph", text: "rFactor 2 needs the RaceHub broadcaster plug-in on Windows, with telemetry and scoring on. Live acceptance is open." },
  { kind: "list", items: [
    "Build the plug-in from rfactor2-udp-broadcaster. The build needs the rFactor 2 SDK, Protobuf and the documented Visual Studio tools.",
    "This app does not include the SDK or a ready plug-in.",
    "Turn on telemetry and scoring in the plug-in. Scoring supplies driver and lap context.",
    "Set BroadcastPort to 20888. Keep BroadcastToNetwork off for capture on the same computer.",
    "Fuel is in litres for rFactor 2.",
  ] },
];

const lanBlocks: HelpBlock[] = [
  { kind: "paragraph", text: "To capture from another computer on your network, start the recorder with a UDP host. HTTP control stays on loopback." },
  { kind: "preformatted", label: "Receive UDP on every network interface", text: "npm start -- --udp-host 0.0.0.0" },
  { kind: "list", items: [
    "For F1 and the iRacing bridge, send to the LAN address of the recorder computer.",
    "The rFactor 2 broadcaster uses its BroadcastToNetwork setting for a LAN broadcast.",
    "Keep UDP ports on your private network.",
    "Change a port with --f1-port, --iracing-port or --rfactor2-port when the recorder starts.",
  ] },
];

const links: HelpBlock = {
  kind: "links",
  items: [
    moduleLink("racehub-rust", "racehub-rust - native capture"),
    moduleLink("f1-telemetry-client", "f1-telemetry-client - F1 parser for Sampled JSON"),
    moduleLink("racehub-iracing-udp", "racehub-iracing-udp - iRacing bridge"),
    moduleLink("rfactor2-udp-broadcaster", "rfactor2-udp-broadcaster - rFactor 2 plug-in"),
    { label: "Capture and recovery guide", href: repoFileUrl("docs/wiki/Capture-and-Recovery.md") },
  ],
};

const pagesLead: HelpBlock = {
  kind: "paragraph",
  text: "This hosted version cannot receive UDP. Use the local app to record from these sources. You can import their saved files here.",
};

export function sourcesTopic(pagesBuild: boolean): HelpTopic {
  return {
    id: "sources",
    title: "Sources",
    summary: "Each game sends telemetry in its own way. Each source and engine has its own limits.",
    blocks: [
      ...(pagesBuild ? [pagesLead] : []),
      overview, engines, ...f1Blocks, ...iracingBlocks, ...rfactorBlocks, ...lanBlocks, links,
    ],
  };
}

const topic: HelpTopic = sourcesTopic(browserOnly);

export default topic;
