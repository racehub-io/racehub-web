export interface VisibleRange {
  start: number;
  end: number;
}

export function itemOffsets(heights: readonly number[]): number[] {
  const offsets = new Array<number>(heights.length + 1);
  offsets[0] = 0;
  heights.forEach((height, index) => { offsets[index + 1] = offsets[index] + Math.max(0, height); });
  return offsets;
}

function indexAt(offsets: readonly number[], position: number): number {
  let low = 0;
  let high = offsets.length - 2;
  if (high < 0) return 0;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (offsets[middle] <= position) low = middle; else high = middle - 1;
  }
  return low;
}

export function visibleRange(offsets: readonly number[], scrollTop: number, viewport: number, overscan = 4): VisibleRange {
  const count = offsets.length - 1;
  if (count <= 0) return { start: 0, end: 0 };
  const first = indexAt(offsets, Math.max(0, scrollTop));
  const last = indexAt(offsets, Math.max(0, scrollTop + Math.max(0, viewport)));
  return { start: Math.max(0, first - overscan), end: Math.min(count, last + 1 + overscan) };
}

export function scrollToShow(offsets: readonly number[], index: number, scrollTop: number, viewport: number): number {
  if (index < 0 || index >= offsets.length - 1) return scrollTop;
  const top = offsets[index];
  const bottom = offsets[index + 1];
  if (top < scrollTop) return top;
  if (bottom > scrollTop + viewport) return Math.max(0, bottom - viewport);
  return scrollTop;
}
