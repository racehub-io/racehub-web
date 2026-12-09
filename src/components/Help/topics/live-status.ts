import type { HelpTopic } from "../helpTypes";

const topic: HelpTopic = {
  id: "live-status",
  title: "Live status",
  summary: "Live shows five receiver checks and the state of live updates. Each check proves one thing. A check never turns ok because another check passed.",
  localOnly: true,
  blocks: [
    {
      kind: "table",
      caption: "Receiver checks",
      head: ["Check", "What it proves", "What it does not prove"],
      rows: [
        ["Recorder reachable", "The recorder answered a status request within 5 s.", "It does not prove that a game sends packets."],
        ["Live updates connected", "The live event stream from the recorder is open.", "When it is not connected, status refreshes every 5 s. The recording on the recorder is not affected."],
        ["Port listening", "The recorder holds the UDP port for this game. During native capture, the native engine holds it.", "It does not prove that packets arrive."],
        ["Packets arriving", "Datagrams reach the port. Any datagram counts.", "It does not prove valid telemetry. Idle packets are counted, not decoded."],
        ["Valid telemetry", "While recording, the recorder decodes rows from the packets.", "It cannot be checked while idle. Checked only while recording."],
        ["Recording", "The recorder reports an active recording and its engine.", "It does not prove that rows are decoded. Valid telemetry shows that."],
      ],
    },
    {
      kind: "list",
      items: [
        "All checks pass shows only while recording, when every other check is ok.",
        "Before you record, Live shows Ready to record and the packet state. It cannot show valid telemetry yet.",
        "Decoded values appear after you start recording. Recording never starts by itself.",
        "Packet rates come from the counter changes that this browser sees over at least 1 s.",
        "No new packets for 10 s or more is a neutral state. The game can be paused or in a menu.",
        "With native F1, All packets rejected can mean that the game sends a format other than F1 24. Native capture accepts F1 24 packets only.",
        "A capture loss line shows when the native queue dropped packets before writing. Zero drops does not prove a complete capture.",
        "After Stop and save, Last recording shows the counts of that recording. Receiver now shows the packets that the recorder counted outside native capture.",
      ],
    },
    {
      kind: "table",
      caption: "Value states",
      head: ["State", "Meaning"],
      rows: [
        ["Current", "The value is 3 s old or less."],
        ["old", "Retained. No newer value arrived for more than 3 s. In the driver list, a warning triangle marks the value and the Age column says old. The focused driver shows the age of each value."],
        ["Not received", "No value for this channel arrived."],
        ["No position", "The game sent a position below 1 or not a whole number."],
        ["Metadata only", "Session or lap packets arrived, but no driving values yet."],
        ["0.0", "Zero is a value. It is not missing."],
      ],
    },
    {
      kind: "list",
      items: [
        "Ages show when this browser first saw a newer source timestamp. They are not network latency.",
        "A packet with the same timestamp does not refresh an age. New metadata never makes an old driving value look fresh.",
        "Sampled JSON merges packet families into one row. RaceHub knows when each row arrived. Measurement age is unknown for sampled rows.",
      ],
    },
    {
      kind: "list",
      items: [
        "Native capture stores every decoded row at the source rate. The live preview shows about 2 updates per second per driver and packet family.",
        "Sampled JSON stores its set rows per second per driver. Lap changes can add rows.",
        "The preview never changes the capture rate. The full recording does not depend on the browser.",
        "Open live preview in Analyse shows the latest 3,000 preview rows. It is not the recording, and it has no export.",
        "The driver list keeps at most 256 driver identities. The recording keeps all of them.",
      ],
    },
    { kind: "paragraph", text: "If many RaceHub tabs are open, live updates can fail. The recorder accepts 8 live connections." },
  ],
};

export default topic;
