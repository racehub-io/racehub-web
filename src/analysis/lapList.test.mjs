import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../server/adapters.mjs';
import {normalizeSession} from '../telemetry/data.ts';
import {chipFocusTarget, driverOptions, edgeLapIndex, filterLaps, groupByDriver, hasCompleteValid, lapCountText, lapListItems, nextLapIndex} from './lapList.ts';
import {sharedNames} from './lapLabels.ts';

async function replaySession(year) {
  const adapter = createF1Adapter();
  const rows = [];
  const recording = await readFile(new URL(`../../tests/recordings/${year}.json`, import.meta.url), 'utf8');
  for (const line of recording.trim().split(/\r?\n/)) rows.push(...adapter(Buffer.from(JSON.parse(line).message.data)).rows);
  return normalizeSession({rows, name: `F1 ${year} capture`}, 'f1');
}

const local2024 = await replaySession(2024);
const local2025 = await replaySession(2025);
const filter = {query: '', driver: '', completeValidOnly: false, order: 'recording'};

test('laps group by the driver label: recorded names, else the car slot', () => {
  const groups = groupByDriver(local2025.laps, 'recording');
  assert.equal(groups.length, local2025.participants.length);
  assert.deepEqual([...new Set(groups.map(group => group.label))].sort(), ['Player', 'Powerware']);
  assert.deepEqual(groupByDriver(local2024.laps, 'recording').map(group => group.label), ['Car slot 19']);
  assert.deepEqual(driverOptions(local2024.laps), [{value: local2024.laps[0].participantId, label: 'Car slot 19'}]);
});

test('drivers with the same recorded name get distinct groups and Driver options', () => {
  const names = sharedNames(local2025.laps);
  const labels = groupByDriver(local2025.laps, 'recording', names).map(group => group.label);
  assert.equal(new Set(labels).size, local2025.participants.length);
  assert.ok(labels.includes('Player (Car slot 0)') && labels.includes('Player (Car slot 5)') && labels.includes('Powerware'));
  const options = driverOptions(local2025.laps, names);
  assert.equal(new Set(options.map(option => option.label)).size, options.length);
  const slot3 = filterLaps(local2025.laps, {...filter, query: 'car slot 3'}, names);
  assert.deepEqual(slot3.map(lap => lap.participantId.split(':').pop()), ['3']);
});

test('a removed chip hands focus to the next chip, else the previous one', () => {
  const ids = local2025.laps.slice(0, 3).map(lap => lap.lapId);
  assert.equal(chipFocusTarget(ids, ids[0]), ids[1]);
  assert.equal(chipFocusTarget(ids, ids[1]), ids[2]);
  assert.equal(chipFocusTarget(ids, ids[2]), ids[1]);
  assert.equal(chipFocusTarget([ids[0]], ids[0]), undefined);
  assert.equal(chipFocusTarget(ids, 'absent-lap'), undefined);
});

test('the flat list puts each driver header before its laps; keys move between laps only', () => {
  const items = lapListItems(groupByDriver(local2025.laps, 'recording'));
  assert.equal(items.filter(item => item.kind === 'driver').length, 7);
  assert.equal(items.filter(item => item.kind === 'lap').length, local2025.laps.length);
  assert.equal(items[0].kind, 'driver');
  assert.equal(edgeLapIndex(items, 'first'), 1);
  assert.equal(nextLapIndex(items, 1, 1), 3);
  assert.equal(nextLapIndex(items, 3, -1), 1);
  assert.equal(nextLapIndex(items, 1, -1), undefined);
  assert.equal(edgeLapIndex(items, 'last'), items.length - 1);
});

test('search, driver and complete-only filters; count text', () => {
  assert.equal(filterLaps(local2025.laps, {...filter, query: 'powerware'}).length, 1);
  assert.equal(filterLaps(local2025.laps, {...filter, query: 'lap 2'}).length, local2025.laps.length);
  assert.equal(filterLaps(local2024.laps, {...filter, query: 'slot 19'}).length, 1);
  assert.equal(filterLaps(local2025.laps, {...filter, driver: local2025.laps[0].participantId}).length, 1);
  assert.equal(hasCompleteValid(local2025.laps), false);
  assert.equal(filterLaps(local2025.laps, {...filter, completeValidOnly: true}).length, 0);
  assert.equal(lapCountText(7, 7, 2), '7 lap segments - 2 selected');
  assert.equal(lapCountText(1, 7, 0), '1 of 7 lap segments - 0 selected');
  assert.equal(lapCountText(1, 1, 1), '1 lap segment - 1 selected');
});
