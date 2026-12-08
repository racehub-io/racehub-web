import { useEffect, useState } from "react";
import { helpTopicIds } from "../../app/routes";
import type { HelpTopicId } from "../../app/routes";
import { browserOnly } from "../../runtime";
import type { HelpTopic } from "./helpTypes";

const topicModules = import.meta.glob<{ default?: HelpTopic }>("./topics/*.ts");

export const topicUnavailableText = "This help topic is not available in this build.";
export const topicErrorText = "This help topic could not load.";

const localOnlyTopicIds: ReadonlySet<HelpTopicId> = new Set(["live-status"]);

export const buildTopicIds: readonly HelpTopicId[] = helpTopicIds.filter(id => !browserOnly || !localOnlyTopicIds.has(id));

export const helpTopicTitles: Readonly<Record<HelpTopicId, string>> = {
  "get-started": "Get started",
  "sources": "Sources",
  "files": "Files and formats",
  "data-units": "Data and units",
  "live-status": "Live status",
  "keyboard": "Keyboard",
  "troubleshooting": "Troubleshooting",
  "about": "About",
};

function isTopic(value: HelpTopic | undefined, id: HelpTopicId): value is HelpTopic {
  return Boolean(value && value.id === id && typeof value.title === "string" && Array.isArray(value.blocks));
}

export function topicForBuild(topic: HelpTopic, pagesBuild: boolean): boolean {
  return pagesBuild ? !topic.localOnly : !topic.pagesOnly;
}

export async function loadTopic(id: HelpTopicId): Promise<HelpTopic | undefined> {
  const load = topicModules[`./topics/${id}.ts`];
  if (!load) return undefined;
  const topic = (await load()).default;
  return isTopic(topic, id) && topicForBuild(topic, browserOnly) ? topic : undefined;
}

export type HelpTopicState =
  | { status: "loading"; id: HelpTopicId }
  | { status: "ready"; id: HelpTopicId; topic: HelpTopic }
  | { status: "missing"; id: HelpTopicId }
  | { status: "error"; id: HelpTopicId };

export function useHelpTopic(id: HelpTopicId): { state: HelpTopicState; retry(): void } {
  const [state, setState] = useState<HelpTopicState>({ status: "loading", id });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setState({ status: "loading", id });
    loadTopic(id).then(
      topic => { if (active) setState(topic ? { status: "ready", id, topic } : { status: "missing", id }); },
      () => { if (active) setState({ status: "error", id }); });
    return () => { active = false; };
  }, [id, attempt]);
  const current: HelpTopicState = state.id === id ? state : { status: "loading", id };
  return { state: current, retry: () => setAttempt(value => value + 1) };
}
