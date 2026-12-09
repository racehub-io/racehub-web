import type { HelpTopicId } from "../../app/routes";

export type { HelpTopicId };

export type HelpBlock =
  | { kind: "paragraph"; text: string } | { kind: "list"; items: string[] }
  | { kind: "table"; caption: string; head: string[]; rows: string[][] }
  | { kind: "links"; items: Array<{ label: string; href: string }> }
  | { kind: "preformatted"; label: string; text: string }
  | { kind: "shortcut-settings" };

export interface HelpTopic { id: HelpTopicId; title: string; summary: string; blocks: HelpBlock[]; localOnly?: boolean; pagesOnly?: boolean }
