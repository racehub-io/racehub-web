import React, { useId, useRef, useState } from "react";
import type { ChangeEvent, CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from "react";
import { useElementSize } from "../../../analysis/useElementSize";
import { announce } from "../../../app/announce";
import { download } from "../../../library/download";
import { Button, InlineConfirm, Notice, Select, ToggleButton, VisuallyHidden } from "../../ui";
import {
  addDashboardWidget, dashboardColumns, dashboardRowSize, defaultDashboard, maxViewBytes, maxWidgets,
  moveDashboardWidget, parseDashboardView, readDashboardView, serializeDashboardView, storeDashboardView,
  widgetKinds, widgetLabels,
} from "./liveDashboardLayout";
import type { DashboardWidget, WidgetKind, WidgetRect, WidgetSettings } from "./liveDashboardLayout";
import styles from "./LiveDashboard.module.scss";

interface DashboardProps {
  renderWidget(widget: DashboardWidget, onChange: (patch: WidgetSettings) => void, editing: boolean): ReactNode;
}

interface Drag {
  id: string;
  pointer: number;
  x: number;
  y: number;
  columnSize: number;
  rowSize: number;
  resize: boolean;
}

const kindOptions = widgetKinds.map(kind => ({ value: kind, label: widgetLabels[kind] }));
const stackedWidth = 880;
const arrows: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};
const directions = [
  { delta: arrows.ArrowLeft, move: "Left", resize: "Narrower" },
  { delta: arrows.ArrowRight, move: "Right", resize: "Wider" },
  { delta: arrows.ArrowUp, move: "Up", resize: "Shorter" },
  { delta: arrows.ArrowDown, move: "Down", resize: "Taller" },
];

function translated(widget: DashboardWidget, resize: boolean, horizontal: number, vertical: number): WidgetRect {
  return resize ? { ...widget, w: widget.w + horizontal, h: widget.h + vertical }
    : { ...widget, x: widget.x + horizontal, y: widget.y + vertical };
}

export function LiveDashboard({ renderWidget }: DashboardProps) {
  const heading = useId();
  const instructions = useId();
  const directionControls = useId();
  const [widgets, setWidgets] = useState(readDashboardView);
  const [editing, setEditing] = useState(false);
  const [kind, setKind] = useState<WidgetKind>("value");
  const [reset, setReset] = useState(false);
  const [directionMenu, setDirectionMenu] = useState<{ id: string; resize: boolean }>();
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>();
  const fileRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const { width } = useElementSize(gridRef);
  const compact = width > 0 && width <= stackedWidth;
  const kindRef = useRef<HTMLSelectElement>(null);
  const resetRef = useRef<HTMLButtonElement>(null);
  const operation = useRef(0);
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);

  function applyView(next: DashboardWidget[], text?: string) {
    operation.current++;
    setWidgets(next);
    if (text) setDirectionMenu(undefined);
    const saved = storeDashboardView(next);
    setFeedback(saved ? text ? { text } : undefined : { text: "Browser storage is unavailable. Save the view to keep your changes.", error: true });
  }

  async function loadView(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    const request = ++operation.current;
    try {
      const view = file.size <= maxViewBytes ? parseDashboardView(await file.text()) : undefined;
      if (operation.current !== request) return;
      if (!view) throw new Error("Invalid dashboard view.");
      applyView(view, "View loaded.");
    } catch {
      if (operation.current === request) setFeedback({ text: "Could not load this dashboard view. Choose a valid .rhview file.", error: true });
    }
  }

  function addWidget() {
    const next = addDashboardWidget(widgets, kind);
    if (next === widgets) {
      setFeedback({ text: "There is no room for another widget.", error: true });
      return;
    }
    applyView(next);
    announce(`${widgetLabels[kind]} added.`);
  }

  function changePosition(widget: DashboardWidget, resize: boolean, horizontal: number, vertical: number) {
    const next = moveDashboardWidget(widgets, widget.id, translated(widget, resize, horizontal, vertical));
    if (next === widgets) return;
    applyView(next);
    const placed = next.find(item => item.id === widget.id)!;
    announce(resize ? `${widgetLabels[widget.kind]} uses ${placed.w} columns and ${placed.h} rows.`
      : `${widgetLabels[widget.kind]} moved to column ${placed.x + 1}, row ${placed.y + 1}.`);
  }

  function reorderWidget(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= widgets.length) return;
    const next = widgets.slice();
    [next[index], next[target]] = [next[target], next[index]];
    applyView(next);
    announce(`${widgetLabels[widgets[index].kind]} moved to position ${target + 1}.`);
  }

  function handleKey(event: KeyboardEvent<HTMLButtonElement>, widget: DashboardWidget, resize: boolean) {
    if (!Object.hasOwn(arrows, event.key)) return;
    event.preventDefault();
    const control = event.currentTarget;
    changePosition(widget, resize, ...arrows[event.key]);
    requestAnimationFrame(() => control.focus());
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>, widget: DashboardWidget, resize: boolean) {
    suppressClick.current = false;
    if (!gridRef.current || event.button !== 0 || !event.isPrimary) return;
    const grid = gridRef.current;
    const computed = getComputedStyle(grid);
    if (computed.gridTemplateColumns.split(" ").length !== dashboardColumns) return;
    const columnGap = parseFloat(computed.columnGap) || 0;
    const rowGap = parseFloat(computed.rowGap) || 0;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id: widget.id, pointer: event.pointerId, x: event.clientX, y: event.clientY, resize,
      columnSize: (grid.clientWidth + columnGap) / dashboardColumns, rowSize: dashboardRowSize + rowGap,
    };
  }

  function endDrag(event: PointerEvent<HTMLButtonElement>, widget: DashboardWidget) {
    const active = drag.current;
    if (!active || active.id !== widget.id || active.pointer !== event.pointerId) return;
    drag.current = null;
    const horizontal = Math.round((event.clientX - active.x) / active.columnSize);
    const vertical = Math.round((event.clientY - active.y) / active.rowSize);
    if (!horizontal && !vertical) return;
    suppressClick.current = true;
    changePosition(widget, active.resize, horizontal, vertical);
  }

  function removeWidget(widget: DashboardWidget) {
    applyView(widgets.filter(item => item.id !== widget.id));
    if (directionMenu?.id === widget.id) setDirectionMenu(undefined);
    kindRef.current?.focus();
    announce(`${widgetLabels[widget.kind]} removed.`);
  }

  function changeSettings(widget: DashboardWidget, patch: WidgetSettings) {
    applyView(widgets.map(item => {
      if (item.id !== widget.id) return item;
      if ("driverIds" in patch) return { ...item, ...patch, driverId: patch.driverId ?? patch.driverIds?.[0] };
      return { ...item, ...patch, driverIds: "driverId" in patch ? undefined : item.driverIds };
    }));
  }

  function layoutHandle(widget: DashboardWidget, resize: boolean) {
    const action = resize ? "Resize" : "Move";
    const expanded = directionMenu?.id === widget.id && directionMenu.resize === resize;
    return <Button variant="quiet" className={styles.handle} aria-label={`${action} ${widgetLabels[widget.kind]}`}
      aria-describedby={instructions} aria-expanded={expanded} aria-controls={expanded ? directionControls : undefined}
      onClick={event => {
        if (event.detail && suppressClick.current) {
          suppressClick.current = false;
          return;
        }
        setDirectionMenu(expanded ? undefined : { id: widget.id, resize });
      }} onKeyDown={event => handleKey(event, widget, resize)}
      onPointerDown={event => startDrag(event, widget, resize)} onPointerUp={event => endDrag(event, widget)}
      onLostPointerCapture={() => { drag.current = null; }}>{action}</Button>;
  }

  const ordered = compact ? widgets : [...widgets].sort((first, second) => first.y - second.y || first.x - second.x);
  return <section className={styles.dashboard} aria-labelledby={heading}>
    <div className={styles.header}>
      <h2 id={heading} className={styles.heading}>Live dashboard</h2>
      <div className={styles.actions}>
        <ToggleButton pressed={editing} onPressedChange={next => { setEditing(next); setDirectionMenu(undefined); }}>Edit dashboard</ToggleButton>
        <Button onClick={() => download("RaceHub dashboard.rhview", serializeDashboardView(widgets), "application/json")}>Save view</Button>
        <Button onClick={() => fileRef.current?.click()}>Load view</Button>
        <Button ref={resetRef} onClick={() => setReset(true)}>Reset view</Button>
        <input ref={fileRef} type="file" accept=".rhview,application/json" aria-label="Dashboard view file" onChange={loadView} hidden />
      </div>
    </div>
    {reset && <InlineConfirm message="Replace this dashboard with the default view?" confirmLabel="Reset dashboard"
      returnFocusRef={resetRef} onCancel={() => setReset(false)} onConfirm={() => {
        applyView(defaultDashboard(), "Default view restored.");
        setReset(false);
        resetRef.current?.focus();
      }} />}
    {feedback && <Notice tone={feedback.error ? "error" : "info"} live={feedback.error ? "alert" : "status"}>{feedback.text}</Notice>}
    {editing && <div className={styles.add}>
      <Select ref={kindRef} label="Widget type" value={kind} options={kindOptions}
        onChange={event => setKind(widgetKinds.find(item => item === event.target.value) ?? "value")} />
      <Button onClick={addWidget} disabledReason={widgets.length >= maxWidgets ? "The dashboard is full." : undefined}>Add widget</Button>
      {!compact && <VisuallyHidden id={instructions}>Use the arrow keys to move or resize. You can also drag.</VisuallyHidden>}
    </div>}
    {!widgets.length && <p className={styles.empty}>Add a widget or load a view.</p>}
    <div ref={gridRef} className={styles.grid} data-compact={compact ? true : undefined}
      style={{ "--dashboard-row": `${dashboardRowSize}px` } as CSSProperties}>
      {ordered.map((widget, index) => <article key={widget.id} aria-label={widgetLabels[widget.kind]} className={styles.widget}
        style={{ gridColumn: `${widget.x + 1} / span ${widget.w}`, gridRow: `${widget.y + 1} / span ${widget.h}` }}>
        <div className={styles.widgetHeader}>
          <h3 className={styles.widgetTitle}>{widgetLabels[widget.kind]}</h3>
          {editing && <div className={styles.widgetActions}>
            {compact ? ([-1, 1] as const).map(delta => {
              const direction = delta < 0 ? "Earlier" : "Later";
              return <Button key={delta} variant="quiet" aria-label={`Move ${widgetLabels[widget.kind]} ${direction.toLowerCase()}`}
                aria-disabled={index + delta < 0 || index + delta >= widgets.length || undefined} onClick={event => {
                  const control = event.currentTarget;
                  reorderWidget(index, delta);
                  requestAnimationFrame(() => control.focus());
                }}>{direction}</Button>;
            }) : <>
              {layoutHandle(widget, false)}
              {layoutHandle(widget, true)}
            </>}
            <Button variant="quiet" aria-label={`Remove ${widgetLabels[widget.kind]}`} onClick={() => removeWidget(widget)}>Remove</Button>
          </div>}
        </div>
        {editing && !compact && directionMenu?.id === widget.id && <div id={directionControls} className={styles.widgetActions} role="group"
          aria-label={`${directionMenu.resize ? "Resize" : "Move"} directions`}>
          {directions.map(direction => <Button key={direction.move} variant="quiet"
            onClick={() => changePosition(widget, directionMenu.resize, ...direction.delta)}>
            {directionMenu.resize ? direction.resize : direction.move}
          </Button>)}
        </div>}
        <div className={styles.body}>{renderWidget(widget, patch => changeSettings(widget, patch), editing)}</div>
      </article>)}
    </div>
  </section>;
}
