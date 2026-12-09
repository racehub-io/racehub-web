import { engineOptions, gameOptions, scopeOptions } from "./setupCopy.ts";
import type { Simulator } from "../../../recorder/types";
import type { Engine, Scope } from "./setupCopy";

export interface SetupChoice { simulator: Simulator; engine?: Engine; scope?: Scope; sampleHz?: string; name: string }

export const setupStorageKey = "racehub:live-setup";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function known<T extends string>(value: unknown, options: ReadonlyArray<{ value: T }>): T | undefined {
  return options.find(option => option.value === value)?.value;
}

export function parseSetupChoice(text: string | null): SetupChoice | undefined {
  if (!text) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isRecord(value)) return undefined;
  const simulator = known(value.simulator, gameOptions());
  const engine = known(value.engine, engineOptions(undefined, ""));
  if (!simulator || value.engine !== undefined && !engine) return undefined;
  const scope = known(value.scope, scopeOptions());
  return {
    simulator, name: typeof value.name === "string" ? value.name : "",
    ...(engine ? { engine } : {}), ...(scope ? { scope } : {}),
    ...(typeof value.sampleHz === "string" ? { sampleHz: value.sampleHz } : {}),
  };
}

export function readSetupChoice(): SetupChoice | undefined {
  try {
    return parseSetupChoice(globalThis.sessionStorage?.getItem(setupStorageKey) ?? null);
  } catch {
    return undefined;
  }
}

export function writeSetupChoice(choice: SetupChoice): boolean {
  try {
    globalThis.sessionStorage?.setItem(setupStorageKey, JSON.stringify(choice));
    return true;
  } catch {
    return false;
  }
}
