import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../server/adapters.mjs';
import {normalizeSession} from '../telemetry/data.ts';
import {channelSegments, lapRows} from '../components/Canvas/LineChartPanel/analysis.ts';
import {channelDetails} from './channelInfo.ts';
import {rangeStats, rangeStatsCopy, rangeStatsText} from './rangeStats.ts';

async function replaySession(year) {
  const adapter = createF1Adapter();
  const rows = [];
  const recording = await readFile(new URL(`../../tests/recordings/${year}.json`, import.meta.url), 'utf8');
  for (const line of recording.trim().split(/\r?\n/)) rows.push(...adapter(Buffer.from(JSON.parse(line).message.data)).rows);
  return normalizeSession({rows, name: `F1 ${year} capture`}, 'f1');
}

const local2025 = await replaySession(2025);
const segmentsFor = channel => local2025.laps.flatMap(lap => channelSegments(lapRows(local2025.rows, lap), 'distance', channel));
const distances = local2025.rows.map(row => row.lap_distance).sort((left, right) => left - right);

test('min, max, mean and count come from recorded points in the range only', () => {
  const range = {x0: distances[1], x1: distances[distances.length - 2]};
  const recorded = local2025.rows.filter(row => row.lap_distance >= range.x0 && row.lap_distance <= range.x1).map(row => row.car_position);
  assert.ok(recorded.length > 1 && recorded.length < local2025.rows.length);
  const stats = rangeStats(segmentsFor('car_position'), range);
  assert.equal(stats.count, recorded.length);
  assert.equal(stats.min, Math.min(...recorded));
  assert.equal(stats.max, Math.max(...recorded));
  assert.equal(stats.mean, recorded.reduce((total, value) => total + value, 0) / recorded.length);
  const full = rangeStats(segmentsFor('car_position'));
  assert.equal(full.count, local2025.rows.length);
  const text = rangeStatsText(stats, channelDetails('car_position', 'f1'));
  assert.equal(text.empty, false);
  assert.equal(text.count, `${recorded.length} samples`);
  assert.equal(text.min, String(Math.min(...recorded)));
});

test('a recorded zero is a value', () => {
  const brake = segmentsFor('brake');
  assert.ok(brake.flat().length > 0 && brake.flat().every(point => point.y === 0));
  const stats = rangeStats(brake);
  assert.equal(stats.count, brake.flat().length);
  assert.equal(stats.min, 0);
  assert.equal(stats.mean, 0);
  const text = rangeStatsText(stats, channelDetails('brake', 'f1'));
  assert.equal(text.min, '0.0 %');
  assert.equal(rangeStatsText({count: 1, min: 312.456, max: 312.456, mean: 312.456}, channelDetails('speed', 'f1')).min, '312.5 km/h');
  assert.equal(rangeStatsText({count: 1, min: 11234.6, max: 11234.6, mean: 11234.6}, channelDetails('engine_rpm', 'f1')).min, '11,235 rpm');
  assert.equal(text.count, '1 sample');
});

test('a range without recorded points says so instead of showing zero', () => {
  const below = {x0: distances[0] - 2, x1: distances[0] - 1};
  const stats = rangeStats(segmentsFor('car_position'), below);
  assert.deepEqual(stats, {count: 0});
  assert.deepEqual(rangeStatsText(stats, channelDetails('car_position', 'f1')), {empty: true, text: 'No samples in this range'});
  assert.equal(rangeStatsCopy.empty, 'No samples in this range');
  assert.deepEqual(rangeStats(segmentsFor('absent-channel')), {count: 0});
});
