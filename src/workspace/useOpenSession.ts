import { createContext, useContext } from "react";
import type { OpenSlotState } from "./openSlot";

export interface OpenSessionApi {
  state: OpenSlotState;
  readStatus: { progress: string; error: string };
  selectedLapIds: string[];
  openInAnalyse(id: string): void;
  openComparison(withId: string): Promise<void>;
  saveComparison(): Promise<void>;
  discardComparison(): void;
  openLivePreview(): Promise<boolean>;
  returnToPrevious(): void;
  close(): void;
  closeEntry(id: string): void;
  refreshIfOpen(id: string): Promise<void>;
  lastOpenedId(): string | undefined;
}

export const OpenSessionContext = createContext<OpenSessionApi | undefined>(undefined);

export function useOpenSession(): OpenSessionApi {
  const api = useContext(OpenSessionContext);
  if (!api) throw new Error("useOpenSession needs OpenSessionProvider above it.");
  return api;
}
