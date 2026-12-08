import { useMemo, useSyncExternalStore } from "react";
import { LibraryEntry, librarySnapshot, refreshLibrary, subscribeLibrary } from "./libraryStore";

export { removeFromLibrary } from "./libraryStore";
export type { LibraryEntry, LibrarySnapshot } from "./libraryStore";

export interface LibraryCatalogue {
  entries: LibraryEntry[];
  status: "loading" | "ready" | "error";
  error?: string;
  refresh(): Promise<void>;
}

export function useLibraryCatalogue(): LibraryCatalogue {
  const snapshot = useSyncExternalStore(subscribeLibrary, librarySnapshot, librarySnapshot);
  return useMemo(() => ({ ...snapshot, refresh: refreshLibrary }), [snapshot]);
}
