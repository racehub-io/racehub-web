export type HelpTopicId = "get-started" | "sources" | "files" | "data-units" | "live-status" | "keyboard" | "troubleshooting" | "about";

export const helpTopicIds: readonly HelpTopicId[] = [
  "get-started", "sources", "files", "data-units", "live-status", "keyboard", "troubleshooting", "about",
];

export type AppRoute =
  | { name: "entry" } | { name: "live" }
  | { name: "sessions"; sessionId?: string }
  | { name: "analyse"; sessionId?: string; preview?: "live"; comparison?: "unsaved" }
  | { name: "help"; topic?: HelpTopicId };

export interface TitleContext { recording: boolean; trackName?: string }

const appName = "RaceHub";

export const routePatterns = {
  entry: "/",
  live: "/live",
  sessions: ["/sessions", "/sessions/:id"],
  analyse: ["/analyse", "/analyse/:id"],
  help: ["/help", `/help/:topic(${helpTopicIds.join("|")})`],
} as const;

export function isHelpTopicId(value: string): value is HelpTopicId {
  return (helpTopicIds as readonly string[]).includes(value);
}

export function decodeRouteSegment(segment: string | undefined): string | undefined {
  if (!segment) return undefined;
  try {
    return decodeURIComponent(segment) || undefined;
  } catch {
    return segment;
  }
}

export function routePath(route: AppRoute): string {
  switch (route.name) {
    case "entry":
      return "/";
    case "live":
      return "/live";
    case "sessions":
      return route.sessionId ? `/sessions/${encodeURIComponent(route.sessionId)}` : "/sessions";
    case "analyse":
      if (route.sessionId) return `/analyse/${encodeURIComponent(route.sessionId)}`;
      if (route.preview === "live") return "/analyse?preview=live";
      if (route.comparison === "unsaved") return "/analyse?comparison=unsaved";
      return "/analyse";
    case "help":
      return route.topic ? `/help/${route.topic}` : "/help";
  }
}

function pathSegments(pathname: string): string[] | undefined {
  if (!pathname.startsWith("/")) return undefined;
  const trimmed = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  return trimmed === "/" ? [] : trimmed.slice(1).split("/");
}

function analyseRoute(search: string): AppRoute {
  const query = new URLSearchParams(search);
  if (query.get("preview") === "live") return { name: "analyse", preview: "live" };
  if (query.get("comparison") === "unsaved") return { name: "analyse", comparison: "unsaved" };
  return { name: "analyse" };
}

export function parseRoute(pathname: string, search: string): AppRoute | undefined {
  const segments = pathSegments(pathname);
  if (!segments) return undefined;
  if (!segments.length) return { name: "entry" };
  if (segments.length > 2 || segments.some(segment => !segment)) return undefined;
  const [first, second] = [segments[0].toLowerCase(), segments[1]];
  if (first === "live") return second === undefined ? { name: "live" } : undefined;
  if (first === "sessions") {
    if (second === undefined) return { name: "sessions" };
    const sessionId = decodeRouteSegment(second);
    return sessionId ? { name: "sessions", sessionId } : undefined;
  }
  if (first === "analyse") {
    if (second === undefined) return analyseRoute(search);
    const sessionId = decodeRouteSegment(second);
    return sessionId ? { name: "analyse", sessionId } : undefined;
  }
  if (first === "help") {
    if (second === undefined) return { name: "help" };
    const topic = second.toLowerCase();
    return isHelpTopicId(topic) ? { name: "help", topic } : undefined;
  }
  return undefined;
}

export function legacyRedirect(pathname: string, search: string, pagesBuild: boolean): string | undefined {
  const segments = pathSegments(pathname);
  const first = segments?.[0]?.toLowerCase();
  if (first === "analyser") {
    if (new URLSearchParams(search).get("view") === "sessions") return routePath({ name: "sessions" });
    return routePath(pagesBuild ? { name: "sessions" } : { name: "live" });
  }
  if (!pagesBuild || segments?.length !== 1) return undefined;
  if (first === "live") return routePath({ name: "sessions" });
  if (first === "analyse" && new URLSearchParams(search).get("preview") === "live") return routePath({ name: "analyse" });
  return undefined;
}

function withRecording(title: string, context: TitleContext): string {
  return context.recording ? `Recording - ${title}` : title;
}

export function documentTitle(route: AppRoute, context: TitleContext): string {
  switch (route.name) {
    case "entry":
      return withRecording(appName, context);
    case "live":
      return withRecording(`Live - ${appName}`, context);
    case "sessions":
      return withRecording(`Sessions - ${appName}`, context);
    case "analyse": {
      const track = context.trackName?.trim();
      return withRecording(track ? `${track} - Analyse - ${appName}` : `Analyse - ${appName}`, context);
    }
    case "help":
      return withRecording(`Help - ${appName}`, context);
  }
}

export function notFoundTitle(context: TitleContext): string {
  return withRecording(`Page not found - ${appName}`, context);
}

export function routeFocusKey(route: AppRoute | undefined): string {
  if (!route) return "not-found";
  if (route.name === "analyse") return `analyse:${route.sessionId ?? route.preview ?? route.comparison ?? ""}`;
  if (route.name === "help") return `help:${route.topic ?? ""}`;
  return route.name;
}
