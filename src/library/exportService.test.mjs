import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../server/adapters.mjs';
import {formatBytes} from '../app/format.ts';
import * as serializers from '../telemetry/data.ts';
import {exportMenuModel, popupSide} from '../workspace/exportMenuModel.ts';
import {documentFile, exportCopy, exportOptions, originalPartDownloads, selectedLapsFile} from './exportService.ts';

const fixtures = {};
for (const year of [2024, 2025]) fixtures[year] = await readFile(new URL(`../../tests/recordings/${year}.json`, import.meta.url));
const adapter = createF1Adapter();
const rows = fixtures[2024].toString('utf8').trim().split(/\r?\n/).flatMap(line => adapter(Buffer.from(JSON.parse(line).message.data)).rows);
const local = serializers.normalizeSession({rows, name: 'F1 2024 capture'}, 'f1');
const stored = local.document;
const [size2024, size2025] = [fixtures[2024].byteLength, fixtures[2025].byteLength];
const base = {selectedLapCount: 0, openInAnalyse: false, pagesBuild: false, isLivePreview: false, isComparison: false};
const parquetReference = {...base, format: 'parquet', storage: 'recorder-reference', partCount: 1, byteSize: size2024};
const summary = items => items.map(item => [item.id, item.label, item.enabled, item.reason]);
const partUrl = name => `/api/native/sessions/${encodeURIComponent(stored.id)}/parts/${name}`;

test('Parquet entries offer original parts and selected laps only with laps open in Analyse', () => {
  assert.deepEqual(summary(exportOptions(parquetReference)), [
    ['original-parquet', `Original Parquet parts - 1 file, ${formatBytes(size2024)} - unchanged bytes`, true, undefined],
    ['selected-laps-json', 'Selected laps as JSON - converted rows', false, 'Select laps in Analyse first.'],
    ['selected-laps-csv', 'Selected laps as CSV - converted rows', false, 'Select laps in Analyse first.'],
  ]);
  assert.deepEqual(exportOptions({...parquetReference, openInAnalyse: true}).map(item => item.enabled), [true, false, false]);
  assert.deepEqual(exportOptions({...parquetReference, openInAnalyse: true, selectedLapCount: local.laps.length}).map(item => item.enabled), [true, true, true]);
  assert.equal(exportOptions(parquetReference)[0].description, exportCopy.partsNote);
});

test('multipart originals warn about several downloads', () => {
  const options = exportOptions({...parquetReference, storage: 'browser-copy', partCount: 2, byteSize: size2024 + size2025});
  assert.equal(options[0].label, `Original Parquet parts - 2 files, ${formatBytes(size2024 + size2025)} - unchanged bytes`);
  assert.equal(options[0].description, 'Your browser can ask to allow several downloads. The recorder\'s session.json and raw packet archive are not included.');
  assert.equal(exportOptions({...parquetReference, partCount: undefined, byteSize: undefined})[0].label, 'Original Parquet parts - unchanged bytes');
});

test('a recorder reference on Pages cannot export or read its parts', () => {
  const options = exportOptions({...parquetReference, pagesBuild: true, openInAnalyse: true, selectedLapCount: local.laps.length});
  assert.deepEqual(options.map(item => [item.enabled, item.reason]), Array(3).fill([false, 'This entry points to a local recorder. Import the original Parquet files here.']));
  assert.equal(exportOptions({...parquetReference, storage: 'browser-copy', pagesBuild: true})[0].enabled, true);
});

test('JSON entries and comparisons export normalized copies, never originals', () => {
  const json = exportOptions({...base, format: 'json', storage: 'browser-copy'});
  assert.deepEqual(summary(json), [
    ['normalized-json', 'RaceHub JSON - normalized copy', true, undefined],
    ['normalized-csv', 'CSV - normalized copy', true, undefined],
  ]);
  const comparison = exportOptions({...base, format: 'json', storage: 'browser-copy', isComparison: true});
  assert.deepEqual(comparison.map(item => item.label), ['RaceHub JSON - combined normalized copy', 'CSV - combined normalized copy']);
  assert.ok([...json, ...comparison].every(item => !/original/i.test(item.label)));
});

test('the live preview has no export items', () => {
  assert.deepEqual(exportOptions({...base, format: 'json', storage: 'browser-copy', isLivePreview: true}), []);
});

test('the menu model maps each entry kind', () => {
  const entry = {id: stored.id, name: stored.name, simulator: stored.simulator, trackName: stored.trackName, createdAt: stored.createdAt,
    rowCount: local.rows.length, lapCount: local.laps.length, format: 'parquet', storage: 'recorder-reference', partCount: 1, byteSize: size2024, isNew: true};
  const libraryEntry = {kind: 'library', id: entry.id, name: entry.name, format: 'parquet', storage: 'recorder-reference', local};
  const input = {entryId: entry.id, entries: [entry], status: 'ready', selectedLapCount: local.laps.length, pagesBuild: false};
  assert.deepEqual(exportMenuModel({...input, state: {status: 'empty'}}).options.map(item => item.enabled), [true, false, false]);
  assert.deepEqual(exportMenuModel({...input, state: {status: 'open', entry: libraryEntry}}).options.map(item => item.enabled), [true, true, true]);
  assert.deepEqual(exportMenuModel({...input, selectedLapCount: 0, state: {status: 'open', entry: libraryEntry}}).options.map(item => item.enabled), [true, false, false]);
  const comparison = {kind: 'comparison', id: `${stored.id}-comparison`, name: `${stored.name} vs ${stored.name}`, saved: false, sourceIds: [stored.id], local};
  const comparisonModel = exportMenuModel({...input, entryId: comparison.id, state: {status: 'open', entry: comparison}});
  assert.equal(comparisonModel.comparison, stored);
  assert.deepEqual(comparisonModel.options.map(item => item.id), ['normalized-json', 'normalized-csv']);
  const previewEntry = {kind: 'live-preview', name: `${stored.name} (live preview)`, recordingId: null, ended: false};
  const notSaved = {options: [], note: 'The live preview is not saved. Export the saved recording instead.'};
  assert.deepEqual(exportMenuModel({...input, entryId: `live-${stored.id}`, state: {status: 'empty'}}), notSaved);
  assert.deepEqual(exportMenuModel({...input, entryId: 'preview', state: {status: 'open', entry: previewEntry}}), notSaved);
  assert.deepEqual(exportMenuModel({...input, entryId: 'gone', state: {status: 'empty'}}), {options: [], unavailable: "This session is no longer in this browser's library."});
  assert.deepEqual(exportMenuModel({...input, entries: [], status: 'loading', state: {status: 'empty'}}), {options: [], unavailable: 'Reading the library...'});
  assert.deepEqual(exportMenuModel({...input, entries: [], status: 'error', error: 'Cannot read the local session library.', state: {status: 'empty'}}),
    {options: [], unavailable: 'Cannot read the local session library.'});
});

test('normalized exports are the existing serializer output', () => {
  assert.deepEqual(documentFile('normalized-json', stored, serializers), {name: `${stored.name}.json`, content: serializers.exportJson(stored), type: 'application/json'});
  assert.deepEqual(documentFile('normalized-csv', stored, serializers), {name: `${stored.name}.csv`, content: serializers.exportCsv(stored.rows), type: 'text/csv'});
  const json = selectedLapsFile('selected-laps-json', {...stored, rows: []}, local.rows, serializers);
  const {id} = JSON.parse(json.content);
  assert.deepEqual({freshId: typeof id === 'string' && id !== stored.id, ...json}, {freshId: true, name: `${stored.name}-selected-laps.json`, content: serializers.exportJson({...stored, id, rows: local.rows}), type: 'application/json'});
  assert.deepEqual(selectedLapsFile('selected-laps-csv', {...stored, rows: []}, local.rows, serializers),
    {name: `${stored.name}-selected-laps.csv`, content: serializers.exportCsv(local.rows), type: 'text/csv'});
});

test('original parts download the stored bytes unchanged', async () => {
  const blob = new Blob([fixtures[2024]]);
  const parts = originalPartDownloads({sources: [{blob, name: 'part-000001.parquet'}, {url: partUrl('part-000002.parquet'), size: size2025, name: 'part-000002.parquet'}]}, false);
  assert.equal(parts[0].blob, blob);
  assert.deepEqual(Buffer.from(await parts[0].blob.arrayBuffer()), fixtures[2024]);
  assert.deepEqual(parts.map(item => [item.kind, item.name]), [['blob', 'part-000001.parquet'], ['link', 'part-000002.parquet']]);
  assert.equal(parts[1].url, partUrl('part-000002.parquet'));
  assert.throws(() => originalPartDownloads({sources: [{url: partUrl('part-000001.parquet'), size: size2024, name: 'part-000001.parquet'}]}, true),
    {message: 'This recording refers to a local recorder. Import the original Parquet file to use it here.'});
});

test('the export popup opens toward the side of the page with room', () => {
  assert.equal(popupSide({left: 16, right: 110}, 390), 'start');
  assert.equal(popupSide({left: 280, right: 374}, 390), 'end');
  assert.equal(popupSide({left: 1200, right: 1300}, 1440), 'end');
});
