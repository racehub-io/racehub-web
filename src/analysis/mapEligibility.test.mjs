import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../server/adapters.mjs';
import {normalizeSession} from '../telemetry/data.ts';
import {groupLapRows} from './channelCatalogue.ts';
import {cursorPoints, inRange, mapBounds, mapCopy, mapEligibility, mapTracks, pointAt, thinPoints} from './mapEligibility.ts';

async function replaySession(year) {
  const adapter = createF1Adapter();
  const rows = [];
  const recording = await readFile(new URL(`../../tests/recordings/${year}.json`, import.meta.url), 'utf8');
  for (const line of recording.trim().split(/\r?\n/)) rows.push(...adapter(Buffer.from(JSON.parse(line).message.data)).rows);
  return normalizeSession({rows, name: `F1 ${year} capture`}, 'f1');
}

const local2024 = await replaySession(2024);
const local2025 = await replaySession(2025);

test('fixture laps without world coordinates give the no-coordinates reason, iRacing its own', () => {
  const tracks = mapTracks(groupLapRows(local2024.rows, local2024.laps), 'distance');
  assert.ok(tracks.every(track => track.groups.length === 0));
  assert.deepEqual(mapEligibility(tracks, 'f1'), {eligible: false, reason: mapCopy.noCoordinates});
  assert.deepEqual(mapEligibility(tracks, 'iracing'), {eligible: false, reason: 'Map: iRacing sends no world coordinates.'});
  assert.deepEqual(mapEligibility([], 'f1'), {eligible: false, reason: 'Map: needs a lap.'});
  assert.deepEqual(mapEligibility([], 'iracing'), {eligible: false, reason: mapCopy.needsLap});
});

test('one recorded point per lap gives no path', () => {
  const laps = groupLapRows(local2025.rows, local2025.laps);
  const tracks = mapTracks(laps, 'distance');
  assert.ok(tracks.every(track => track.groups.flat().length === 1));
  assert.deepEqual(mapEligibility(tracks, 'f1'), {eligible: false, reason: 'Map: only one recorded point per lap. No path to draw.'});
  const [track] = tracks;
  const [row] = laps[0].rows;
  assert.deepEqual(track.groups[0][0].x, row.world_x);
  assert.deepEqual(track.groups[0][0].y, -row.world_z);
  assert.ok(mapBounds(tracks));
});

test('display thinning keeps recorded points and the last one; cursor lookups do not extrapolate', () => {
  const points = Array.from({length: 10}, (_, index) => ({x: index, y: index * 2, at: index * 10}));
  const thinned = thinPoints(points, 4);
  assert.ok(thinned.every(point => points.includes(point)));
  assert.equal(thinned[thinned.length - 1], points[9]);
  const sorted = cursorPoints({lap: local2025.laps[0], groups: [points]});
  assert.equal(pointAt(sorted, 44), points[4]);
  assert.equal(pointAt(sorted, 95), undefined);
  assert.deepEqual(inRange(points, {x0: 20, x1: 40}).map(run => run.length), [3]);
});

test('the map cursor shows no point inside a coordinate gap', () => {
  const rows = [];
  for (let distance = 0; distance <= 2000; distance += 100) {
    const gap = distance > 500 && distance < 1500;
    rows.push({sessionTime: distance / 50, lapId: 'A', participantId: 'p', lap_distance: distance, lap_time: distance * 20,
      ...(gap ? {} : {world_x: distance, world_z: distance / 2})});
  }
  const [track] = mapTracks([{lap: {lapId: 'A', participantId: 'p'}, rows}], 'distance');
  const runs = cursorPoints(track);
  assert.deepEqual(runs.map(run => [run[0].at, run[run.length - 1].at]), [[0, 500], [1500, 2000]]);
  assert.equal(pointAt(runs, 1000), undefined);
  assert.equal(pointAt(runs, 900), undefined);
  assert.equal(pointAt(runs, 1600).at, 1600);
  assert.equal(pointAt(runs, 520), undefined);
  assert.equal(pointAt(runs, 520, 20).at, 500);
  assert.equal(pointAt(runs, 2010, 20).at, 2000);
});
