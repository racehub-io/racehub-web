import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../server/adapters.mjs';
import {normalizeSession} from '../telemetry/data.ts';
import {analyseCopy, comparisonNames, headerMeta, panelOrder, rangeUnavailableText, recentSessions, sentence} from './analyseModel.ts';

const adapter = createF1Adapter();
const rows = [];
const recording = await readFile(new URL('../../tests/recordings/2025.json', import.meta.url), 'utf8');
for (const line of recording.trim().split(/\r?\n/)) rows.push(...adapter(Buffer.from(JSON.parse(line).message.data)).rows);
const local = normalizeSession({rows, name: 'F1 2025 capture'}, 'f1');
const facts = { name: local.session.name, trackName: local.session.trackName, simulator: local.session.simulator, rowCount: local.session.rowCount,
  lapSegments: local.session.localLaps.length, uniqueSessionId: local.session.uniqueSessionId };

test('a library entry shows its name, track, game, storage chip, rows and lap segments', () => {
  const entry = { kind: 'library', id: local.document.id, name: local.document.name, format: 'json', storage: 'browser-copy', local };
  const meta = headerMeta(entry, facts);
  assert.equal(meta.breadcrumb, 'F1 2025 capture');
  assert.equal(meta.sessionsId, local.document.id);
  assert.equal(meta.heading, local.session.trackName || analyseCopy.trackNotRecorded);
  assert.equal(meta.game, 'F1');
  assert.deepEqual(meta.storage, { kind: 'chip', storage: 'browser-copy' });
  assert.equal(meta.rows, `${local.rows.length} rows`);
  assert.equal(meta.lapSegments, `${local.laps.length} lap segments`);
  assert.equal(meta.exportId, local.document.id);
  assert.equal(meta.canSaveComparison, false);
  assert.equal(headerMeta(entry, { ...facts, trackName: '' }).heading, 'Track not recorded');
  assert.equal(headerMeta(entry, { ...facts, rowCount: undefined }).rows, undefined);
});

test('an unsaved comparison and the live preview name themselves in the meta line', () => {
  const comparison = headerMeta({ kind: 'comparison', id: 'comparison-id', name: 'A vs B', saved: false, sourceIds: [], local }, facts);
  assert.deepEqual(comparison.storage, { kind: 'text', text: 'Unsaved comparison' });
  assert.equal(comparison.canSaveComparison, true);
  assert.equal(comparison.sessionsId, undefined);
  const preview = headerMeta({ kind: 'live-preview', name: 'Live preview of a recording', recordingId: null, ended: false }, facts);
  assert.deepEqual(preview.storage, { kind: 'text', text: 'Live preview' });
  assert.equal(preview.exportId, local.session.uniqueSessionId);
  assert.equal(preview.breadcrumb, 'Live preview of a recording');
});

test('panel order: first chart, delta, other charts, map; focus shows one panel', () => {
  const charts = [{ id: 'speed' }, { id: 'throttle' }];
  assert.deepEqual(panelOrder(charts, { delta: true, map: true }).map(panel => panel.kind === 'chart' ? panel.chart.id : panel.kind),
    ['speed', 'delta', 'throttle', 'map']);
  assert.deepEqual(panelOrder(charts, { delta: false, map: false }, 'throttle').map(panel => panel.chart.id), ['throttle']);
  assert.deepEqual(panelOrder(charts, { delta: true, map: false }, 'panel:delta').map(panel => panel.kind), ['delta']);
  assert.equal(panelOrder(charts, { delta: false, map: false }, 'gone').length, 2);
  assert.deepEqual(panelOrder([], { delta: true, map: false }).map(panel => panel.kind), ['delta']);
});

test('recent sessions: newest first, the last opened first of all; comparison names need every source', () => {
  const entries = [
    { id: 'a', name: 'Older', trackName: '', simulator: 'f1', createdAt: '2026-10-01T10:00:00.000Z' },
    { id: 'b', name: 'Newer', trackName: '', simulator: 'f1', createdAt: '2026-10-02T10:00:00.000Z' },
    { id: 'c', name: 'Newest', trackName: '', simulator: 'f1', createdAt: '2026-10-03T10:00:00.000Z' },
  ];
  assert.deepEqual(recentSessions(entries, undefined).map(entry => entry.id), ['c', 'b', 'a']);
  assert.deepEqual(recentSessions(entries, 'a', 2).map(entry => entry.id), ['a', 'c']);
  assert.deepEqual(comparisonNames(['a', 'b'], entries), ['Older', 'Newer']);
  assert.equal(comparisonNames(['a', 'missing'], entries), undefined);
  assert.equal(analyseCopy.comparisonBanner(['Older', 'Newer']), 'Unsaved comparison of Older and Newer. Save it to keep it.');
  assert.equal(sentence('Could not open this session'), 'Could not open this session.');
  assert.equal(sentence('Done.'), 'Done.');
});

test('the range reason reads laps during the first read, then names the missing laps or axis values', () => {
  assert.equal(rangeUnavailableText(undefined, 0, 'distance', true), analyseCopy.readingLaps);
  assert.equal(rangeUnavailableText(undefined, 2, 'distance', true), analyseCopy.readingLaps);
  assert.equal(rangeUnavailableText(undefined, 0, 'distance'), 'Select a lap first.');
  assert.equal(rangeUnavailableText(undefined, 2, 'time'), 'No lap time in the selected laps.');
  assert.equal(rangeUnavailableText([0, 1], 0, 'distance', true), undefined);
});
