import React, { useId, useMemo, useRef } from "react";
import { axisDomain, labelWidth, positionTicks, valueDomain, valueTicks } from "../../../analysis/axisTicks";
import type { Domain } from "../../../analysis/axisTicks";
import { formatCount } from "../../../app/format";
import { axisDetails } from "../../../analysis/channelInfo";
import { isDot, lineEnd, linePath, linearScale, plotBox, spreadLabels } from "../../../analysis/chartGeometry";
import { referenceFirst } from "../../../analysis/cursorReadout";
import { lapChipText } from "../../../analysis/lapLabels";
import { plotCopy } from "../../../analysis/plotCopy";
import { rangeLabel } from "../../../analysis/rangeClamp";
import { rangeStats, rangeStatsCopy, rangeStatsText } from "../../../analysis/rangeStats";
import { useElementSize } from "../../../analysis/useElementSize";
import { visiblePoints } from "../../../analysis/visiblePoints";
import { seriesPalette } from "../../../styles/series";
import { CursorOverlay } from "../CursorOverlay";
import { CursorReadout } from "../CursorReadout";
import { OffscreenPlaceholder } from "../OffscreenPlaceholder";
import type { PlotProps, Props } from "./LineChartPanel.types";
import type { Point } from "./analysis";
import styles from "./LineChartPanel.module.scss";

const axisTitleRoom = 18;
const axisTitleMinWidth = 400;
const endLabelRoom = 4;
const endLabelGap = 16;
const dotRoom = 5;

function valueExtent(series: PlotProps["series"], range: PlotProps["range"], zeroLine: boolean): Domain | undefined {
  let low = Infinity;
  let high = -Infinity;
  series.forEach(entry => {
    const stats = rangeStats(entry.segments, range);
    if (stats.min !== undefined && stats.max !== undefined) {
      low = Math.min(low, stats.min);
      high = Math.max(high, stats.max);
    }
  });
  if (zeroLine && low <= high) {
    low = Math.min(low, 0);
    high = Math.max(high, 0);
  }
  return low <= high ? [low, high] : undefined;
}

function usePlotModel(props: PlotProps, width: number, height: number) {
  const { series, info, extent, range, referenceId, styles: lapStyles, zeroLine, names } = props;
  const domain = useMemo(() => axisDomain(extent, range), [extent, range]);
  const yExtent = useMemo(() => valueExtent(series, range, Boolean(zeroLine)), [series, range, zeroLine]);
  const yDomain = useMemo(() => valueDomain(yExtent, info), [yExtent, info]);
  const yTicks = useMemo(() => yDomain ? valueTicks(yDomain, info) : [], [yDomain, info]);
  const xTicks = useMemo(() => domain ? positionTicks(domain) : [], [domain]);
  const yTitle = width >= axisTitleMinWidth;
  const box = plotBox(width, height, labelWidth(yTicks.map(tick => tick.label)) + (yTitle ? axisTitleRoom : 0));
  const drawn = useMemo(() => referenceFirst(series, referenceId).reverse().map(entry => ({
    entry, style: lapStyles[entry.lap.lapId], segments: visiblePoints(entry.segments, range, box.width),
  })), [series, referenceId, lapStyles, range, box.width]);
  return { domain, yDomain, yTicks, xTicks, box, drawn, names, yTitle };
}

type PlotModel = ReturnType<typeof usePlotModel>;

function usePaths(model: PlotModel, steps: boolean) {
  const { domain, yDomain, box, drawn, names } = model;
  return useMemo(() => {
    if (!domain || !yDomain) return [];
    const x = linearScale(domain, box.left, box.left + box.width);
    const y = linearScale(yDomain, box.top + box.height, box.top);
    const paths = drawn.map(({ entry, style, segments }) => {
      const end = lineEnd(segments);
      return {
        lapId: entry.lap.lapId,
        colour: style?.colour ?? seriesPalette[0],
        dash: style?.dash ?? "",
        width: style?.strokeWidth ?? 2,
        reference: style?.reference ?? false,
        label: lapChipText(entry.lap, style?.reference ?? false, names),
        end: end ? { x: Math.min(x(end.x), box.left + box.width - endLabelRoom), y: y(end.y) } : undefined,
        dots: segments.filter(points => isDot(points, x, y)).map(([point]: Point[]) => ({ x: x(point.x), y: y(point.y) })),
        paths: segments.filter(points => !isDot(points, x, y)).map(points => linePath(points, x, y, steps)),
      };
    });
    const ended = paths.flatMap(path => path.end ? [{ path, end: path.end }] : []);
    const ys = spreadLabels(ended.map(({ end }) => end.y - 6), endLabelGap, box.top + 10, box.top + box.height);
    const labels = new Map(ended.map(({ path, end }, index) => {
      const start = end.x - labelWidth([path.label]) < box.left;
      return [path.lapId, { x: start ? end.x + 6 : end.x, y: ys[index], anchor: start ? "start" as const : "end" as const }];
    }));
    return paths.map(path => ({ ...path, labelAt: labels.get(path.lapId) }));
  }, [domain, yDomain, box.left, box.top, box.width, box.height, drawn, steps, names]);
}

function PlotSvg({ props, model, width, height }: { props: PlotProps; model: PlotModel; width: number; height: number }) {
  const clipId = `plot-${useId().replace(/:/g, "")}`;
  const dotClipId = `${clipId}-dots`;
  const { domain, yDomain, yTicks, xTicks, box, yTitle } = model;
  const paths = usePaths(model, Boolean(props.info.discrete));
  if (!domain || !yDomain) return null;
  const x = linearScale(domain, box.left, box.left + box.width);
  const y = linearScale(yDomain, box.top + box.height, box.top);
  return <svg className={styles.svg} width={width} height={height} role="img" aria-label={plotCopy.image(props.title, props.axis)}>
    <defs>
      <clipPath id={clipId}><rect x={box.left} y={box.top - 4} width={box.width} height={box.height + 8} /></clipPath>
      <clipPath id={dotClipId}><rect x={box.left - dotRoom} y={box.top - dotRoom} width={box.width + dotRoom * 2} height={box.height + dotRoom * 2} /></clipPath>
    </defs>
    <rect className={styles.plotArea} x={box.left} y={box.top} width={box.width} height={box.height} />
    {yTicks.map(tick => <g key={`y${tick.value}`}>
      <line className={styles.grid} x1={box.left} x2={box.left + box.width} y1={y(tick.value)} y2={y(tick.value)} />
      <text className={styles.tick} x={box.left - 6} y={y(tick.value) + 4} textAnchor="end">{tick.label}</text>
    </g>)}
    {xTicks.map(tick => <text key={`x${tick.value}`} className={styles.tick} x={x(tick.value)} y={box.top + box.height + 16}
      textAnchor="middle">{tick.label}</text>)}
    {props.zeroLine && <line className={styles.zero} x1={box.left} x2={box.left + box.width} y1={y(0)} y2={y(0)} />}
    {yTitle && <text className={styles.axisTitle} transform={`translate(12 ${box.top + box.height / 2}) rotate(-90)`} textAnchor="middle">{props.title}</text>}
    <text className={styles.axisTitle} x={box.left + box.width} y={box.top + box.height + 34} textAnchor="end">{axisDetails(props.axis).title}</text>
    <g>
      {paths.map(path => <g key={path.lapId} data-series="">
        <g clipPath={`url(#${clipId})`}>{path.paths.map((d, index) => <path key={index} d={d} className={styles.line}
          style={{ stroke: path.colour, strokeWidth: path.width, strokeDasharray: path.dash || undefined }} />)}</g>
        <g clipPath={`url(#${dotClipId})`}>{path.dots.map((dot, index) => <circle key={`d${index}`} cx={dot.x} cy={dot.y}
          r={path.reference ? 4 : 3} className={styles.dot} style={{ fill: path.colour }} />)}</g>
      </g>)}
    </g>
    {paths.map(path => path.labelAt && <text key={`l${path.lapId}`} className={styles.endLabel} data-reference={path.reference || undefined}
      x={path.labelAt.x} y={path.labelAt.y} textAnchor={path.labelAt.anchor}>{path.label}</text>)}
  </svg>;
}

export function RangeStatsList({ props }: { props: PlotProps }) {
  const rows = useMemo(() => referenceFirst(props.series, props.referenceId).map(entry => {
    const stats = rangeStats(entry.segments, props.range);
    return {
      lapId: entry.lap.lapId, style: props.styles[entry.lap.lapId], count: formatCount(stats.count),
      label: lapChipText(entry.lap, entry.lap.lapId === props.referenceId, props.names), text: rangeStatsText(stats, props.info),
    };
  }), [props.series, props.referenceId, props.range, props.info, props.names, props.styles]);
  return <div className={styles.stats}>
    <table className={styles.statsTable}>
      <caption className={styles.statsTitle}>{plotCopy.statsTitle(rangeLabel(props.range, props.axis))}</caption>
      <thead><tr>
        <th scope="col" data-col="lap">{rangeStatsCopy.lap}</th>
        <th scope="col">{rangeStatsCopy.min}</th>
        <th scope="col">{rangeStatsCopy.max}</th>
        <th scope="col">{rangeStatsCopy.mean}</th>
        <th scope="col">{rangeStatsCopy.samples}</th>
      </tr></thead>
      <tbody>{rows.map(row => <tr key={row.lapId}>
        <th scope="row" data-col="lap">
          <svg className={styles.statsSwatch} viewBox="0 0 16 8" aria-hidden="true" focusable="false" data-series="">
            <line x1="1" y1="4" x2="15" y2="4" style={{ stroke: row.style?.colour ?? seriesPalette[0] }} strokeDasharray={row.style?.dash || undefined} />
          </svg>
          {row.label}
        </th>
        {row.text.empty
          ? <td colSpan={4} data-col="lap" data-empty="">{row.text.text}</td>
          : <><td>{row.text.min}</td><td>{row.text.max}</td><td>{row.text.mean}</td><td>{row.count}</td></>}
      </tr>)}</tbody>
    </table>
  </div>;
}

function PlotFrame({ props }: { props: PlotProps }) {
  const frameRef = useRef<HTMLDivElement>(null);
  const sliderRef = useRef<HTMLDivElement>(null);
  const { width, height } = useElementSize(frameRef);
  const model = usePlotModel(props, width, height);
  const tolerance = model.domain ? (model.domain[1] - model.domain[0]) / Math.max(1, model.box.width) * 4 : 0;
  return <>
    <div ref={frameRef} className={styles.plot} data-size={props.size}>
      {width > 0 && height > 0 && <PlotSvg props={props} model={model} width={width} height={height} />}
      {width > 0 && height > 0 && model.domain && <CursorOverlay box={model.box} width={width} height={height} domain={model.domain}
        extent={props.extent} axis={props.axis} title={props.title} cursorMode={props.cursorMode} sliderRef={sliderRef}
        onRange={props.onRange} onFocusToggle={props.onFocusToggle} onMessage={props.onMessage} />}
      {model.domain && !model.yDomain && <p className={styles.plotMessage}>{rangeStatsCopy.empty}</p>}
    </div>
    <CursorReadout series={props.series} info={props.info} axis={props.axis} title={props.title} referenceId={props.referenceId}
      names={props.names} tolerance={tolerance} sliderRef={sliderRef} />
  </>;
}

function LoadedPlot({ props }: { props: Props }) {
  const { load, ...rest } = props;
  const series = useMemo(() => load(), [load]);
  const plot: PlotProps = { ...rest, series };
  return <>
    <PlotFrame props={plot} />
    <RangeStatsList props={plot} />
  </>;
}

export function LineChartPanel(props: Props) {
  return <OffscreenPlaceholder className={styles.frame}>
    <LoadedPlot props={props} />
  </OffscreenPlaceholder>;
}
