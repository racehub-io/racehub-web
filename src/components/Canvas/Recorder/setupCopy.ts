import { moduleLinks } from "../../../app/buildInfo.ts";
import { engineLabel, formatBytes, formatCount, gameName } from "../../../app/format.ts";
import { checkCopy, portFlags } from "../../../recorder/receiverChecks.ts";
import type { ModuleLink } from "../../../app/buildInfo";
import type { RecorderLimits, Simulator, StartConfig } from "../../../recorder/types";

export type Engine = StartConfig["engine"];
export type Scope = StartConfig["scope"];

export interface LiveSetup { simulator: Simulator; engine: Engine; scope: Scope; sampleHz: string; name: string }

export interface CopyLine { text: string; module?: ModuleLink; help?: "sources" }

export interface SetupOption<T extends string> { value: T; label: string; disabled?: boolean; reason?: string }

export const nameMaxLength = 120;

export const setupCopy = {
  game: "Game",
  engine: "Engine",
  drivers: "Drivers",
  rate: "Rows per second",
  name: "Name",
  port: "Port",
  player: "Your car only",
  all: "All drivers",
  nameHint: "Empty: the recorder uses the game name and the start time.",
  nameTooLong: `Use ${nameMaxLength} characters or fewer.`,
  locked: "Setup locked",
  portUnknown: "Port not reported",
  f1Send: (port: number) => `In the game, send UDP telemetry to this computer, port ${port}.`,
  f1SendNoPort: "In the game, send UDP telemetry to this computer. The port shows when the recorder is reachable.",
  f1Native: checkCopy.nativeF1Rejected,
  f1Sampled: "Sampled JSON reads F1 2018 to F1 25 packets through the F1 parser. Only F1 24 and F1 25 have replay checks. The 2026 Season Pack layout is experimental.",
  iracing: "iRacing needs the RaceHub iRacing bridge on Windows. Live acceptance is open. The bridge sends speed and pedals for your car only. It sends no race position and no world coordinates.",
  rfactor2: "rFactor 2 needs the RaceHub broadcaster plug-in on Windows, with telemetry and scoring on. Live acceptance is open.",
  nativeEngine: "Native capture stores every decoded row at the source rate and keeps the original packets. The live preview shows about 2 updates per second per driver and packet family. The preview never changes the capture rate.",
  nativeMissing: "Native engine not found when the recorder started. Build the racehub-rust aggregator, then restart the recorder.",
  nativeFound: "Native engine found at start-up. RaceHub cannot read its version yet.",
  startUnreachable: "Start is not available: the recorder is not reachable.",
  startChecking: "Start is not available: checking the recorder.",
  startPort: (port: number | undefined) => `Start is not available: ${finite(port) ? `port ${port}` : "the port"} is not bound.`,
  startNativeMissing: "Start is not available: the native engine was not found. Choose Sampled JSON, or build the native engine.",
  startRate: (min: number, max: number) => `Start is not available: choose a whole sample rate from ${formatCount(min)} to ${formatCount(max)}.`,
  startRateNoLimits: "Start is not available: choose a whole sample rate.",
} as const;


const simulatorOrder: readonly Simulator[] = ["f1", "iracing", "rfactor2"];

function moduleLink(id: ModuleLink["id"]): ModuleLink | undefined {
  return moduleLinks.find(link => link.id === id);
}

function line(text: string, id?: ModuleLink["id"]): CopyLine {
  const module = id ? moduleLink(id) : undefined;
  return { text, help: "sources", ...(module ? { module } : {}) };
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function parseSampleHz(value: string): number | undefined {
  const text = value.trim();
  return /^\d+$/.test(text) ? Number(text) : undefined;
}

export function sampleRateProblem(value: string, limits: RecorderLimits | undefined): string | undefined {
  const rate = parseSampleHz(value);
  if (!limits) return rate !== undefined && rate >= 1 ? undefined : setupCopy.startRateNoLimits;
  return rate !== undefined && rate >= limits.minSampleHz && rate <= limits.maxSampleHz
    ? undefined : setupCopy.startRate(limits.minSampleHz, limits.maxSampleHz);
}

export function nameProblem(name: string): string | undefined {
  return name.trim().length > nameMaxLength ? setupCopy.nameTooLong : undefined;
}

export function defaultEngine(nativeAvailable: boolean | undefined): Engine {
  return nativeAvailable === true ? "native" : "javascript";
}

export function scopeLabel(scope: Scope): string {
  return scope === "player" ? setupCopy.player : setupCopy.all;
}

export function portText(port: number | undefined): string {
  return finite(port) ? `UDP ${port}` : setupCopy.portUnknown;
}

export function portNote(simulator: Simulator): string {
  return `Set when the recorder starts. Change it with ${portFlags[simulator]}.`;
}

export function gameOptions(): Array<SetupOption<Simulator>> {
  return simulatorOrder.map(value => ({ value, label: gameName(value) }));
}

export function engineOptions(nativeAvailable: boolean | undefined, sampleHz: string): Array<SetupOption<Engine>> {
  const missing = nativeAvailable === false;
  return [
    { value: "native", label: engineLabel("native"), ...(missing ? { disabled: true, reason: setupCopy.nativeMissing } : {}) },
    { value: "javascript", label: engineLabel("javascript", parseSampleHz(sampleHz)) },
  ];
}

export function scopeOptions(): Array<SetupOption<Scope>> {
  return [{ value: "player", label: setupCopy.player }, { value: "all", label: setupCopy.all }];
}

export function sourceCopy(simulator: Simulator, engine: Engine, port: number | undefined): CopyLine[] {
  if (simulator === "iracing") return [line(setupCopy.iracing, "racehub-iracing-udp")];
  if (simulator === "rfactor2") return [line(setupCopy.rfactor2, "rfactor2-udp-broadcaster")];
  const send = line(finite(port) ? setupCopy.f1Send(port) : setupCopy.f1SendNoPort);
  return engine === "native"
    ? [send, line(setupCopy.f1Native, "racehub-rust")]
    : [send, line(setupCopy.f1Sampled, "f1-telemetry-client")];
}

export function sampledEngineText(sampleHz: string, limits: RecorderLimits | undefined): string {
  const rate = parseSampleHz(sampleHz);
  const keeps = rate !== undefined && rate >= 1
    ? `Sampled JSON keeps ${formatCount(rate)} ${rate === 1 ? "row" : "rows"} per second per driver.`
    : "Sampled JSON keeps the chosen number of rows per second per driver.";
  const stops = limits
    ? `It stops at ${formatCount(limits.maxRows)} rows or ${formatBytes(limits.maxBytes)}.`
    : "It stops at the recorder's row and size limits.";
  return `${keeps} Lap changes can add rows. ${stops}`;
}

export function engineCopy(engine: Engine, sampleHz: string, limits: RecorderLimits | undefined): CopyLine {
  return engine === "native" ? line(setupCopy.nativeEngine, "racehub-rust") : line(sampledEngineText(sampleHz, limits));
}

export function nativeEngineNote(nativeAvailable: boolean | undefined): string | undefined {
  if (nativeAvailable === true) return setupCopy.nativeFound;
  if (nativeAvailable === false) return setupCopy.nativeMissing;
  return undefined;
}

export function startConfig(setup: LiveSetup): StartConfig {
  const name = setup.name.trim();
  const sampleHz = parseSampleHz(setup.sampleHz);
  return {
    simulator: setup.simulator, scope: setup.scope, engine: setup.engine,
    ...(name ? { name } : {}),
    ...(setup.engine === "javascript" && sampleHz !== undefined ? { sampleHz } : {}),
  };
}

export interface StartGate {
  mode: "pages" | "local";
  checked: boolean;
  reachable: boolean;
  listening?: boolean;
  port?: number;
  nativeAvailable: boolean | undefined;
  limits: RecorderLimits | undefined;
}

export function startProblem(setup: Pick<LiveSetup, "engine" | "sampleHz" | "name">, gate: StartGate): string | undefined {
  if (gate.mode === "pages") return setupCopy.startUnreachable;
  if (!gate.reachable) return gate.checked ? setupCopy.startUnreachable : setupCopy.startChecking;
  if (gate.listening === false) return setupCopy.startPort(gate.port);
  if (setup.engine === "native" && gate.nativeAvailable === false) return setupCopy.startNativeMissing;
  if (setup.engine === "javascript") {
    const problem = sampleRateProblem(setup.sampleHz, gate.limits);
    if (problem) return problem;
  }
  const name = nameProblem(setup.name);
  return name ? `Start is not available: ${name.charAt(0).toLowerCase()}${name.slice(1)}` : undefined;
}
