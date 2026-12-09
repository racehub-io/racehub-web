import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../server/adapters.mjs';
import {buildLivePreview} from './livePreview.ts';

const records = (await readFile(new URL('../../tests/recordings/2024.json', import.meta.url), 'utf8')).trim().split(/\r?\n/).map(line => JSON.parse(line));

function adapterRows() {
  const adapter = createF1Adapter();
  const rows = [];
  for (const record of records) rows.push(...adapter(Buffer.from(record.message.data)).rows);
  return rows;
}

function lapRows() {
  const telemetry = records.find(record => record.parsed.m_header.m_packetId === 6);
  const uid = telemetry.parsed.m_header.m_sessionUID;
  const lap = records.find(record => record.parsed.m_header.m_packetId === 2 && record.parsed.m_header.m_sessionUID === uid);
  const header = lap.parsed.m_header;
  const sessionId = String(uid);
  return lap.parsed.m_lapData.slice(0, 2).map((car, carIndex) => ({
    participantId: `f1:${sessionId}:${carIndex}`, sessionId, simulator: 'f1', carIndex, playerCarIndex: header.m_playerCarIndex,
    packetId: header.m_packetId, sessionTime: header.m_sessionTime,
    lap_number: car.m_currentLapNum, lap_distance: car.m_lapDistance, car_position: car.m_carPosition,
  }));
}

const status = {recording: true, recordingId: '90d950f6-e249-4b62-a44b-7e7820f8f816', simulator: 'f1', name: 'Audit replay - F1 24 fixture 2024.json', sampleCount: 103, scope: 'all', sampleHz: null, engine: 'native', lastSampleAt: '2026-10-17T16:11:45.888Z', error: null, ports: {f1: 21790, iracing: 21791, rfactor2: 21792}};
const createdAt = '2026-10-17T16:11:45.888Z';

test('rows from the 2024 adapter give a live preview with driving data', () => {
  const rows = adapterRows();
  assert.ok(rows.length > 0);
  const preview = buildLivePreview(rows, status, 'live-preview-check', createdAt);
  assert.ok(preview);
  assert.equal(preview.document.id, 'live-preview-check');
  assert.equal(preview.document.name, 'Audit replay - F1 24 fixture 2024.json (live preview)');
  assert.equal(preview.document.createdAt, createdAt);
  assert.equal(preview.document.simulator, 'f1');
  assert.equal(preview.rows.length, rows.length);
  assert.ok(preview.rows.some(row => Number.isFinite(row.speed) || Number.isFinite(row.engine_rpm)));
  const source = rows.find(row => Number.isFinite(row.speed));
  const copied = preview.rows.find(row => row.participantId === source.participantId && row.sessionTime === source.sessionTime);
  assert.equal(copied.speed, source.speed);
  assert.equal(copied.engine_rpm, source.engine_rpm);
  assert.ok(preview.rows.every((row, index) => index === 0 || preview.rows[index - 1].sessionTime <= row.sessionTime));
});

test('metadata-only rows give no preview', () => {
  const rows = lapRows();
  assert.ok(rows.length > 0);
  assert.ok(rows.every(row => row.speed === undefined && row.engine_rpm === undefined));
  assert.equal(buildLivePreview(rows, status, 'live-preview-check', createdAt), undefined);
  assert.equal(buildLivePreview([], status, 'live-preview-check', createdAt), undefined);
});

test('a status without a game gives no preview', () => {
  assert.equal(buildLivePreview(adapterRows(), {...status, simulator: null}, 'live-preview-check', createdAt), undefined);
});

test('the input rows stay unchanged', () => {
  const rows = adapterRows();
  const before = JSON.stringify(rows);
  buildLivePreview(rows, status, 'live-preview-check', createdAt);
  assert.equal(JSON.stringify(rows), before);
});
