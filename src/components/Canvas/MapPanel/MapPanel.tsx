import React, { useMemo, useRef, useState } from "react";
import { Button } from "../../ui";
import type { Domain } from "../../../analysis/axisTicks";
import { analyseIds } from "../../../analysis/useAnalyseView";
import { referenceFirst } from "../../../analysis/cursorReadout";
import { lapChipText } from "../../../analysis/lapLabels";
import { cursorPoints, inRange, mapBounds, mapCopy, pointAt, thinPoints } from "../../../analysis/mapEligibility";
import type { MapPoint, MapTrack } from "../../../analysis/mapEligibility";
import type { SeriesStyle } from "../../../analysis/seriesColours";
import { useCursorX } from "../../../analysis/cursorStore";
import { useElementSize } from "../../../analysis/useElementSize";
import { seriesPalette } from "../../../styles/series";
import { DataPanelBox } from "../DataPanelBox";
import { OffscreenPlaceholder } from "../OffscreenPlaceholder";
import type { Props, View } from "./MapPanel.types";
import styles from "./MapPanel.module.scss";

const fitted: View = { zoom: 1, panX: 0, panY: 0 };
const zoomLimits = [0.25, 16] as const;

interface ViewBox { x: number; y: number; width: number; height: number; unit: number }

function viewBox(bounds: NonNullable<ReturnType<typeof mapBounds>>, view: View, width: number, height: number): ViewBox {
  const spanX = Math.max(bounds.x[1] - bounds.x[0], 1);
  const spanY = Math.max(bounds.y[1] - bounds.y[0], 1);
  const ratio = Math.max(width, 1) / Math.max(height, 1);
  const viewWidth = Math.max(spanX, spanY * ratio) * 1.1 / view.zoom;
  const viewHeight = viewWidth / ratio;
  const centerX = (bounds.x[0] + bounds.x[1]) / 2 + view.panX * spanX;
  const centerY = (bounds.y[0] + bounds.y[1]) / 2 + view.panY * spanY;
  return { x: centerX - viewWidth / 2, y: centerY - viewHeight / 2, width: viewWidth, height: viewHeight, unit: viewWidth / Math.max(width, 1) };
}

const pointsText = (points: readonly MapPoint[]) => points.map(point => `${point.x},${point.y}`).join(" ");

function useMapView() {
  const [view, setView] = useState<View>(fitted);
  const zoom = (factor: number) => setView(value => ({ ...value, zoom: Math.min(zoomLimits[1], Math.max(zoomLimits[0], value.zoom * factor)) }));
  const pan = (x: number, y: number) => setView(value => ({ ...value, panX: value.panX + x / value.zoom, panY: value.panY + y / value.zoom }));
  return { view, zoom, pan, fit: () => setView(fitted) };
}

function MapCursor({ tracks, styles: lapStyles, unit, domain }: { tracks: MapTrack[]; styles: Record<string, SeriesStyle>; unit: number; domain?: Domain }) {
  const cursor = useCursorX();
  const runs = useMemo(() => tracks.map(track => ({ lapId: track.lap.lapId, runs: cursorPoints(track) })), [tracks]);
  const tolerance = domain ? (domain[1] - domain[0]) / 100 : 0;
  if (cursor === undefined) return null;
  return <g data-series="">
    {runs.map(track => {
      const point = pointAt(track.runs, cursor, tolerance);
      return point && <circle key={track.lapId} cx={point.x} cy={point.y} r={unit * 6} className={styles.cursor}
        style={{ fill: lapStyles[track.lapId]?.colour ?? seriesPalette[0] }} />;
    })}
  </g>;
}

function MapPlot({ tracks, names, styles: lapStyles, referenceId, range, domain }: Pick<Props, "tracks" | "names" | "styles" | "referenceId" | "range" | "domain">) {
  const frameRef = useRef<HTMLDivElement>(null);
  const { width, height } = useElementSize(frameRef);
  const { view, zoom, pan, fit } = useMapView();
  const shown = useMemo(() => referenceFirst(tracks, referenceId).reverse()
    .map(track => ({ track, groups: track.groups.map(points => thinPoints(points)) })), [tracks, referenceId]);
  const bounds = useMemo(() => mapBounds(tracks), [tracks]);
  const box = bounds && width > 0 && height > 0 ? viewBox(bounds, view, width, height) : undefined;
  return <div className={styles.panel}>
    <div ref={frameRef} className={styles.map}>
      {box && <svg width={width} height={height} viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`} role="img" aria-label={mapCopy.label}>
        {shown.map(({ track, groups }) => {
          const style = lapStyles[track.lap.lapId];
          const colour = style?.colour ?? seriesPalette[0];
          const first = track.groups[0]?.[0];
          return <g key={track.lap.lapId} data-series="">
            {groups.map((points, index) => points.length > 1
              ? <polyline key={index} points={pointsText(points)} className={styles.path} data-dimmed={range ? "" : undefined}
                style={{ stroke: colour, strokeWidth: style?.strokeWidth ?? 2, strokeDasharray: style?.dash || undefined }} />
              : <circle key={index} cx={points[0].x} cy={points[0].y} r={box.unit * 3} style={{ fill: colour }} />)}
            {range && groups.flatMap((points, index) => inRange(points, range).map((run, part) => run.length > 1
              ? <polyline key={`r${index}-${part}`} points={pointsText(run)} className={styles.rangePath} style={{ stroke: colour }} />
              : <circle key={`r${index}-${part}`} cx={run[0].x} cy={run[0].y} r={box.unit * 3} style={{ fill: colour }} />))}
            {first && <circle cx={first.x} cy={first.y} r={box.unit * 7} className={styles.first} style={{ stroke: colour }}>
              <title>{`${lapChipText(track.lap, track.lap.lapId === referenceId, names)}: ${mapCopy.firstPoint}`}</title>
            </circle>}
          </g>;
        })}
        <MapCursor tracks={tracks} styles={lapStyles} unit={box.unit} domain={domain} />
      </svg>}
    </div>
    <div className={styles.controls} role="group" aria-label={mapCopy.controls}>
      <Button variant="secondary" aria-label={mapCopy.zoomIn} onClick={() => zoom(1.25)}>+</Button>
      <Button variant="secondary" aria-label={mapCopy.zoomOut} onClick={() => zoom(1 / 1.25)}>-</Button>
      <Button variant="secondary" aria-label={mapCopy.panLeft} onClick={() => pan(-0.1, 0)}>←</Button>
      <Button variant="secondary" aria-label={mapCopy.panUp} onClick={() => pan(0, -0.1)}>↑</Button>
      <Button variant="secondary" aria-label={mapCopy.panDown} onClick={() => pan(0, 0.1)}>↓</Button>
      <Button variant="secondary" aria-label={mapCopy.panRight} onClick={() => pan(0.1, 0)}>→</Button>
      <Button variant="secondary" onClick={fit}>{mapCopy.fit}</Button>
    </div>
    <ul className={styles.legend}>
      {referenceFirst(tracks, referenceId).map(track => <li key={track.lap.lapId}>
        <svg viewBox="0 0 16 8" aria-hidden="true" focusable="false" data-series="">
          <line x1="1" y1="4" x2="15" y2="4" style={{ stroke: lapStyles[track.lap.lapId]?.colour ?? seriesPalette[0] }}
            strokeDasharray={lapStyles[track.lap.lapId]?.dash || undefined} />
        </svg>
        {lapChipText(track.lap, track.lap.lapId === referenceId, names)}
      </li>)}
      <li><span className={styles.firstKey} aria-hidden="true" />{mapCopy.firstPoint}</li>
    </ul>
  </div>;
}

export function MapPanel(props: Props) {
  const { map, phone, focused, collapsed, status, statusText } = props;
  const title = <span id={analyseIds.panelTitle("map")} tabIndex={-1} className={styles.title}>{mapCopy.title}</span>;
  return <div className={styles.slot} data-chart="map">
    <DataPanelBox title={title} titleText={mapCopy.title} subtitle={map.partial ? <p>{map.partial}</p> : undefined}
      collapsed={collapsed} focused={focused} compact={phone} status={status} statusText={statusText}
      onToggleCollapse={props.onToggleCollapse} onToggleFocus={props.onToggleFocus} onRemove={props.onRemove}>
      <OffscreenPlaceholder className={styles.frame}>
        <MapPlot tracks={props.tracks} names={props.names} styles={props.styles} referenceId={props.referenceId} range={props.range}
          domain={props.domain} />
      </OffscreenPlaceholder>
    </DataPanelBox>
  </div>;
}
