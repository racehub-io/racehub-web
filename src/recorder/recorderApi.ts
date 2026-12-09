import { browserOnly } from "../runtime.ts";
import type { RecorderSessionSummary, RecorderStatus, StartConfig } from "./types";

export class RecorderRequestError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "RecorderRequestError";
    this.status = status;
  }
}

export const statusTimeoutMs = 5000;
export const requestTimeoutMs = 60000;

type Method = "GET" | "POST" | "HEAD";

const pagesMessage = "Recorder requests need the local RaceHub app.";

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function parseStatus(value: unknown): RecorderStatus {
  if (!record(value) || typeof value.recording !== "boolean" || !finite(value.sampleCount)) {
    throw new RecorderRequestError("The recorder returned an invalid status.");
  }
  return value as unknown as RecorderStatus;
}

async function send(path: string, method: Method, timeoutMs: number, body?: unknown): Promise<Response> {
  if (browserOnly) throw new RecorderRequestError(pagesMessage);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(path, {
      method, signal: controller.signal, cache: "no-store",
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch (failure) {
    if (failure instanceof Error && failure.name === "AbortError") {
      throw new RecorderRequestError("The local recorder did not respond in time. Check its status before you try again.");
    }
    throw new RecorderRequestError("The local recorder is not reachable.");
  } finally {
    clearTimeout(timer);
  }
}

async function requestJson(path: string, method: Method, timeoutMs: number, body?: unknown): Promise<unknown> {
  const response = await send(path, method, timeoutMs, body);
  const result: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const message = record(result) && typeof result.error === "string" && result.error ? result.error : "The local recorder request failed.";
    throw new RecorderRequestError(message, response.status);
  }
  if (result === undefined) throw new RecorderRequestError("The local recorder returned an invalid response.", response.status);
  return result;
}

export async function getStatus(): Promise<RecorderStatus> {
  return parseStatus(await requestJson("/api/status", "GET", statusTimeoutMs));
}

export async function startRecording(config: StartConfig): Promise<RecorderStatus> {
  const body = Object.fromEntries(Object.entries({
    simulator: config.simulator, name: config.name?.trim() || undefined, scope: config.scope,
    sampleHz: config.engine === "javascript" ? config.sampleHz : undefined, engine: config.engine,
  }).filter(([, value]) => value !== undefined));
  return parseStatus(await requestJson("/api/recording/start", "POST", requestTimeoutMs, body));
}

export async function stopRecording(): Promise<{ session: { id: string } | null; status: RecorderStatus }> {
  const result = await requestJson("/api/recording/stop", "POST", requestTimeoutMs, {});
  if (!record(result)) throw new RecorderRequestError("The local recorder returned an invalid response.");
  const session = result.session;
  if (session !== null && !(record(session) && typeof session.id === "string" && session.id)) {
    throw new RecorderRequestError("The recorder sent invalid session metadata.");
  }
  return { session: session === null ? null : { id: String(session.id) }, status: parseStatus(result.status) };
}

export async function listRecorderSessions(): Promise<RecorderSessionSummary[]> {
  const result = await requestJson("/api/sessions", "GET", requestTimeoutMs);
  if (!record(result) || !Array.isArray(result.sessions)) throw new RecorderRequestError("The local recorder returned an invalid session list.");
  return result.sessions.filter((item): item is RecorderSessionSummary => record(item) && typeof item.id === "string" && typeof item.name === "string");
}

export function getRecorderSession(id: string): Promise<unknown> {
  return requestJson(`/api/sessions/${encodeURIComponent(id)}`, "GET", requestTimeoutMs);
}

export async function checkPartsAvailable(urls: string[]): Promise<"available" | "missing" | "unreachable"> {
  if (browserOnly) throw new RecorderRequestError(pagesMessage);
  if (!urls.length) return "missing";
  for (const url of urls) {
    const target = new URL(url, location.href);
    if (target.origin !== location.origin || !target.pathname.startsWith("/api/native/sessions/")) {
      throw new RecorderRequestError("Parquet files must use the local recorder origin.");
    }
    let response: Response;
    try { response = await send(target.href, "HEAD", statusTimeoutMs); }
    catch { return "unreachable"; }
    if (response.status === 404 || response.status === 400) return "missing";
    if (!response.ok) return "unreachable";
  }
  return "available";
}
