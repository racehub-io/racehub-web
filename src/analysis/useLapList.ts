import { KeyboardEvent, UIEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Lap } from "../types";
import type { SharedNames } from "./lapLabels";
import { lapState } from "./lapStates";
import type { LapState, LapStateContext } from "./lapStates";
import { driverOptions, edgeLapIndex, filterLaps, groupByDriver, hasCompleteValid, lapListItems, nextLapIndex } from "./lapList";
import type { LapFilter, LapListItem, LapOrder } from "./lapList";
import { useElementSize } from "./useElementSize";
import { itemOffsets, scrollToShow, visibleRange } from "./virtualList";

export const lapRowHeight = 56;
export const driverRowHeight = 32;

const initialFilter: LapFilter = { query: "", driver: "", completeValidOnly: false, order: "recording" };

export interface LapListInput {
  laps: readonly Lap[];
  names: SharedNames;
  lapContext: LapStateContext;
  sessionId?: string;
  onToggle(lap: Lap): void;
  onReference(lapId: string): void;
  isSelected(lapId: string): boolean;
}

function useLapFilter(laps: readonly Lap[], names: SharedNames, sessionId: string | undefined) {
  const [filter, setFilter] = useState<LapFilter>(initialFilter);
  useEffect(() => { setFilter(initialFilter); }, [sessionId]);
  const completeAvailable = useMemo(() => hasCompleteValid(laps), [laps]);
  const effective = completeAvailable ? filter : { ...filter, completeValidOnly: false };
  const shown = useMemo(() => filterLaps(laps, effective, names), [laps, names, effective.query, effective.driver, effective.completeValidOnly]);
  const items = useMemo(() => lapListItems(groupByDriver(shown, effective.order, names)), [shown, effective.order, names]);
  const drivers = useMemo(() => driverOptions(laps, names), [laps, names]);
  const update = useCallback((patch: Partial<LapFilter>) => setFilter(value => ({ ...value, ...patch })), []);
  return { filter: effective, update, shown, items, drivers, completeAvailable };
}

function useVirtualWindow(items: readonly LapListItem[]) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const { height } = useElementSize(scrollRef);
  const offsets = useMemo(() => itemOffsets(items.map(item => item.kind === "lap" ? lapRowHeight : driverRowHeight)), [items]);
  const range = visibleRange(offsets, scrollTop, height || lapRowHeight * 8);
  const onScroll = useCallback((event: UIEvent<HTMLDivElement>) => setScrollTop(event.currentTarget.scrollTop), []);
  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (element) setScrollTop(element.scrollTop);
  }, [items]);
  const reveal = useCallback((index: number) => {
    const element = scrollRef.current;
    if (!element) return;
    const next = scrollToShow(offsets, index, element.scrollTop, element.clientHeight);
    if (next !== element.scrollTop) { element.scrollTop = next; setScrollTop(next); }
  }, [offsets]);
  return { scrollRef, offsets, range, onScroll, reveal, total: offsets[offsets.length - 1] ?? 0 };
}

function useLapStates(laps: readonly Lap[], context: LapStateContext) {
  const states = useMemo(() => new Map(laps.map(lap => [lap.lapId, lapState(lap, context)])), [laps, context]);
  return useCallback((lap: Lap): LapState => states.get(lap.lapId) ?? lapState(lap, context), [states, context]);
}

export function useLapList({ laps, names, lapContext, sessionId, onToggle, onReference, isSelected }: LapListInput) {
  const list = useLapFilter(laps, names, sessionId);
  const stateOf = useLapStates(laps, lapContext);
  const windowState = useVirtualWindow(list.items);
  const [active, setActive] = useState<number | undefined>();
  const focusPending = useRef<number>();
  const positions = useMemo(() => {
    let count = 0;
    return list.items.map(item => item.kind === "lap" ? ++count : 0);
  }, [list.items]);
  const lapCount = positions.reduce((highest, value) => Math.max(highest, value), 0);
  const activeIndex = active !== undefined && list.items[active]?.kind === "lap" ? active : edgeLapIndex(list.items, "first");
  const rendered = useMemo(() => {
    const indexes: number[] = [];
    for (let index = windowState.range.start; index < windowState.range.end; index++) indexes.push(index);
    if (activeIndex !== undefined && !indexes.includes(activeIndex)) indexes.push(activeIndex);
    return indexes;
  }, [windowState.range.start, windowState.range.end, activeIndex]);
  const moveTo = useCallback((index: number | undefined) => {
    if (index === undefined) return;
    windowState.reveal(index);
    focusPending.current = index;
    setActive(index);
  }, [windowState]);
  const optionRef = useCallback((index: number) => (element: HTMLElement | null) => {
    if (element && focusPending.current === index) {
      focusPending.current = undefined;
      element.focus({ preventScroll: true });
      element.scrollIntoView({ block: "nearest" });
    }
  }, []);
  const onKeyDown = useCallback((event: KeyboardEvent<HTMLElement>, index: number, lap: Lap) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      moveTo(nextLapIndex(list.items, index, event.key === "ArrowDown" ? 1 : -1));
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      moveTo(edgeLapIndex(list.items, event.key === "Home" ? "first" : "last"));
    } else if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      focusPending.current = index;
      onToggle(lap);
    } else if ((event.key === "r" || event.key === "R") && isSelected(lap.lapId)) {
      event.preventDefault();
      focusPending.current = index;
      onReference(lap.lapId);
    }
  }, [list.items, moveTo, onToggle, onReference, isSelected]);
  const position = useCallback((index: number) => positions[index] ?? 0, [positions]);
  return {
    ...list, ...windowState, rendered, activeIndex, setActive, optionRef, onKeyDown, position, lapCount, stateOf,
    setOrder: (order: LapOrder) => list.update({ order }),
  };
}
