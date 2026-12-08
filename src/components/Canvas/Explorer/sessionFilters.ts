import { formatCount, formatDateTime, gameName } from "../../../app/format.ts";
import { storageChipText } from "../../ui/copy.ts";
import type { SelectOption } from "../../ui/Field";
import type { LibraryEntry } from "../../../library/libraryStore";
import type { RecorderSessionSummary } from "../../../recorder/types";
import type { Simulator } from "../../../telemetry/data";
import type { StorageKind } from "../../../workspace/openSlot";

export type SessionSort = "newest" | "oldest" | "name" | "track";
export type GameFilter = "all" | Simulator;
export type StorageFilter = "all" | StorageKind;
export interface SessionFilters { query: string; game: GameFilter; storage: StorageFilter; sort: SessionSort }
export type FilterableEntry = Pick<LibraryEntry, "id" | "name" | "simulator" | "trackName" | "createdAt" | "storage">;
export type RemoveFocus = { kind: "row"; id: string } | { kind: "import" };

export const defaultFilters: SessionFilters = { query: "", game: "all", storage: "all", sort: "newest" };

export const filterCopy = {
  search: "Search sessions",
  searchPlaceholder: "Search name, track, game, date",
  game: "Game",
  storage: "Storage",
  sort: "Sort",
  filters: "Filters",
  all: "All",
  clearSearch: "Clear search",
  clearFilters: "Clear filters",
  trackNotRecorded: "Track not recorded",
} as const;

const games: readonly Simulator[] = ["f1", "iracing", "rfactor2"];
const storageKinds: readonly StorageKind[] = ["recorder-reference", "browser-copy"];
const sorts: readonly SessionSort[] = ["newest", "oldest", "name", "track"];
const sortLabels: Record<SessionSort, string> = { newest: "Newest", oldest: "Oldest", name: "Name", track: "Track" };
const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

export const gameOptions: readonly SelectOption[] = [
  { value: "all", label: filterCopy.all }, ...games.map(game => ({ value: game, label: gameName(game) })),
];
export const storageOptions: readonly SelectOption[] = [
  { value: "all", label: filterCopy.all }, ...storageKinds.map(kind => ({ value: kind, label: storageChipText[kind] })),
];
export const sortOptions: readonly SelectOption[] = sorts.map(sort => ({ value: sort, label: sortLabels[sort] }));

function isSimulator(value: unknown): value is Simulator {
  return typeof value === "string" && (games as readonly string[]).includes(value);
}

function isStorageKind(value: string): value is StorageKind {
  return (storageKinds as readonly string[]).includes(value);
}

function isSort(value: string): value is SessionSort {
  return (sorts as readonly string[]).includes(value);
}

export function parseGameFilter(value: string): GameFilter {
  return isSimulator(value) ? value : "all";
}

export function parseStorageFilter(value: string): StorageFilter {
  return isStorageKind(value) ? value : "all";
}

export function parseSort(value: string): SessionSort {
  return isSort(value) ? value : "newest";
}

export function parseSimulator(value: string): Simulator | undefined {
  return isSimulator(value) ? value : undefined;
}

export function trackText(trackName: string | undefined): string {
  return trackName?.trim() || filterCopy.trackNotRecorded;
}

export function gameText(simulator: unknown): string | undefined {
  return isSimulator(simulator) ? gameName(simulator) : undefined;
}

export function searchText(entry: FilterableEntry): string {
  return [entry.name, gameText(entry.simulator), entry.simulator, trackText(entry.trackName), formatDateTime(entry.createdAt)]
    .filter((part): part is string => typeof part === "string" && part !== "").join("\n").toLocaleLowerCase();
}

export function searchTerms(query: string): string[] {
  return query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
}

export function matchesQuery(entry: FilterableEntry, terms: readonly string[]): boolean {
  if (!terms.length) return true;
  const text = searchText(entry);
  return terms.every(term => text.includes(term));
}

function timeOf(entry: Pick<FilterableEntry, "createdAt">): number | undefined {
  const time = Date.parse(entry.createdAt);
  return Number.isFinite(time) ? time : undefined;
}

function compareTime(a: Pick<FilterableEntry, "createdAt">, b: Pick<FilterableEntry, "createdAt">, newestFirst: boolean): number {
  const [left, right] = [timeOf(a), timeOf(b)];
  if (left === undefined || right === undefined) return left === right ? 0 : left === undefined ? 1 : -1;
  return newestFirst ? right - left : left - right;
}

function compareName(a: Pick<FilterableEntry, "id" | "name">, b: Pick<FilterableEntry, "id" | "name">): number {
  return collator.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

function compareTrack(a: FilterableEntry, b: FilterableEntry): number {
  const [left, right] = [a.trackName.trim(), b.trackName.trim()];
  if (!left || !right) return left === right ? 0 : left ? -1 : 1;
  return collator.compare(left, right);
}

const comparators: Record<SessionSort, (a: FilterableEntry, b: FilterableEntry) => number> = {
  newest: (a, b) => compareTime(a, b, true) || compareName(a, b),
  oldest: (a, b) => compareTime(a, b, false) || compareName(a, b),
  name: (a, b) => compareName(a, b) || compareTime(a, b, true),
  track: (a, b) => compareTrack(a, b) || compareTime(a, b, true) || compareName(a, b),
};

export function sortSessions<T extends FilterableEntry>(entries: readonly T[], sort: SessionSort): T[] {
  return [...entries].sort(comparators[sort]);
}

export function isFiltered(filters: SessionFilters): boolean {
  return searchTerms(filters.query).length > 0 || filters.game !== "all" || filters.storage !== "all";
}

export function filterSessions<T extends FilterableEntry>(entries: readonly T[], filters: SessionFilters): T[] {
  const terms = searchTerms(filters.query);
  return sortSessions(entries.filter(entry => (filters.game === "all" || entry.simulator === filters.game)
    && (filters.storage === "all" || entry.storage === filters.storage) && matchesQuery(entry, terms)), filters.sort);
}

export function countText(shown: number, total: number, filtered: boolean): string {
  const noun = total === 1 ? "session" : "sessions";
  return filtered ? `${formatCount(shown)} of ${formatCount(total)} ${noun}` : `${formatCount(total)} ${noun}`;
}

export function noMatchText(filters: SessionFilters): string | undefined {
  const query = filters.query.trim();
  const narrowed = filters.game !== "all" || filters.storage !== "all";
  if (query) return narrowed ? `No session matches '${query}' with the selected filters.` : `No session matches '${query}'.`;
  return narrowed ? "No session matches the selected filters." : undefined;
}

export function focusAfterRemove(visibleIds: readonly string[], removedId: string): RemoveFocus {
  const index = visibleIds.indexOf(removedId);
  const next = index < 0 ? undefined : visibleIds[index + 1] ?? visibleIds[index - 1];
  return next === undefined ? { kind: "import" } : { kind: "row", id: next };
}

export function recorderOnlySessions(sessions: readonly RecorderSessionSummary[], libraryIds: ReadonlySet<string>): RecorderSessionSummary[] {
  return sessions.filter(session => !libraryIds.has(session.id))
    .sort((a, b) => compareTime(timed(a), timed(b), true) || compareName(a, b));
}

function timed(session: RecorderSessionSummary): Pick<FilterableEntry, "createdAt"> {
  return { createdAt: typeof session.createdAt === "string" ? session.createdAt : "" };
}
