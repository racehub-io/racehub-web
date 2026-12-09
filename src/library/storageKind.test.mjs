import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {sourceTotals, storageKindOf, storageText} from './storageKind.ts';

const fixture = await readFile(new URL('../../tests/recordings/2024.json', import.meta.url));
const recorderPart = {url: '/api/native/sessions/fixture-2024/parts/part-000001.parquet', size: fixture.byteLength, name: 'part-000001.parquet'};
const browserPart = {blob: new Blob([fixture]), name: '2024.json'};

test('a URL source is a recorder reference', () => {
  assert.equal(storageKindOf([recorderPart]), 'recorder-reference');
  assert.equal(storageKindOf([browserPart, recorderPart]), 'recorder-reference');
});

test('a blob source and a JSON entry are browser copies', () => {
  assert.equal(storageKindOf([browserPart]), 'browser-copy');
  assert.equal(storageKindOf(undefined), 'browser-copy');
  assert.equal(storageKindOf([]), 'browser-copy');
});

test('part count and size come from the stored sources', () => {
  assert.deepEqual(sourceTotals([recorderPart]), {partCount: 1, byteSize: fixture.byteLength});
  assert.deepEqual(sourceTotals([browserPart, browserPart]), {partCount: 2, byteSize: fixture.byteLength * 2});
  assert.deepEqual(sourceTotals([{name: 'part-000001.parquet'}]), {partCount: 1});
  assert.deepEqual(sourceTotals(undefined), {});
});

test('chip and detail text per entry kind', () => {
  assert.deepEqual(storageText('recorder-reference', 'parquet'), {chip: 'On recorder disk',
    detail: 'The Parquet files stay in the recorder data folder. This browser keeps an index. The recorder must run to read laps.'});
  assert.deepEqual(storageText('browser-copy', 'parquet'), {chip: 'Browser copy',
    detail: 'This browser stores a copy of the Parquet files. Your original files are unchanged.'});
  assert.deepEqual(storageText('browser-copy', 'json'), {chip: 'Browser copy',
    detail: 'This browser stores a normalized copy. If this came from the recorder, its original files stay in the recorder data folder.'});
  assert.deepEqual(storageText('browser-copy', 'json', 'comparison'), {chip: 'Browser copy', detail: 'A combined copy of the compared recordings.'});
});
