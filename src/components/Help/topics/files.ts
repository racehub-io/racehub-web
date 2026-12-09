import { repoFileUrl } from "../../../app/buildInfo.ts";
import { rawPacketAction } from "../../../library/importChecks.ts";
import { browserOnly } from "../../../runtime.ts";
import type { HelpBlock, HelpTopic } from "../helpTypes";

const readers: HelpBlock = {
  kind: "table",
  caption: "Files that RaceHub reads",
  head: ["Format", "File names", "Notes"],
  rows: [
    ["RaceHub JSON", ".json", "The portable session document, version 1. Row JSON also works."],
    ["NDJSON or JSONL", ".ndjson, .jsonl", "One JSON object per line."],
    ["CSV", ".csv", "Commas between fields. The first row holds unique column names."],
    ["Gzip of these", ".gz, .csv.gz", "Gzip of JSON, NDJSON or CSV. A gzip CSV file name must end in .csv.gz. The browser must support gzip decompression."],
    ["JSON in a .rhc file", ".rhc", "Only when the file contains JSON text. Binary .rhc archives are rejected."],
    ["Parquet", ".parquet, .pq", "RaceHub native parts, flat RaceHub Parquet and legacy Python F1 Parquet."],
    ["Python collector JSON", ".json", "Column and channel-series JSON from the earlier Python collector."],
  ],
};

function readerNotes(pagesBuild: boolean): HelpBlock {
  return {
    kind: "list",
    items: [
      "Import JSON, NDJSON and CSV files one at a time. Select every Parquet part of one recording together.",
      "A file without a game field needs the game choice in Import files. When the file names its game, RaceHub uses that game.",
      "Throttle and brake must use a 0 to 1 scale. Values from 0 to 100 need conversion before import.",
      `Raw F1 UDP packet files are not telemetry rows. ${rawPacketAction(pagesBuild)}`,
      "The Python gzip packet archive and the Rust F1TEL archive are binary formats. Convert them with the matching recorder tools first.",
      "Legacy Parquet with unverified speed or control units is rejected. RaceHub does not guess units.",
    ],
  };
}

const limits: HelpBlock = {
  kind: "table",
  caption: "Limits",
  head: ["What", "Limit"],
  rows: [
    ["JSON, NDJSON or CSV file", "128 MiB, also after gzip expansion"],
    ["Rows in one text import", "500,000"],
    ["Parquet parts in one import", "1 to 10,000"],
    ["Parquet parts in one recorder recording", "4,096"],
    ["One selected Parquet view", "500,000 rows and 64 MiB"],
    ["One Parquet row group", "131,072 rows and 32 MiB for the columns read"],
    ["Lap segments in one recording", "100,000"],
    ["Driver identities in one Parquet recording", "256"],
  ],
};

const multipart: HelpBlock = {
  kind: "list",
  items: [
    "Native capture writes parts named part-000001.parquet, part-000002.parquet and so on.",
    "Select every part of one recording in the same import. RaceHub sorts the parts by file name.",
    "RaceHub checks the recording ID and the game in each part header when present. Parts from different recordings or games are rejected.",
    "Two selected files with the same name block the import.",
    "A gap in the part numbers and a same-size copy such as part-000002 (1).parquet show a warning.",
    "A non-Parquet file in a Parquet selection blocks the import.",
    "RaceHub cannot prove that every part is present. Legacy parts without identity metadata cannot prove a common origin.",
  ],
};

const localStorageRows: string[][] = [
  ["On recorder disk", "Native recording added from the recorder", "The Parquet files stay in the recorder data folder. This browser keeps an index. The recorder must run to read laps."],
  ["Browser copy", "Imported Parquet", "This browser stores a copy of the Parquet files. Your original files are unchanged."],
  ["Browser copy", "Imported JSON, NDJSON, CSV or gzip", "This browser stores a normalized copy. It is not the original file."],
  ["Browser copy", "Sampled JSON recording", "This browser stores a normalized copy. The recorder keeps the original files in its data folder."],
  ["Browser copy", "Saved comparison", "A combined copy of the compared recordings."],
];

function storageBlocks(pagesBuild: boolean): HelpBlock[] {
  const rows = pagesBuild ? localStorageRows.filter(row => row[0] === "Browser copy" && row[1] !== "Sampled JSON recording") : localStorageRows;
  const table: HelpBlock = { kind: "table", caption: "Browser copy and original files", head: ["Label", "Entry", "What is stored"], rows };
  const notes = pagesBuild
    ? [
      "The library of this hosted site lives in this browser only. A local app has a separate library.",
      "This hosted site cannot read files on a local recorder. Import the original Parquet files here.",
      "Remove from this browser deletes only the browser entry. Your original files are not changed.",
    ]
    : [
      "The library lives in this browser, for this site address. Another address or browser has a separate library.",
      "Remove from this browser deletes only the browser entry. It never deletes recorder files on disk.",
      "Add from recorder adds recorder sessions that this browser does not have yet.",
      "The default recorder data folder is Documents/RaceHub/sessions in your user folder.",
    ];
  return [table, { kind: "list", items: notes }];
}

const exports: HelpBlock = {
  kind: "table",
  caption: "Export",
  head: ["Menu item", "What you get"],
  rows: [
    ["Original Parquet parts - unchanged bytes", "The original part files of a Parquet session. The recorder's session.json and raw packet archive are not included. For several parts, the browser can ask to allow several downloads."],
    ["Selected laps as JSON - converted rows", "The rows of the selected laps of a Parquet session, as RaceHub JSON. Select laps in Analyse first."],
    ["Selected laps as CSV - converted rows", "The same selected rows as CSV."],
    ["RaceHub JSON - normalized copy", "The browser copy of a JSON-stored session. It is not the original file."],
    ["CSV - normalized copy", "The rows of the browser copy as CSV."],
    ["RaceHub JSON - combined normalized copy", "An unsaved comparison as one JSON document. CSV - combined normalized copy gives its rows as CSV."],
  ],
};

function exportNotes(pagesBuild: boolean): HelpBlock {
  return {
    kind: "list",
    items: [
      ...(pagesBuild ? [] : ["The live preview is not saved. Export the saved recording instead."]),
      "Chart display reduction never changes an export.",
      "CSV exports keep spreadsheet formula text inert.",
      "No export is a complete raw packet archive. Keep the recorder folder for that.",
    ],
  };
}

export function filesTopic(pagesBuild: boolean): HelpTopic {
  return {
    id: "files",
    title: "Files and formats",
    summary: "What RaceHub can import, where it keeps the data and what each export contains.",
    blocks: [
      readers, readerNotes(pagesBuild), limits,
      { kind: "paragraph", text: "Multipart Parquet: one recording can have several parts." },
      multipart,
      ...storageBlocks(pagesBuild),
      exports, exportNotes(pagesBuild),
      { kind: "links", items: [{ label: "Data and units guide", href: repoFileUrl("docs/wiki/Data-and-Units.md") }] },
    ],
  };
}

const topic: HelpTopic = filesTopic(browserOnly);

export default topic;
