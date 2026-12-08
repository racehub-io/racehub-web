import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../server/adapters.mjs';
import {normalizeSession} from '../telemetry/data.ts';
import {deltaSegments} from '../components/Canvas/LineChartPanel/analysis.ts';
import {groupLapRows} from './channelCatalogue.ts';
import {deltaCopy, deltaEligibility, lapFieldState} from './deltaEligibility.ts';
import {lapTitle} from './lapLabels.ts';

async function replaySession(year) {
  const adapter = createF1Adapter();
  const rows = [];
  const recording = await readFile(new URL(`../../tests/recordings/${year}.json`, import.meta.url), 'utf8');
  for (const line of recording.trim().split(/\r?\n/)) rows.push(...adapter(Buffer.from(JSON.parse(line).message.data)).rows);
  return normalizeSession({rows, name: `F1 ${year} capture`}, 'f1');
}

async function lapBeforeTelemetry() {
  const records = (await readFile(new URL('../../tests/recordings/2024.json', import.meta.url), 'utf8')).trim().split(/\r?\n/).map(line => JSON.parse(line));
  const telemetry = records.find(record => record.packetID === 'carTelemetry');
  const lap = records.find(record => record.packetID === 'lapData' && record.parsed.m_header.m_sessionUID === telemetry.parsed.m_header.m_sessionUID);
  const adapter = createF1Adapter();
  adapter(Buffer.from(lap.message.data));
  return normalizeSession({rows: adapter(Buffer.from(telemetry.message.data)).rows, name: 'F1 2024 lap packet first'}, 'f1');
}

const local2024 = await replaySession(2024);
const local2025 = await replaySession(2025);
const laps2024 = groupLapRows(local2024.rows, local2024.laps);
const laps2025 = groupLapRows(local2025.rows, local2025.laps);

test('one fixture lap needs a second lap', () => {
  assert.equal(laps2024.length, 1);
  const result = deltaEligibility(laps2024, laps2024[0].lap.lapId, 'distance');
  assert.equal(result.eligible, false);
  assert.equal(result.reason, 'Delta: needs two laps.');
  assert.equal(deltaEligibility([], undefined, 'time').reason, deltaCopy.needsTwo);
});

test('single-frame fixture laps have no shared measured distance', () => {
  assert.ok(laps2025.length > 1);
  assert.ok(laps2025.every(entry => entry.rows.length === 1 && lapFieldState(entry.rows) === 'measured'));
  for (const axis of ['distance', 'time']) {
    const reference = laps2025[0].lap.lapId;
    const result = deltaEligibility(laps2025, reference, axis);
    assert.equal(result.eligible, false);
    assert.equal(result.reason, 'Delta: needs two laps with shared measured distance.');
    assert.equal(result.coverage, undefined);
    assert.equal(result.laps.length, laps2025.length);
    assert.equal(result.laps[0].status, 'reference');
    result.laps.slice(1).forEach((entry, index) => {
      assert.equal(entry.status, 'no-overlap');
      assert.equal(entry.overlap, 0);
      assert.equal(entry.text, `${lapTitle(laps2025[index + 1].lap)}: no shared distance`);
      assert.deepEqual(deltaSegments(laps2025[index + 1].rows, laps2025[0].rows, 'distance'), []);
    });
  }
});

test('a reference without lap distance and lap time is named', () => {
  const laps = [laps2024[0], laps2025[0]];
  assert.notEqual(lapFieldState(laps2024[0].rows), 'measured');
  const result = deltaEligibility(laps, laps2024[0].lap.lapId, 'distance');
  assert.equal(result.eligible, false);
  assert.equal(result.reason, 'Delta: Car slot 19 segment from 11.991 s has no lap distance and lap time in the same rows.');
  const other = deltaEligibility(laps, laps2025[0].lap.lapId, 'distance');
  assert.equal(other.reason, deltaCopy.needsShared);
  assert.equal(other.laps.find(entry => entry.lap === laps2024[0].lap).status, 'no-lap-fields');
  assert.equal(deltaEligibility(laps, 'absent-lap', 'distance').reason, 'Delta: needs a reference lap.');
});

test('a reference with lap distance below 0 m is not called missing', async () => {
  const session = await lapBeforeTelemetry();
  const [slot19] = groupLapRows(session.rows, session.laps);
  assert.equal(lapTitle(slot19.lap), 'Car slot 19 L1');
  assert.ok(slot19.rows.every(row => row.lap_distance < 0 && Number.isFinite(row.lap_time)));
  assert.equal(lapFieldState(slot19.rows), 'distance-below-zero');
  assert.notEqual(lapFieldState(slot19.rows), 'measured');
  const laps = [slot19, laps2025[0]];
  const result = deltaEligibility(laps, slot19.lap.lapId, 'distance');
  assert.equal(result.reason, 'Delta: Car slot 19 L1 has lap distance below 0 m in every row with lap time.');
  assert.ok(!result.reason.includes('no lap distance'));
  const other = deltaEligibility(laps, laps2025[0].lap.lapId, 'distance');
  assert.equal(other.laps.find(entry => entry.lap === slot19.lap).text, 'Car slot 19 L1: lap distance below 0 m in every row with lap time');
  assert.equal(lapFieldState(laps2024[0].rows), 'missing');
  assert.equal(lapFieldState(laps2025[0].rows), 'measured');
});

test('coverage with a gap in shared distance lists each measured run', () => {
  const lap = (lapId, participantId) => ({lapId, participantId, lapNumber: 1, startTime: 0, endTime: 100});
  const reference = [];
  const other = [];
  for (let distance = 0; distance <= 2000; distance += 100) {
    reference.push({sessionTime: distance / 50, lapId: 'A', participantId: 'p1', lap_distance: distance, lap_time: distance * 20});
    const gap = distance > 500 && distance < 1500;
    other.push({sessionTime: distance / 50, lapId: 'B', participantId: 'p2', lap_distance: gap ? undefined : distance, lap_time: distance * 21});
  }
  const result = deltaEligibility([{lap: lap('A', 'p1'), rows: reference}, {lap: lap('B', 'p2'), rows: other}], 'A', 'distance');
  assert.equal(result.eligible, true);
  assert.deepEqual(result.coverage.runs, [{x0: 0, x1: 500}, {x0: 1500, x1: 2000}]);
  assert.equal(result.coverage.text, 'Shared distance 0-500 m and 1,500-2,000 m (1,000 m).');
  assert.equal(result.laps[1].overlap, 1000);
  assert.equal(result.laps[1].text, 'p2 L1: shared distance 0-500 m and 1,500-2,000 m (1,000 m).');
  const whole = deltaEligibility([{lap: lap('A', 'p1'), rows: reference}, {lap: lap('C', 'p3'), rows: reference.map(row => ({...row, lapId: 'C', participantId: 'p3'}))}], 'A', 'distance');
  assert.equal(whole.coverage.text, 'Shared distance 0-2,000 m.');
});

test('no reason text contains a raw lap ID', () => {
  const results = [deltaEligibility([laps2024[0], ...laps2025], laps2024[0].lap.lapId, 'distance'),
    deltaEligibility([laps2024[0], ...laps2025], laps2025[0].lap.lapId, 'time')];
  const text = results.flatMap(result => [result.reason, ...result.laps.map(entry => entry.text)]).join('\n');
  assert.ok(![...local2024.laps, ...local2025.laps].some(lap => text.includes(lap.lapId)));
  assert.ok(!text.includes(':segment:') && !text.includes('%3A'));
});

test('private recorded laps with shared measured distance are eligible', {skip: !process.env.RACEHUB_REAL_RECORDING_PATH}, async () => {
  const capture = normalizeSession(JSON.parse(await readFile(process.env.RACEHUB_REAL_RECORDING_PATH, 'utf8')));
  const laps = groupLapRows(capture.rows, capture.laps).filter(entry => deltaSegments(entry.rows, entry.rows, 'distance').flat().length > 10);
  assert.ok(laps.length > 1);
  const reference = laps[0];
  const result = deltaEligibility(laps, reference.lap.lapId, 'distance');
  assert.equal(result.eligible, true);
  assert.equal(result.reason, undefined);
  const shared = result.laps.filter(entry => entry.status === 'shared');
  assert.ok(shared.length > 0);
  const distances = rows => rows.map(row => row.lap_distance).filter(value => Number.isFinite(value) && value >= 0);
  const referenceDistances = distances(reference.rows);
  for (const entry of shared) {
    const segments = deltaSegments(laps.find(item => item.lap === entry.lap).rows, reference.rows, 'distance');
    const overlap = segments.reduce((total, points) => total + points[points.length - 1].x - points[0].x, 0);
    assert.ok(entry.overlap <= overlap + 1e-9);
    assert.ok(entry.overlap > 0);
    const own = distances(laps.find(item => item.lap === entry.lap).rows);
    assert.ok(entry.from >= Math.max(Math.min(...own), Math.min(...referenceDistances)));
    assert.ok(entry.to <= Math.min(Math.max(...own), Math.max(...referenceDistances)));
  }
  assert.ok(result.coverage.from <= result.coverage.to);
  assert.match(result.coverage.text, /^Shared distance .+ m\.$/);
  assert.equal(deltaEligibility(laps, reference.lap.lapId, 'time').eligible, true);
});
