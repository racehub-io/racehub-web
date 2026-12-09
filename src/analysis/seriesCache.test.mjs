import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../server/adapters.mjs';
import {normalizeSession} from '../telemetry/data.ts';
import {channelSegments, deltaSegments} from '../components/Canvas/LineChartPanel/analysis.ts';
import {groupLapRows} from './channelCatalogue.ts';
import {createSeriesCache} from './seriesCache.ts';

const adapter = createF1Adapter();
const rows = [];
const recording = await readFile(new URL('../../tests/recordings/2025.json', import.meta.url), 'utf8');
for (const line of recording.trim().split(/\r?\n/)) rows.push(...adapter(Buffer.from(JSON.parse(line).message.data)).rows);
const local = normalizeSession({rows, name: 'F1 2025 capture'}, 'f1');
const laps = groupLapRows(local.rows, local.laps);

test('channel series equal channelSegments per lap and are computed once', () => {
  const cache = createSeriesCache(laps, 'distance');
  const speed = cache.channel('speed');
  assert.equal(speed.length, laps.length);
  speed.forEach((entry, index) => assert.deepEqual(entry.segments, channelSegments(laps[index].rows, 'distance', 'speed')));
  assert.equal(cache.channel('speed'), speed);
});

test('delta series leave out the reference and match deltaSegments', () => {
  const cache = createSeriesCache(laps, 'distance');
  const reference = laps[0];
  const delta = cache.delta(reference.lap.lapId);
  assert.equal(delta.length, laps.length - 1);
  assert.ok(delta.every(entry => entry.lap.lapId !== reference.lap.lapId));
  delta.forEach(entry => assert.deepEqual(entry.segments, deltaSegments(laps.find(item => item.lap === entry.lap).rows, reference.rows, 'distance')));
  assert.deepEqual(cache.delta(undefined), []);
});
