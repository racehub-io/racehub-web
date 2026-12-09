import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../server/adapters.mjs';
import {exportJson, normalizeSession, parseTelemetryFile} from '../telemetry/data.ts';
import {
  announceDue, conflictText, copyFileNames, fileLabel, importBlocked, importErrorText, importHeadBytes, isParquetFile, isRawArchive, partsReview, planImport,
  progressAnnounceMs, progressText, progressValue, rawF1PacketFormat, readerErrorText,
} from './importChecks.ts';

const recordings = {};
for (const year of [2024, 2025]) recordings[year] = await readFile(new URL(`../../tests/recordings/${year}.json`, import.meta.url));
const head = bytes => new Uint8Array(bytes.subarray(0, importHeadBytes));
const rawFile = year => ({name: `${year}.json`, size: recordings[year].byteLength, head: head(recordings[year])});
const part = (name, size = recordings[2024].byteLength) => ({name, size, head: new Uint8Array()});
const texts = plan => plan.issues.map(issue => [issue.code, issue.severity, issue.text]);

test('raw F1 packet files report their packet format from the first 4,096 bytes', () => {
  assert.equal(importHeadBytes, 4096);
  assert.equal(rawF1PacketFormat(head(recordings[2024])), 2024);
  assert.equal(rawF1PacketFormat(head(recordings[2025])), 2025);
});

test('a complete first line is read as a whole object', () => {
  const lines = recordings[2024].toString('utf8').trim().split(/\r?\n/);
  const short = lines.find(line => Buffer.byteLength(line) < 1024);
  assert.ok(short);
  assert.equal(rawF1PacketFormat(new TextEncoder().encode(`${short}\n${lines[0]}`)), 2024);
});

test('decoded telemetry and other JSON shapes are not raw packet files', () => {
  const lines = recordings[2024].toString('utf8').trim().split(/\r?\n/);
  const adapter = createF1Adapter();
  const rows = lines.flatMap(line => adapter(Buffer.from(JSON.parse(line).message.data)).rows);
  const exported = exportJson(normalizeSession({rows, name: 'F1 2024 capture'}, 'f1').document);
  assert.equal(rawF1PacketFormat(head(Buffer.from(exported))), undefined);
  assert.equal(rawF1PacketFormat(new TextEncoder().encode(JSON.stringify(JSON.parse(lines[0]).message))), undefined);
  assert.equal(rawF1PacketFormat(new TextEncoder().encode(JSON.stringify([JSON.parse(lines[0])]))), undefined);
  assert.equal(rawF1PacketFormat(new Uint8Array()), undefined);
});

test('a raw packet file blocks with the file name and the format', () => {
  for (const year of [2024, 2025]) {
    const plan = planImport([rawFile(year)]);
    assert.equal(plan.kind, 'single-text');
    assert.ok(importBlocked(plan));
    assert.deepEqual(texts(plan), [['raw-f1-packets', 'block', `${year}.json: This file holds raw F1 UDP packets (format ${year}). The browser reads decoded telemetry only. Replay the packets to the local recorder, or record the game in Live.`]]);
  }
});

test('on Pages the raw packet message names the local app, not Live', () => {
  const [issue] = planImport([rawFile(2024)], true).issues;
  assert.equal(issue.text, '2024.json: This file holds raw F1 UDP packets (format 2024). The browser reads decoded telemetry only. Record the game with the local app instead.');
});

test('the reader alone gives a different message for the same file', async () => {
  const file = new File([recordings[2024]], '2024.json');
  await assert.rejects(parseTelemetryFile(file), error => {
    assert.equal(importErrorText(file.name, error), `2024.json: ${error.message}`);
    return true;
  });
});

test('two files with the same name block', () => {
  const plan = planImport([part('part-000001.parquet'), part('part-000001.parquet', recordings[2025].byteLength)]);
  assert.equal(plan.kind, 'parquet-parts');
  assert.ok(importBlocked(plan));
  assert.deepEqual(texts(plan), [['duplicate-name', 'block', 'Two selected files are both named part-000001.parquet. Select each part once.']]);
});

test('the same size with a copy suffix warns, sorted by name', () => {
  const [large, small] = [recordings[2024].byteLength, recordings[2025].byteLength];
  const plan = planImport([part('part-000004.parquet', large + small), part('part-000002 (1).parquet', small), part('part-000001.parquet', large), part('part-000002.parquet', small)]);
  assert.equal(plan.kind, 'parquet-parts');
  assert.equal(importBlocked(plan), false);
  assert.deepEqual(plan.parts.map(item => item.name).sort(), ['part-000001.parquet', 'part-000002 (1).parquet', 'part-000002.parquet', 'part-000004.parquet']);
  assert.deepEqual(texts(plan), [
    ['numbering-gap', 'warn', 'Part 000003 is missing from the numbered set.'],
    ['same-size-copy', 'warn', 'part-000002 (1).parquet has the same size as part-000002.parquet. It can be a duplicate.'],
  ]);
});

test('part-000001 plus a renamed copy part-000003 warns about the gap and the size', () => {
  const plan = planImport([part('part-000003.parquet'), part('part-000001.parquet')]);
  assert.deepEqual(plan.parts.map(item => item.name), ['part-000001.parquet', 'part-000003.parquet']);
  assert.deepEqual(texts(plan), [
    ['numbering-gap', 'warn', 'Part 000002 is missing from the numbered set.'],
    ['same-size-copy', 'warn', 'part-000003.parquet has the same size as part-000001.parquet. It can be a duplicate.'],
  ]);
  assert.deepEqual(texts(planImport([part('part-000004.parquet')])), [['numbering-gap', 'warn', 'Parts 000001 to 000003 are missing from the numbered set.']]);
  assert.deepEqual(texts(planImport([part('part-000001.parquet')])), []);
});

test('copy warnings name the copy file, pair a suffix copy with its base and keep a numbered part as the original', () => {
  const size = recordings[2025].byteLength;
  const plan = planImport([part('part-000001.parquet', size), part('part-000002 (1).parquet', size), part('part-000002.parquet', size)]);
  const copies = plan.issues.filter(issue => issue.code === 'same-size-copy').map(issue => [issue.file, issue.text]);
  assert.deepEqual(copies, [
    ['part-000002 (1).parquet', 'part-000002 (1).parquet has the same size as part-000002.parquet. It can be a duplicate.'],
    ['part-000002.parquet', 'part-000002.parquet has the same size as part-000001.parquet. It can be a duplicate.'],
  ]);
  assert.deepEqual(copyFileNames(plan.issues), ['part-000002 (1).parquet', 'part-000002.parquet']);
  const renamed = planImport([part('capture (1)-a.parquet'), part('part-000001.parquet')]);
  assert.deepEqual(copyFileNames(renamed.issues), ['capture (1)-a.parquet']);
  assert.deepEqual(copyFileNames(planImport([part('part-000001.parquet'), part('part-000002.parquet', size)]).issues), []);
});

test('JSON plus Parquet blocks, and several text files block', () => {
  const mixed = planImport([part('part-000001.parquet'), rawFile(2025)]);
  assert.equal(mixed.kind, 'invalid');
  assert.equal(mixed.issues[0].code, 'mixed-selection');
  assert.equal(mixed.issues[0].text, 'Select only Parquet parts from one recording. Import JSON or CSV files one at a time.');
  assert.equal(mixed.issues[1].code, 'raw-f1-packets');
  const several = planImport([rawFile(2024), rawFile(2025)]);
  assert.equal(several.kind, 'invalid');
  assert.deepEqual(several.issues.map(issue => issue.code), ['several-text-files', 'raw-f1-packets', 'raw-f1-packets']);
  assert.ok(importBlocked(several));
  assert.deepEqual(planImport([]), {kind: 'invalid', issues: []});
});

test('Parquet detection uses the name or the PAR1 magic bytes', () => {
  assert.ok(isParquetFile({name: 'capture.PQ', head: new Uint8Array()}));
  assert.ok(isParquetFile({name: 'capture', head: new TextEncoder().encode('PAR1')}));
  assert.equal(isParquetFile({name: '2024.json', head: head(recordings[2024])}), false);
});

test('reader messages keep their text and gain the file name and next action', () => {
  assert.equal(importErrorText('capture.json', new Error('The file contains more than one session. Import each session separately.')),
    'capture.json: The file contains more than one session. Import each session separately.');
  assert.equal(importErrorText('capture.csv', new Error('Sample 4: throttle must use a 0 to 1 scale.')),
    'capture.csv: Sample 4: throttle must use a 0 to 1 scale. Values from 0 to 100 need conversion before import.');
  assert.equal(importErrorText('capture.csv', new Error('Sample 4: steer must use a -1 to 1 scale.')), 'capture.csv: Sample 4: steer must use a -1 to 1 scale.');
  assert.equal(importErrorText('capture.json', new TypeError("Failed to execute 'decode' on 'TextDecoder': The encoded data was not valid for encoding utf-8")),
    'capture.json: This file is not UTF-8 text.');
  assert.equal(readerErrorText('Failed to fetch'), 'The local recorder is not running.');
  assert.equal(readerErrorText('The Parquet source changed. Import it again before selecting laps.'), 'The Parquet source changed. Import it again before selecting laps.');
  assert.equal(progressText('Indexing part 1/2: 131072 samples'), 'Indexing part 1 of 2');
  assert.equal(progressText('Loading selected laps: 0 samples'), 'Loading selected laps: 0 samples');
  assert.equal(fileLabel(['part-000001.parquet']), 'part-000001.parquet');
  assert.equal(fileLabel(['part-000001.parquet', 'part-000002.parquet']), 'part-000001.parquet and 1 more file');
});

test('a binary recorder packet archive blocks with the next action', () => {
  const archive = Uint8Array.from([...Buffer.from('F1TEL'), 1, 0, 0, 0, 0, 0, 0, 0, 7, 0x28, 0xb5, 0x2f, 0xfd]);
  const plan = planImport([{name: 'original-1-a.rhc', size: 64, head: archive}]);
  assert.ok(importBlocked(plan));
  assert.deepEqual(texts(plan), [['raw-archive', 'block',
    'original-1-a.rhc: This file holds raw packets from the recorder. The browser reads decoded telemetry only. Import the Parquet parts of this recording instead.']]);
  assert.ok(isRawArchive({name: 'capture.bin', head: Uint8Array.from([...Buffer.from('RHRAW'), 1, 1])}));
  assert.ok(isRawArchive({name: 'old.rhc', head: Uint8Array.from([0xff, 0xfe, 0x00])}));
  assert.equal(isRawArchive({name: 'capture.rhc', head: new TextEncoder().encode('{"name":"é').subarray(0, -1)}), false);
  assert.equal(isRawArchive({name: 'capture.rhc', head: Uint8Array.from([0x1f, 0x8b, 0x08, 0xff])}), false);
  assert.equal(isRawArchive({name: '2024.json', head: head(recordings[2024])}), false);
});

test('one parts review serves both import views, and one part with a warning gets a review', () => {
  const [large, small] = [recordings[2024].byteLength, recordings[2025].byteLength];
  const review = partsReview(planImport([part('part-000004.parquet', large + small), part('part-000002 (1).parquet', small), part('part-000001.parquet', large), part('part-000002.parquet', small)]));
  assert.equal(review.title, 'Parquet parts - one recording');
  assert.equal(review.blocked, false);
  assert.deepEqual(review.copies, ['part-000002 (1).parquet']);
  assert.deepEqual(review.parts.filter(item => item.copy).map(item => item.name), ['part-000002 (1).parquet']);
  assert.deepEqual(review.issues.map(issue => issue.severity), ['warn', 'warn']);
  assert.deepEqual(review.actions, [{choice: 'without-copies', label: 'Import 3 parts without the copy'}, {choice: 'all', label: 'Import all 4'}]);
  const single = partsReview(planImport([part('part-000002.parquet')]));
  assert.deepEqual(single.issues, [{severity: 'warn', text: 'Part 000001 is missing from the numbered set.'}]);
  assert.deepEqual(single.actions, [{choice: 'all', label: 'Import 1 part'}]);
  assert.equal(partsReview(planImport([part('part-000001.parquet')])), undefined);
  assert.deepEqual(partsReview(planImport([part('part-000001.parquet'), part('part-000002.parquet', 1)])).actions, [{choice: 'all', label: 'Import 2 parts'}]);
  const duplicate = partsReview(planImport([part('part-000001.parquet'), part('part-000001.parquet', 1)]));
  assert.equal(duplicate.blocked, true);
  assert.deepEqual(duplicate.actions, []);
  assert.equal(partsReview(planImport([rawFile(2024)])), undefined);
});

test('import progress has one mapping for part counts, rows, announcements and the same-ID prompt', () => {
  assert.equal(progressText('Indexed 103 samples and 40 lap segments.'), 'Indexed 103 rows and 40 lap segments.');
  assert.deepEqual(progressValue(progressText('Indexing part 1/2: 0 samples')), {value: 1, max: 2});
  assert.equal(progressValue('Reading capture.json'), undefined);
  assert.equal(progressAnnounceMs, 5000);
  assert.equal(announceDue(0, 4999), false);
  assert.equal(announceDue(0, 5000), true);
  assert.equal(conflictText('Brazil'), 'A session with this ID exists: Brazil.');
});
