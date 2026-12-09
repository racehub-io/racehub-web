import { useEffect, useRef } from "react";
import { useHistory } from "react-router-dom";
import { browserOnly } from "../runtime";
import { hasEscapeLayer } from "../components/ui";
import { openHelp } from "./help";
import { AppRoute, parseRoute, routePath } from "./routes";
import { FocusTarget, ShortcutAction, idleSequence, isTextEntry, nextShortcut, shortcutSetting } from "./shortcuts";

type History = ReturnType<typeof useHistory>;

const searchSelector = "[data-shortcut-search]";

function focusTarget(target: EventTarget | null): FocusTarget | undefined {
  if (!(target instanceof HTMLElement)) return undefined;
  return {
    tagName: target.tagName,
    type: target instanceof HTMLInputElement ? target.type : undefined,
    isContentEditable: target.isContentEditable,
    role: target.getAttribute("role"),
  };
}

function goTo(history: History, route: AppRoute): boolean {
  const current = parseRoute(history.location.pathname, history.location.search);
  if (current?.name !== route.name) history.push(routePath(route));
  return true;
}

function focusSearch(): boolean {
  const field = Array.from(document.querySelectorAll<HTMLElement>(searchSelector))
    .find(element => element.getClientRects().length > 0 && !element.matches(":disabled"));
  field?.focus();
  return Boolean(field);
}

function runShortcut(action: ShortcutAction, history: History): boolean {
  switch (action) {
    case "go-live":
      return !browserOnly && goTo(history, { name: "live" });
    case "go-sessions":
      return goTo(history, { name: "sessions" });
    case "go-analyse":
      return goTo(history, { name: "analyse" });
    case "open-help":
      openHelp();
      return true;
    case "focus-search":
      return focusSearch();
  }
}

function useShortcutKeys(history: History) {
  const sequence = useRef(idleSequence);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || hasEscapeLayer()) {
        sequence.current = idleSequence;
        return;
      }
      const step = nextShortcut(sequence.current, {
        key: event.key,
        now: Date.now(),
        enabled: shortcutSetting(),
        textEntry: isTextEntry(focusTarget(event.target)),
        modifier: event.ctrlKey || event.metaKey || event.altKey,
        repeat: event.repeat,
      });
      sequence.current = step.sequence;
      if (step.action && runShortcut(step.action, history)) event.preventDefault();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [history]);
}

export function ShortcutHandler() {
  useShortcutKeys(useHistory());
  return null;
}
