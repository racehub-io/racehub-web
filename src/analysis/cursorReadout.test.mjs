import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../server/adapters.mjs';
import {normalizeSession} from '../telemetry/data.ts';
import {channelDetails} from './channelInfo.ts';
import {readout, readoutCopy, readoutLines, readoutSentence, referenceFirst, sampleAt, sampleText} from './cursorReadout.ts';

async function replaySession(year) {
  const adapter = createF1Adapter();
  const rows = [];
  const recording = await readFile(new URL(`../../tests/recordings/${year}.json`, import.meta.url), 'utf8');
  for (const line of recording.trim().split(/\r?\n/)) rows.push(...adapter(Buffer.from(JSON.parse(line).message.data)).rows);
  return normalizeSession({rows, name: `F1 ${year} capture`}, 'f1');
}

const local2025 = await replaySession(2025);
const [first, second] = local2025.laps;
const distance = channelDetails('lap_distance', 'f1');

test('a cursor inside a segment reads the nearest recorded point; between segments it is a gap', () => {
  const segments = [[{x: 0, y: 0}, {x: 10, y: 10}], [{x: 30, y: 30}, {x: 40, y: 40}]];
  assert.deepEqual(sampleAt(segments, 8), {state: 'value', point: {x: 10, y: 10}});
  assert.deepEqual(sampleAt(segments, 20), {state: 'gap'});
  assert.deepEqual(sampleAt(segments, 50), {state: 'outside'});
  assert.deepEqual(sampleAt([[{x: 5, y: 1}]], 5.5, 1), {state: 'value', point: {x: 5, y: 1}});
  assert.deepEqual(sampleAt([[{x: 5, y: 1}]], 7, 1), {state: 'outside'});
  assert.equal(sampleText({state: 'gap'}, distance), 'no sample here (gap)');
  assert.equal(sampleText({state: 'value', point: {x: 0, y: 0}}, distance), '0.0 m');
});

test('readouts put the reference first and use lap labels, never lap IDs', () => {
  const series = [
    {lap: first, segments: [[{x: 0, y: 0}]]},
    {lap: second, segments: [[{x: 0, y: 0}, {x: 10, y: 10}], [{x: 30, y: 30}]]},
  ];
  const lines = readoutLines(series, 20, distance, second.lapId);
  assert.equal(lines[0].reference, true);
  assert.equal(lines[0].label, 'REF Player L2');
  assert.equal(lines[0].text, 'REF Player L2: no sample here (gap)');
  assert.equal(lines[1].text, 'Player L2: no sample here');
  assert.ok(lines.every(line => !line.text.includes(first.lapId) && !line.text.includes(second.lapId)));
  const value = readout(series, 0, 'distance', distance, first.lapId);
  assert.equal(value.xText, 'x = 0.0 m');
  assert.equal(value.lines[0].text, 'REF Player L2 0.0 m');
  assert.equal(readoutSentence('Lap distance (m)', value), 'Lap distance (m). At cursor x = 0.0 m. REF Player L2 0.0 m. Player L2 0.0 m.');
  assert.deepEqual(referenceFirst([{lap: first}, {lap: second}], 'missing').map(entry => entry.lap.lapId), [first.lapId, second.lapId]);
  assert.equal(readoutCopy.gap, 'no sample here (gap)');
});
