import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {F1TelemetryClient} from '@racehub-io/f1-telemetry-client';
import {createF1Adapter} from '../../server/adapters.mjs';
import {normalizeSession} from '../telemetry/data.ts';
import {lapRows} from '../components/Canvas/LineChartPanel/analysis.ts';
import {
  lapRowName, lapState, lapStateCopy, lapTimeText, parquetReportsValidity, previewLapId, referenceNotes, rowsReportPitStatus, rowsReportValidity,
} from './lapStates.ts';
import {lapLabel} from './lapLabels.ts';

async function readPackets(year) {
  const recording = await readFile(new URL(`../../tests/recordings/${year}.json`, import.meta.url), 'utf8');
  return recording.trim().split(/\r?\n/).map(line => Buffer.from(JSON.parse(line).message.data));
}

async function replaySession(year) {
  const adapter = createF1Adapter();
  const rows = (await readPackets(year)).flatMap(buffer => adapter(buffer).rows);
  return normalizeSession({rows, name: `F1 ${year} capture`}, 'f1');
}

const local2024 = await replaySession(2024);
const local2025 = await replaySession(2025);
const [slot19] = local2024.laps;
const [first2025] = local2025.laps;
const json = rows => ({simulator: 'f1', format: 'json', validityReported: rowsReportValidity(rows), pitStatusReported: rowsReportPitStatus(rows)});
const motionTime = (await readPackets(2024)).map(buffer => F1TelemetryClient.parseBufferMessage(buffer, true))
  .find(packet => packet?.packetID === 'motion' && String(packet.packetData.data.m_header.m_sessionUID) === slot19.sessionId)
  .packetData.data.m_header.m_sessionTime;

test('a one-row segment is partial with one sample', () => {
  const rows = lapRows(local2025.rows, first2025);
  assert.equal(first2025.rowCount, 1);
  assert.equal(first2025.isComplete, false);
  const state = lapState(first2025, json(rows));
  assert.equal(state.timeText, 'Partial - one sample');
  assert.equal(state.partialText, lapStateCopy.oneSample);
  assert.equal(state.oneSample, true);
  assert.equal(state.recordedSeconds, 0);
  assert.deepEqual(state.flags, ['partial']);
  assert.equal(state.validity, 'valid');
  assert.equal(state.validityText, undefined);
});

test('a session without a validity field says Validity not reported', () => {
  const rows = lapRows(local2024.rows, slot19);
  assert.equal(rowsReportValidity(rows), false);
  assert.equal(rowsReportValidity(lapRows(local2025.rows, first2025)), true);
  const state = lapState(slot19, json(rows));
  assert.equal(state.validity, 'not-reported');
  assert.equal(state.validityText, 'Validity not reported');
  assert.deepEqual(state.flags, ['partial']);
  assert.equal(parquetReportsValidity(['participantId', 'lap_invalid']), true);
  assert.equal(parquetReportsValidity(['participantId', 'lap_valid']), true);
  assert.equal(parquetReportsValidity(['participantId', 'speed']), false);
});

test('a partial lap shows the recorded span', () => {
  const lap = {...slot19, endTime: motionTime, rowCount: 2};
  const state = lapState(lap, json(lapRows(local2024.rows, slot19)));
  assert.equal(state.timeText, 'Partial - 117.647 s recorded');
  assert.equal(state.oneSample, false);
  assert.equal(lapState({...slot19, rowCount: 2}, json([])).timeText, 'Partial - 0.000 s recorded');
});

test('invalid laps use the game flag text, and rFactor 2 says Not counted by the game', () => {
  const lap = {...first2025, isValid: false};
  const rows = lapRows(local2025.rows, first2025);
  const f1 = lapState(lap, json(rows));
  assert.equal(f1.validity, 'invalid');
  assert.equal(f1.validityText, 'Invalid (game flag)');
  assert.deepEqual(f1.flags, ['partial', 'invalid']);
  const rfactor = lapState(lap, {...json(rows), simulator: 'rfactor2'});
  assert.equal(rfactor.validityText, 'Not counted by the game');
  assert.deepEqual(rfactor.flags, ['partial', 'not counted']);
  assert.deepEqual(referenceNotes(rfactor, 'rfactor2'), [lapStateCopy.referencePartial, lapStateCopy.referenceNotCounted]);
  assert.deepEqual(referenceNotes(f1, 'f1'), [lapStateCopy.referencePartial, lapStateCopy.referenceInvalid]);
  assert.equal(lapStateCopy.referencePartial, 'The reference lap is partial. Delta covers only its recorded distance.');
});

test('pit state is evaluated only when the rows report it', () => {
  const rows = lapRows(local2025.rows, first2025);
  assert.equal(rowsReportPitStatus(rows), true);
  const evaluated = lapState(first2025, json(rows));
  assert.deepEqual(evaluated.pitTexts, []);
  assert.equal(evaluated.pitNote, undefined);
  assert.equal(lapState(slot19, json(lapRows(local2024.rows, slot19))).pitNote, lapStateCopy.pitNotReported);
  const parquet = lapState(first2025, {simulator: 'f1', format: 'parquet', validityReported: true});
  assert.equal(parquet.pitNote, 'In and out laps are not evaluated for Parquet.');
});

test('a complete lap shows its lap time', () => {
  const [row] = lapRows(local2025.rows, first2025);
  const lap = {...first2025, isComplete: true, lapTime: row.last_lap_time};
  assert.equal(lapTimeText(row.last_lap_time), '1:38.383');
  const state = lapState(lap, json([row]));
  assert.equal(state.timeText, '1:38.383');
  assert.deepEqual(state.flags, []);
  assert.deepEqual(referenceNotes(state, 'f1'), []);
});

test('the lap row name holds the visible text', () => {
  const rows = lapRows(local2025.rows, first2025);
  const state = lapState(first2025, json(rows));
  assert.equal(lapRowName(first2025, state, {selected: true, reference: true}), 'L2, Lap 2, Player, one sample, partial, reference, selected');
  const slot = lapState(slot19, json(lapRows(local2024.rows, slot19)));
  assert.equal(lapRowName(slot19, slot, {selected: false, reference: false}),
    'Segment from 11.991 s, Car slot 19, one sample, partial, validity not reported');
  assert.ok(lapRowName(slot19, slot, {selected: false, reference: false}).startsWith(lapLabel(slot19)));
  assert.ok(lapRowName(first2025, state, {selected: false, reference: false}).startsWith(`${lapLabel(first2025)}, `));
  const span = lapState({...slot19, endTime: motionTime, rowCount: 2}, json([]));
  assert.match(lapRowName(slot19, span, {selected: true, reference: false}), /, 117\.647 s recorded, partial, .*selected$/);
});

test('the live preview lap is the last player lap with driving values', () => {
  const lap = (lapId, isPlayer) => ({lapId, participantId: lapId, participant: {isPlayer}});
  const laps = [lap('segment', true), lap('l1', true), lap('ai', false)];
  const rows = [{sessionTime: 1, lapId: 'segment', speed: 120}, {sessionTime: 2, lapId: 'l1', lap_distance: 5}, {sessionTime: 3, lapId: 'ai', speed: 90}];
  assert.equal(previewLapId(laps, rows), 'segment');
  assert.equal(previewLapId(laps.slice(1), rows), 'ai');
  assert.equal(previewLapId(laps, []), undefined);
  assert.equal(previewLapId(local2024.laps, local2024.rows), slot19.lapId);
});
