import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../server/adapters.mjs';
import {normalizeSession} from '../telemetry/data.ts';
import {missingLaps, parquetReadCopy, parquetReadPhase, readPending, rowsForSelection, selectionKey} from './parquetRead.ts';

const adapter = createF1Adapter();
const rows = [];
const recording = await readFile(new URL('../../tests/recordings/2025.json', import.meta.url), 'utf8');
for (const line of recording.trim().split(/\r?\n/)) rows.push(...adapter(Buffer.from(JSON.parse(line).message.data)).rows);
const local = normalizeSession({rows, name: 'F1 2025 capture'}, 'f1');

test('the read phase follows the progress and error texts', () => {
  assert.equal(parquetReadPhase({progress: '', error: ''}), 'idle');
  assert.equal(parquetReadPhase({progress: parquetReadCopy.selectLap, error: ''}), 'idle');
  assert.equal(parquetReadPhase({progress: parquetReadCopy.loading, error: ''}), 'reading');
  assert.equal(parquetReadPhase({progress: 'Loading selected laps: 0 samples', error: ''}), 'reading');
  assert.equal(parquetReadPhase({progress: parquetReadCopy.loaded(local.rows.length), error: ''}), 'done');
  assert.equal(parquetReadPhase({progress: '', error: 'The Parquet source changed.'}), 'error');
  assert.equal(parquetReadCopy.loaded(1234), 'Loaded 1,234 selected samples.');
});

test('a read is pending while it runs or while selected laps have no rows yet', () => {
  assert.equal(readPending('reading', 0), true);
  assert.equal(readPending('idle', 2), true);
  assert.equal(readPending('done', 1), true);
  assert.equal(readPending('done', 0), false);
  assert.equal(readPending('error', 2), false);
});

test('only laps that are not loaded yet need a read', () => {
  const ids = local.laps.map(lap => lap.lapId);
  const loaded = new Set(ids);
  assert.deepEqual(missingLaps(loaded, ids.slice(0, 2)), []);
  assert.deepEqual(missingLaps(new Set(ids.slice(0, 1)), ids.slice(0, 2)), [ids[1]]);
  const kept = rowsForSelection(local.rows, ids.slice(0, 2));
  assert.equal(kept.length, local.rows.filter(row => ids.slice(0, 2).includes(row.lapId)).length);
  assert.ok(kept.every(row => ids.slice(0, 2).includes(row.lapId)));
  assert.equal(selectionKey(['b', 'a']), 'a\nb');
});
