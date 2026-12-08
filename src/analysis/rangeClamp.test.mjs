import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../server/adapters.mjs';
import {normalizeSession} from '../telemetry/data.ts';
import {axisValue, finite, numericExtent} from '../components/Canvas/LineChartPanel/analysis.ts';
import {
  axisChangedText, clampRange, normalizeRange, rangeChipText, rangeCopy, rangeFromInputs, rangeLabel,
} from './rangeClamp.ts';

async function replaySession(year) {
  const adapter = createF1Adapter();
  const rows = [];
  const recording = await readFile(new URL(`../../tests/recordings/${year}.json`, import.meta.url), 'utf8');
  for (const line of recording.trim().split(/\r?\n/)) rows.push(...adapter(Buffer.from(JSON.parse(line).message.data)).rows);
  return normalizeSession({rows, name: `F1 ${year} capture`}, 'f1');
}

const local2024 = await replaySession(2024);
const local2025 = await replaySession(2025);
const extentOf = (local, axis) => numericExtent(local.rows.map(row => axisValue(row, axis)).filter(finite));
const extent = extentOf(local2025, 'distance');
const format = value => new Intl.NumberFormat(undefined, {maximumFractionDigits: 1}).format(value);

test('a range inside the new extent is kept', () => {
  assert.ok(extent && extent[0] < extent[1]);
  const range = {x0: extent[0] + 1, x1: extent[1] - 1};
  assert.deepEqual(clampRange(range, extent, 'distance'), {kind: 'kept', range});
  assert.deepEqual(clampRange(undefined, extent, 'distance'), {kind: 'none'});
});

test('a range that overlaps the new laps is clamped to their extent', () => {
  const range = {x0: extent[0] - 500, x1: extent[0] + 100};
  const result = clampRange(range, extent, 'distance');
  assert.equal(result.kind, 'clamped');
  assert.deepEqual(result.range, {x0: extent[0], x1: extent[0] + 100});
  assert.equal(result.message, `Range set to ${format(extent[0])}-${format(extent[0] + 100)} m to fit the new laps.`);
});

test('a range the new laps do not cover is cleared with the message', () => {
  const range = {x0: extent[1] + 100, x1: extent[1] + 200};
  assert.deepEqual(clampRange(range, extent, 'distance'), {
    kind: 'cleared', message: `Range cleared: the new laps do not cover ${format(range.x0)}-${format(range.x1)} m.`,
  });
  assert.equal(extentOf(local2024, 'distance'), undefined);
  assert.equal(clampRange(range, extentOf(local2024, 'distance'), 'distance').kind, 'cleared');
  const timeExtent = extentOf(local2025, 'time');
  const late = {x0: timeExtent[1] + 1, x1: timeExtent[1] + 2};
  assert.match(clampRange(late, timeExtent, 'time').message, /^Range cleared: the new laps do not cover .+ s\.$/);
});

test('range labels, drag order and typed inputs', () => {
  assert.equal(rangeChipText(undefined, 'distance'), 'Range: Full lap');
  assert.equal(rangeLabel(undefined, 'time'), rangeCopy.fullLap);
  assert.equal(rangeChipText({x0: 1200, x1: 1850}, 'distance'), 'Range 1,200-1,850 m');
  assert.equal(rangeChipText({x0: -50, x1: -10}, 'distance'), 'Range -50 to -10 m');
  assert.equal(rangeLabel({x0: 1.5, x1: 12.25}, 'time'), '1.5-12.25 s');
  assert.deepEqual(normalizeRange(extent[1] - 10, extent[0] + 10, extent), {x0: extent[0] + 10, x1: extent[1] - 10});
  assert.equal(normalizeRange(extent[0], extent[0], extent), undefined);
  assert.equal(normalizeRange(Number.NaN, 1), undefined);
  assert.deepEqual(rangeFromInputs('', '', extent), {range: {x0: extent[0], x1: extent[1]}});
  assert.deepEqual(rangeFromInputs('', String(extent[0] + 100), extent), {range: {x0: extent[0], x1: extent[0] + 100}});
  assert.deepEqual(rangeFromInputs('abc', '', extent), {error: rangeCopy.notNumber});
  assert.deepEqual(rangeFromInputs(String(extent[1]), String(extent[0]), extent), {error: rangeCopy.order});
  assert.deepEqual(rangeFromInputs(String(extent[1] + 1), String(extent[1] + 2), extent), {error: rangeCopy.outside});
  assert.equal(axisChangedText('time', {range: true, cursor: true}), 'Axis changed to Lap time (s). The range and cursor were cleared.');
  assert.equal(axisChangedText('distance', {range: false, cursor: true}), 'Axis changed to Distance (m). The cursor was cleared.');
  assert.equal(axisChangedText('distance', {range: false, cursor: false}), 'Axis changed to Distance (m).');
});
