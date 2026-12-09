import React, { useRef } from "react";
import { linearScale } from "../../../analysis/chartGeometry";
import { useElementSize } from "../../../analysis/useElementSize";
import { formatCount } from "../../../app/format";
import { channelUnits, traceBox } from "./monitorView";
import type { SpeedTraceView, TraceBox, TracePoint } from "./monitorView";
import { liveViewCopy } from "./useLiveView";
import styles from "./FocusedDriver.module.scss";

interface Plot { x(at: number): number; y(value: number): number }

function plot(trace: SpeedTraceView, box: TraceBox): Plot {
  return {
    x: linearScale([trace.start, trace.end], box.left, box.width - box.right),
    y: linearScale([0, trace.yMax], box.height - box.bottom, box.top),
  };
}

function polyline(points: readonly TracePoint[], scale: Plot): string {
  return points.map(point => `${scale.x(point.at).toFixed(2)},${scale.y(point.value).toFixed(2)}`).join(" ");
}

function TracePlot({ trace }: { trace: SpeedTraceView }) {
  const ref = useRef<HTMLElement>(null);
  const box = traceBox(useElementSize(ref).width);
  const scale = plot(trace, box);
  const bottom = box.height - box.bottom;
  return <figure ref={ref} className={styles.trace}>
    <svg className={styles.traceSvg} width={box.width} height={box.height} viewBox={`0 0 ${box.width} ${box.height}`} role="img" aria-label={trace.summary}>
      {trace.ticks.map(tick => <g key={tick} className={styles.tick}>
        <line x1={box.left} x2={box.width - box.right} y1={scale.y(tick)} y2={scale.y(tick)} />
        <text x={box.left - 4} y={scale.y(tick)} textAnchor="end" dominantBaseline="middle">{formatCount(tick)}</text>
      </g>)}
      <text className={styles.axisText} x={box.left - 4} y={10} textAnchor="end">{channelUnits.speed}</text>
      <text className={styles.axisText} x={box.left} y={box.height - 4} textAnchor="start">{liveViewCopy.traceStart}</text>
      <text className={styles.axisText} x={box.width - box.right} y={box.height - 4} textAnchor="end">{liveViewCopy.traceEnd}</text>
      <line className={styles.axis} x1={box.left} x2={box.width - box.right} y1={bottom} y2={bottom} />
      <g className={styles.series} data-series="1">
        {trace.segments.map((segment, index) => segment.length > 1
          ? <polyline key={index} points={polyline(segment, scale)} fill="none" />
          : null)}
        {trace.segments.flat().map((point, index) => <circle key={index} cx={scale.x(point.at)} cy={scale.y(point.value)} r={2.5} />)}
      </g>
    </svg>
    <figcaption className={styles.caption}>{trace.caption}</figcaption>
  </figure>;
}

export function SpeedTrace({ trace }: { trace: SpeedTraceView }) {
  return trace.points ? <TracePlot trace={trace} /> : <p className={styles.traceEmpty}>{trace.summary}</p>;
}
