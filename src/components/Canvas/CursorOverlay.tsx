import React, { KeyboardEvent, PointerEvent, RefObject, useId, useState } from "react";
import type { AnalysisAxis } from "./LineChartPanel/analysis";
import type { Domain } from "../../analysis/axisTicks";
import { axisValueText } from "../../analysis/channelInfo";
import { clampPosition, linearScale } from "../../analysis/chartGeometry";
import type { PlotBox } from "../../analysis/chartGeometry";
import { analysisCursor, cursorKeyStep, useCursorX } from "../../analysis/cursorStore";
import { plotCopy } from "../../analysis/plotCopy";
import { normalizeRange } from "../../analysis/rangeClamp";
import type { Extent } from "../../analysis/rangeClamp";
import type { XRange } from "../../analysis/types";
import { VisuallyHidden } from "../ui";
import styles from "./LineChartPanel/LineChartPanel.module.scss";

export interface CursorOverlayProps {
  box: PlotBox;
  width: number;
  height: number;
  domain: Domain;
  extent?: Extent;
  axis: AnalysisAxis;
  title: string;
  cursorMode: boolean;
  sliderRef: RefObject<HTMLDivElement>;
  onRange(range: XRange | undefined): void;
  onFocusToggle?(): void;
  onMessage(text: string): void;
}

interface Drag { start: number; current: number; startPixel: number; pointerId: number }

const minDragPixels = 4;

function pointerX(event: PointerEvent<HTMLDivElement>, domain: Domain): { x: number; pixel: number } {
  const rect = event.currentTarget.getBoundingClientRect();
  const ratio = rect.width > 0 ? clampPosition((event.clientX - rect.left) / rect.width, 0, 1) : 0;
  return { x: domain[0] + ratio * (domain[1] - domain[0]), pixel: event.clientX };
}

function ignored(event: PointerEvent<HTMLDivElement>, cursorMode: boolean): boolean {
  return event.pointerType === "touch" && !cursorMode;
}

function useOverlayInput(props: CursorOverlayProps) {
  const { domain, extent, axis, cursorMode, onRange, onFocusToggle, onMessage } = props;
  const [drag, setDrag] = useState<Drag>();
  const [start, setStart] = useState<number>();
  const finishRange = (from: number, to: number) => {
    const range = normalizeRange(from, to, extent);
    if (!range) { onMessage(plotCopy.rangeSame); return; }
    onRange(range);
    onMessage(plotCopy.rangeSet(range, axis));
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (ignored(event, cursorMode) || (event.pointerType === "mouse" && event.button !== 0)) return;
    const { x, pixel } = pointerX(event, domain);
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ start: x, current: x, startPixel: pixel, pointerId: event.pointerId });
    analysisCursor.point(x);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (ignored(event, cursorMode)) return;
    const { x } = pointerX(event, domain);
    analysisCursor.point(x);
    if (drag && drag.pointerId === event.pointerId) setDrag({ ...drag, current: x });
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const { x, pixel } = pointerX(event, domain);
    setDrag(undefined);
    if (Math.abs(pixel - drag.startPixel) >= minDragPixels && event.pointerType !== "touch") finishRange(drag.start, x);
  };
  const onPointerLeave = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag && !ignored(event, cursorMode)) analysisCursor.clear();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = analysisCursor.getSnapshot().x;
    const next = cursorKeyStep(event.key, event.shiftKey, current, domain);
    if (next !== undefined) {
      event.preventDefault();
      analysisCursor.step(next);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const at = current ?? domain[0];
      if (start === undefined) { setStart(at); onMessage(plotCopy.rangeStart(at, axis)); return; }
      setStart(undefined);
      finishRange(start, at);
    } else if (event.key === "Escape" && start !== undefined) {
      event.preventDefault();
      event.stopPropagation();
      setStart(undefined);
      onMessage(plotCopy.rangeCancelled);
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      onRange(undefined);
      onMessage(plotCopy.rangeCleared);
    } else if ((event.key === "f" || event.key === "F") && !event.ctrlKey && !event.metaKey && !event.altKey && onFocusToggle) {
      event.preventDefault();
      onFocusToggle();
    }
  };
  return { drag, start, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerLeave, onKeyDown,
    onPointerCancel: () => setDrag(undefined) } };
}

export function CursorOverlay(props: CursorOverlayProps) {
  const { box, width, height, domain, axis, title, cursorMode, sliderRef } = props;
  const keysId = useId();
  const cursor = useCursorX();
  const { drag, start, handlers } = useOverlayInput(props);
  const x = linearScale(domain, box.left, box.left + box.width);
  const inside = cursor !== undefined && cursor >= domain[0] && cursor <= domain[1];
  const cursorPixel = inside ? x(cursor) : undefined;
  const band = drag && Math.abs(drag.current - drag.start) > 0 ? [Math.min(drag.start, drag.current), Math.max(drag.start, drag.current)] : undefined;
  const labelRight = cursorPixel !== undefined && cursorPixel > box.left + box.width / 2;
  return <>
    <svg className={styles.overlay} width={width} height={height} aria-hidden="true" focusable="false">
      {band && <rect className={styles.band} x={x(band[0])} y={box.top} width={Math.max(1, x(band[1]) - x(band[0]))} height={box.height} />}
      {start !== undefined && <line className={styles.bandEdge} x1={x(start)} x2={x(start)} y1={box.top} y2={box.top + box.height} />}
      {cursorPixel !== undefined && cursor !== undefined && <g>
        <line className={styles.cursorLine} x1={cursorPixel} x2={cursorPixel} y1={box.top} y2={box.top + box.height} />
        <text className={styles.cursorLabel} x={cursorPixel + (labelRight ? -6 : 6)} y={box.top - 8}
          textAnchor={labelRight ? "end" : "start"}>{axisValueText(cursor, axis)}</text>
      </g>}
    </svg>
    <div ref={sliderRef} className={styles.slider} data-cursor-mode={cursorMode || undefined}
      style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
      role="slider" tabIndex={0} aria-label={plotCopy.cursor(title)} aria-orientation="horizontal"
      aria-valuemin={domain[0]} aria-valuemax={domain[1]} aria-valuenow={inside ? cursor : domain[0]}
      aria-valuetext={inside && cursor !== undefined ? axisValueText(cursor, axis) : plotCopy.noCursor}
      aria-describedby={keysId} {...handlers} />
    <VisuallyHidden id={keysId}>{plotCopy.keys}</VisuallyHidden>
  </>;
}
