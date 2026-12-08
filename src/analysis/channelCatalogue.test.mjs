import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../server/adapters.mjs';
import {normalizeSession} from '../telemetry/data.ts';
import {channelSegments, lapRows, recordedChannels} from '../components/Canvas/LineChartPanel/analysis.ts';
import {
  buildChannelCatalogue, catalogueCopy, channelAvailability, channelGroup, channelGroups, chartReasons,
  groupLapRows, indexLapChannels, recommendedChannels, recommendedKeys, resolveChartChannel, searchCatalogue,
} from './channelCatalogue.ts';
import {channelDetails} from './channelInfo.ts';

async function replaySession(year) {
  const adapter = createF1Adapter();
  const rows = [];
  const recording = await readFile(new URL(`../../tests/recordings/${year}.json`, import.meta.url), 'utf8');
  for (const line of recording.trim().split(/\r?\n/)) rows.push(...adapter(Buffer.from(JSON.parse(line).message.data)).rows);
  return normalizeSession({rows, name: `F1 ${year} capture`}, 'f1');
}

const local2024 = await replaySession(2024);
const local2025 = await replaySession(2025);
const laps2024 = groupLapRows(local2024.rows, local2024.laps);
const laps2025 = groupLapRows(local2025.rows, local2025.laps);

test('groups keep the spec order and the recommended channels come first', () => {
  assert.deepEqual(channelGroups.map(group => group.label),
    ['Driver inputs', 'Speed and engine', 'Tyres', 'Brakes', 'Timing and position', 'Other channels', 'Context']);
  assert.equal(channelGroups.find(group => group.id === 'context').heading, 'Context - not a driving measurement');
  assert.deepEqual([...recommendedChannels], ['speed', 'throttle', 'brake', 'steer', 'gear', 'engine_rpm']);
  const catalogue = buildChannelCatalogue(indexLapChannels(laps2025), 'distance', 'f1');
  assert.deepEqual(catalogue.recommended.map(item => item.key), ['speed', 'throttle', 'brake', 'steer', 'gear', 'engine_rpm']);
  assert.deepEqual(catalogue.recommended.map(item => item.info.label), ['Speed', 'Throttle', 'Brake', 'Steering', 'Gear', 'Engine speed']);
  const order = channelGroups.map(group => group.id);
  const shown = catalogue.groups.map(group => group.id);
  assert.deepEqual(shown, order.filter(id => shown.includes(id)));
  for (const group of catalogue.groups) {
    assert.ok(group.items.length > 0);
    assert.ok(group.items.every(item => item.group === group.id));
  }
  assert.equal(channelGroup('throttle'), 'inputs');
  assert.equal(channelGroup('speed'), 'engine');
  assert.equal(channelGroup('tyre_surface_temperature_FL'), 'tyres');
  assert.equal(channelGroup('brake_temperature_FL'), 'brakes');
  assert.equal(channelGroup('lap_distance'), 'timing');
  assert.equal(channelGroup('track_length'), 'context');
  assert.equal(channelGroup('setup_front_wing'), 'context');
  assert.equal(channelGroup('lap_source_time'), 'context');
  assert.equal(channelGroup('g_lateral'), 'other');
  const context = catalogue.groups.find(group => group.id === 'context');
  assert.ok(context.items.some(item => item.key === 'track_length'));
  assert.ok(context.items.some(item => item.key === 'setup_front_wing'));
});

test('availability per axis names the missing lap distance for the car slot 19 speed row', () => {
  assert.equal(laps2024.length, 1);
  const [entry] = laps2024;
  assert.ok(entry.rows.some(row => row.speed === 0));
  assert.ok(entry.rows.every(row => row.lap_distance === undefined && row.lap_time === undefined));
  const index = indexLapChannels(laps2024);
  const distance = channelAvailability(index, 'speed', 'distance');
  assert.equal(distance.state, 'no-axis');
  assert.equal(distance.drawableLaps, 0);
  assert.equal(distance.valuedLaps, 1);
  assert.match(distance.text, /no lap distance/);
  assert.equal(distance.text, 'Values, but no lap distance or lap time in the same rows.');
  const time = channelAvailability(index, 'speed', 'time');
  assert.equal(time.state, 'no-axis');
  assert.equal(time.text, 'Values, but no lap time or lap distance in the same rows.');
  assert.deepEqual(chartReasons(distance, channelDetails('speed', 'f1')), {
    headline: 'No Speed line for these laps.',
    lines: ['Car slot 19 segment from 11.991 s: Speed values have no lap distance in the same rows. Lap time has none either.'],
  });
  const absent = channelAvailability(index, 'absent-channel', 'distance');
  assert.equal(absent.state, 'none');
  assert.equal(absent.text, catalogueCopy.noValues);
  assert.deepEqual(chartReasons(absent, channelDetails('absent-channel')).lines, ['Car slot 19 segment from 11.991 s: no Absent-channel values.']);
  assert.equal(channelAvailability([], 'speed', 'distance').text, catalogueCopy.noLap);
});

test('availability counts the laps that can draw a recorded point', () => {
  const index = indexLapChannels(laps2025);
  const speed = channelAvailability(index, 'speed', 'distance');
  const withSpeed = laps2025.filter(entry => entry.rows.some(row => typeof row.speed === 'number')).length;
  assert.ok(withSpeed > 0 && withSpeed < laps2025.length);
  assert.equal(speed.state, 'drawable');
  assert.equal(speed.text, `Values in ${withSpeed} of ${laps2025.length} laps`);
  const position = channelAvailability(index, 'car_position', 'time');
  assert.equal(position.text, `Values in ${laps2025.length} of ${laps2025.length} laps`);
  for (const axis of ['distance', 'time']) {
    for (const key of recordedChannels(local2025.rows.concat(local2024.rows))) {
      const availability = channelAvailability(indexLapChannels([...laps2024, ...laps2025]), key, axis);
      availability.laps.forEach((lap, position) => {
        const rows = [...laps2024, ...laps2025][position].rows;
        assert.equal(lap.state === 'drawable', channelSegments(rows, axis, key).length > 0, `${key} on ${axis}`);
      });
    }
  }
});

test('the one-pass index matches lapRows and recordedChannels', () => {
  for (const local of [local2024, local2025]) {
    const grouped = groupLapRows(local.rows, local.laps);
    grouped.forEach(entry => assert.deepEqual(entry.rows, lapRows(local.rows, entry.lap)));
    const catalogue = buildChannelCatalogue(indexLapChannels(grouped), 'distance', 'f1');
    assert.deepEqual(catalogue.keys, recordedChannels(local.rows));
    assert.equal(catalogue.items.length, catalogue.keys.length);
    assert.equal(catalogue.lapCount, local.laps.length);
  }
  assert.deepEqual(groupLapRows(local2025.rows, []), []);
});

test('search uses labels and keys; steering falls back to the recorded angle', () => {
  const catalogue = buildChannelCatalogue(indexLapChannels(laps2025), 'distance', 'f1');
  const byLabel = searchCatalogue(catalogue, '  Engine SPEED ').flatMap(group => group.items.map(item => item.key));
  assert.deepEqual(byLabel, ['engine_rpm']);
  const byKey = searchCatalogue(catalogue, 'rpm').flatMap(group => group.items.map(item => item.key));
  assert.ok(byKey.includes('engine_rpm'));
  assert.equal(searchCatalogue(catalogue, '').length, catalogue.groups.length);
  assert.deepEqual(searchCatalogue(catalogue, 'absent-channel'), []);
  assert.equal(resolveChartChannel('steer', ['steer_angle']), 'steer_angle');
  assert.equal(resolveChartChannel('steer', ['steer', 'steer_angle']), 'steer');
  assert.deepEqual(recommendedKeys(['steer_angle', 'speed']), ['speed', 'steer_angle']);
});
