import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../../../server/adapters.mjs';
import {formatBytes, formatDateTime} from '../../../app/format.ts';
import {conflictText, importHeadBytes, partsReview, planImport, progressText} from '../../../library/importChecks.ts';
import {sourceTotals, storageKindOf} from '../../../library/storageKind.ts';
import {RecorderRequestError} from '../../../recorder/recorderApi.ts';
import {normalizeSession} from '../../../telemetry/data.ts';
import {
  addAllResultText, addedText, addFailedText, blockedText, contentsLines, detailText, driversText, failureReason, formatText,
  gameNoteText, headerLine, importDoneText, jsonDrivers, metaLine, partRows, partsCheckText, partsNote,
  recorderListErrorText, recorderOnlyHeading, recorderOnlyRow, recordingNowText, removeConfirmText, removedText, removeNote, renameProblem,
  sessionRow, sessionsCopy,
} from './sessionCopy.ts';

const fixtures = {};
for (const year of [2024, 2025]) {
  const bytes = await readFile(new URL(`../../../../tests/recordings/${year}.json`, import.meta.url));
  const records = bytes.toString('utf8').trim().split(/\r?\n/).map(line => JSON.parse(line));
  const sessionUid = records.find(record => record.parsed.m_header.m_packetId === 6)?.parsed.m_header.m_sessionUID;
  fixtures[year] = {bytes, packets: records.filter(record => record.parsed.m_header.m_sessionUID === sessionUid)};
}
const decode = packets => {
  const adapter = createF1Adapter();
  return packets.flatMap(packet => adapter(Buffer.from(packet.message.data)).rows);
};
const sessionTimeOrder = packets => [...packets].sort((a, b) => a.parsed.m_header.m_sessionTime - b.parsed.m_header.m_sessionTime);
const entry = (local, extra = {}) => ({
  id: local.document.id, name: local.document.name, simulator: local.document.simulator, trackName: local.document.trackName,
  createdAt: local.document.createdAt, rowCount: local.rows.length, lapCount: local.laps.length, format: 'json', storage: 'browser-copy',
  isNew: false, ...extra,
});

const brazil = normalizeSession({rows: decode(fixtures[2024].packets), name: 'F1 2024 file order'}, 'f1');
const vegas = normalizeSession({rows: decode(fixtures[2025].packets), name: 'F1 2025 file order'}, 'f1');
const noTrack = normalizeSession({rows: decode(sessionTimeOrder(fixtures[2024].packets)), name: 'F1 2024 replay order'}, 'f1');
const recorderPart = {url: '/api/native/sessions/fixture-2024/parts/part-000001.parquet', size: fixtures[2024].bytes.byteLength, name: 'part-000001.parquet'};
const browserParts = [2024, 2025].map(year => ({blob: new Blob([fixtures[year].bytes]), name: `part-00000${year - 2023}.parquet`}));
const kinds = {
  reference: entry(brazil, {format: 'parquet', storage: storageKindOf([recorderPart]), ...sourceTotals([recorderPart])}),
  parquetCopy: entry(brazil, {format: 'parquet', storage: storageKindOf(browserParts), ...sourceTotals(browserParts)}),
  json: entry(vegas),
};

test('remove copy per storage kind', () => {
  assert.equal(removeConfirmText(kinds.reference),
    "Remove F1 2024 file order from this browser? The recorder files stay on disk. 'Add from recorder' can add it again.");
  assert.equal(removeConfirmText(kinds.json),
    'Remove F1 2025 file order from this browser? Your original file is not changed. Export first if you need the normalized copy.');
  assert.equal(removeConfirmText(kinds.parquetCopy),
    'Remove F1 2024 file order from this browser? Your original files are not changed. Export first if you need the Parquet copy.');
  assert.equal(removeConfirmText(kinds.json, 'comparison'),
    'Remove F1 2025 file order from this browser? The compared recordings are not changed. Export first if you need the combined copy.');
  assert.equal(removeNote(kinds.reference), 'The recorder files stay on disk.');
  assert.equal(removeNote(kinds.parquetCopy), 'Your original files are not changed.');
  assert.equal(removeNote(kinds.json), 'Your original file is not changed.');
  assert.equal(removedText(kinds.reference), 'Removed F1 2024 file order from this browser. The recorder files stay on disk.');
  assert.equal(removedText(kinds.json), 'Removed F1 2025 file order from this browser.');
  for (const kind of Object.values(kinds)) assert.doesNotMatch(removeConfirmText(kind), /delete|deleted/i);
});

test('remove copy when the recorder files are missing', () => {
  assert.equal(removeConfirmText(kinds.reference, undefined, {filesMissing: true}),
    'Remove F1 2024 file order from this browser? RaceHub does not delete recorder files.');
  assert.equal(removeNote(kinds.reference, undefined, true), 'RaceHub does not delete recorder files.');
  assert.equal(removedText(kinds.reference, true), 'Removed F1 2024 file order from this browser. RaceHub does not delete recorder files.');
  assert.equal(removeConfirmText(kinds.json, undefined, {filesMissing: true}),
    'Remove F1 2025 file order from this browser? Your original file is not changed. Export first if you need the normalized copy.');
  const missing = detailText(kinds.reference, undefined, true);
  assert.equal(missing.storageDetail, 'This browser keeps an index. The recorder needs the Parquet files in its data folder to read laps.');
  assert.equal(missing.removeNote, 'RaceHub does not delete recorder files.');
  assert.doesNotMatch(Object.values(missing).join(' '), /stay (on disk|in the recorder data folder)|can add it again/);
  assert.equal(detailText(kinds.json, undefined, true).storageDetail, detailText(kinds.json).storageDetail);
});

test('storage detail per kind', () => {
  assert.equal(kinds.reference.storage, 'recorder-reference');
  assert.equal(kinds.parquetCopy.storage, 'browser-copy');
  const reference = detailText(kinds.reference);
  assert.equal(reference.chip, 'On recorder disk');
  assert.equal(reference.storageDetail, 'The Parquet files stay in the recorder data folder. This browser keeps an index. The recorder must run to read laps.');
  assert.equal(reference.format, `Parquet - 1 part - ${formatBytes(fixtures[2024].bytes.byteLength)}`);
  const parquetCopy = detailText(kinds.parquetCopy);
  assert.equal(parquetCopy.chip, 'Browser copy');
  assert.equal(parquetCopy.storageDetail, 'This browser stores a copy of the Parquet files. Your original files are unchanged.');
  assert.equal(parquetCopy.format, `Parquet - 2 parts - ${formatBytes(fixtures[2024].bytes.byteLength + fixtures[2025].bytes.byteLength)}`);
  const json = detailText(kinds.json);
  assert.equal(json.chip, 'Browser copy');
  assert.equal(json.storageDetail, 'This browser stores a normalized copy. If this came from the recorder, its original files stay in the recorder data folder.');
  assert.equal(json.format, 'RaceHub JSON');
  assert.equal(json.dateNote, 'The recording date when the file has one, otherwise the import time.');
  assert.equal(detailText(kinds.json, 'comparison').storageDetail, 'A combined copy of the compared recordings.');
  assert.equal(detailText(kinds.json, 'comparison').dateNote, 'The time when the comparison was made.');
  assert.equal(formatText({format: 'parquet', partCount: 1}), 'Parquet - 1 part');
  assert.equal(partsNote('recorder-reference'), 'Part list from the recorder manifest.');
  assert.match(partsNote('browser-copy'), /^Order: by file name\./);
});

test('row and header text from the fixtures', () => {
  assert.equal(metaLine(kinds.json), 'F1 - Las Vegas - 7 rows - 7 lap segments');
  assert.equal(metaLine(entry(noTrack)), 'F1 - Track not recorded - 1 row - 1 lap segment');
  assert.equal(headerLine(kinds.json), `F1 - Las Vegas - Date ${formatDateTime(vegas.document.createdAt)}`);
  const row = sessionRow({...kinds.json, isNew: true}, kinds.json.id);
  assert.deepEqual(row, {id: vegas.document.id, name: 'F1 2025 file order', meta: 'F1 - Las Vegas - 7 rows - 7 lap segments',
    storage: 'browser-copy', chip: 'Browser copy', date: formatDateTime(vegas.document.createdAt), dateTime: vegas.document.createdAt,
    isNew: true, selected: true, openLabel: 'Open in Analyse: F1 2025 file order'});
  assert.equal(sessionRow(kinds.json, 'other').selected, false);
});

test('contents show drivers only from what the data holds', () => {
  assert.deepEqual(contentsLines(kinds.json, jsonDrivers(vegas.document.rows)), [
    '7 rows.', '7 lap segments. Complete laps show in Analyse.', 'Drivers: 7 participant IDs. Names in the file: Player, Powerware.',
  ]);
  assert.deepEqual(Array.from(new Set(vegas.participants.map(participant => participant.name))), ['Player', 'Powerware']);
  assert.deepEqual(contentsLines(entry(brazil), jsonDrivers(brazil.document.rows)), [
    '1 row.', '1 lap segment. Complete laps show in Analyse.', 'Drivers: 1 participant ID. The file has no driver names.',
  ]);
  assert.deepEqual(contentsLines(kinds.reference, vegas.participants.length), [
    '1 row. The count includes every row in the Parquet parts.', '1 lap segment. Complete laps show in Analyse.',
    'Drivers: 7 participant IDs. Names are not indexed for Parquet yet.',
  ]);
  assert.deepEqual(contentsLines(kinds.json), ['7 rows.', '7 lap segments. Complete laps show in Analyse.']);
  assert.deepEqual(jsonDrivers(brazil.document.rows), [{participantId: brazil.participants[0].participantId}]);
  assert.equal(driversText('json', []), 'Drivers: Not received.');
});

test('parts list rows come from the stored sources and the index', () => {
  assert.deepEqual(partRows(browserParts, [{rowStart: 0, rowCount: brazil.rows.length}, {rowStart: 1, rowCount: vegas.rows.length}]), [
    {name: 'part-000001.parquet', size: formatBytes(fixtures[2024].bytes.byteLength), rows: '1 row'},
    {name: 'part-000002.parquet', size: formatBytes(fixtures[2025].bytes.byteLength), rows: '7 rows'},
  ]);
  assert.equal(partRows([recorderPart], [])[0].rows, 'Not received');
});

test('recorder-only error texts', () => {
  assert.equal(recorderListErrorText(new RecorderRequestError('The local recorder is not reachable.'), true),
    'The recorder is not reachable. Recorder sessions cannot be listed.');
  assert.equal(recorderListErrorText(new RecorderRequestError('The local recorder did not respond in time. Check its status before you try again.'), true),
    'Recorder sessions cannot be listed. The local recorder did not respond in time. Check its status before you try again.');
  assert.equal(recorderListErrorText(new RecorderRequestError('The local recorder request failed.', 500), true),
    'Recorder sessions cannot be listed. Recorder message: The local recorder request failed.');
  assert.equal(recorderListErrorText(new RecorderRequestError('The local recorder request failed.', 500), false),
    'The recorder is not reachable. Recorder sessions cannot be listed.');
  assert.equal(recorderListErrorText(new TypeError('Failed to fetch'), true), 'Recorder sessions cannot be listed. The local recorder is not running.');
  assert.equal(recorderListErrorText(undefined, true), 'Recorder sessions cannot be listed.');
  assert.equal(partsCheckText('missing', true), 'The recorder files for this session are missing.');
  assert.equal(partsCheckText('unreachable', false), 'The recorder is not running.');
  assert.equal(partsCheckText('unreachable', true), 'The recorder could not check the files for this session.');
  assert.equal(partsCheckText('checking', true), 'Checking the recorder files...');
  assert.equal(partsCheckText('available', true), undefined);
  const unreachable = failureReason(new RecorderRequestError('The local recorder is not reachable.'));
  assert.equal(addFailedText({name: 'F1 2025 file order', reason: unreachable}), 'Could not add F1 2025 file order: The local recorder is not reachable.');
  assert.equal(failureReason(new TypeError('Failed to fetch')), 'The local recorder is not running');
  assert.equal(addAllResultText(2, []), 'Added 2 recorder sessions to this browser.');
  assert.equal(addAllResultText(1, []), 'Added 1 recorder session to this browser.');
  assert.equal(addAllResultText(2, [{name: 'F1 2024 file order', reason: unreachable}]),
    'Could not add F1 2024 file order: The local recorder is not reachable. Other sessions were added.');
  assert.equal(addAllResultText(1, [{name: 'F1 2024 file order', reason: unreachable}]),
    'Could not add F1 2024 file order: The local recorder is not reachable. The other session was added.');
  assert.equal(addAllResultText(0, [{name: 'F1 2024 file order', reason: unreachable}]),
    'Could not add F1 2024 file order: The local recorder is not reachable.');
  assert.equal(addedText('F1 2024 file order'), 'Added F1 2024 file order to this browser.');
  assert.equal(recorderOnlyHeading(1), 'On the recorder, not in this browser (1)');
  assert.equal(recorderOnlyHeading(undefined), 'On the recorder, not in this browser');
});

test('recorder-only rows show only the summary fields that are present', () => {
  const summary = {id: vegas.document.id, name: vegas.document.name, simulator: 'f1', createdAt: vegas.document.createdAt, trackName: 'Las Vegas',
    rowCount: vegas.rows.length};
  assert.deepEqual(recorderOnlyRow(summary), {id: vegas.document.id, name: 'F1 2025 file order', addLabel: 'Add F1 2025 file order',
    meta: 'F1 - Las Vegas - 7 rows', date: formatDateTime(vegas.document.createdAt), dateTime: vegas.document.createdAt});
  assert.equal(recorderOnlyRow({id: 'x', name: 'Only a name'}).meta, '');
  assert.equal(recorderOnlyRow({...summary, trackName: ''}).meta, 'F1 - Track not recorded - 7 rows');
  assert.equal(recorderOnlyRow({...summary, rowCount: 0}).meta, 'F1 - Las Vegas - 0 rows');
});

test('multipart pre-check view', () => {
  const size = year => fixtures[year].bytes.byteLength;
  const part = (name, bytes) => ({name, size: bytes, head: new Uint8Array(fixtures[2024].bytes.subarray(0, Math.min(4, importHeadBytes)))});
  const plan = planImport([part('part-000001.parquet', size(2024)), part('part-000002.parquet', size(2025)),
    part('part-000002 (1).parquet', size(2025)), part('part-000004.parquet', size(2024) + size(2025))]);
  const view = partsReview(plan);
  assert.equal(view.title, 'Parquet parts - one recording');
  assert.deepEqual(view.copies, ['part-000002 (1).parquet']);
  assert.equal(view.blocked, false);
  assert.deepEqual(view.actions, [{choice: 'without-copies', label: 'Import 3 parts without the copy'}, {choice: 'all', label: 'Import all 4'}]);
  assert.deepEqual(view.issues.map(issue => issue.text), ['Part 000003 is missing from the numbered set.',
    'part-000002 (1).parquet has the same size as part-000002.parquet. It can be a duplicate.']);
  assert.deepEqual(view.parts.map(item => [item.name, item.size, item.copy]), [
    ['part-000001.parquet', formatBytes(size(2024)), false], ['part-000002 (1).parquet', formatBytes(size(2025)), true],
    ['part-000002.parquet', formatBytes(size(2025)), false], ['part-000004.parquet', formatBytes(size(2024) + size(2025)), false],
  ]);
  const two = partsReview(planImport([part('part-000001.parquet', size(2024)), part('part-000002.parquet', size(2025))]));
  assert.deepEqual(two.actions, [{choice: 'all', label: 'Import 2 parts'}]);
  const longName = 'part-000001 (1)-a-very-long-copy-name-that-keeps-going-and-going.parquet';
  const sameSize = partsReview(planImport([part('part-000001.parquet', size(2024)), part(longName, size(2024)),
    part('part-000004.parquet', size(2024))]));
  assert.deepEqual(sameSize.copies, [longName, 'part-000004.parquet']);
  assert.deepEqual(sameSize.actions, [{choice: 'without-copies', label: 'Import 1 part without the copies'}, {choice: 'all', label: 'Import all 3'}]);
  assert.deepEqual(sameSize.parts.map(item => item.copy), [true, false, true]);
  const copyFirst = partsReview(planImport([part('part-000001.parquet', size(2025)), part('part-000002 (1).parquet', size(2025)),
    part('part-000002.parquet', size(2025)), part('part-000003 copy.parquet', size(2024))]));
  assert.deepEqual(copyFirst.copies, ['part-000002 (1).parquet', 'part-000002.parquet']);
  assert.deepEqual(copyFirst.actions, [{choice: 'without-copies', label: 'Import 2 parts without the copies'}, {choice: 'all', label: 'Import all 4'}]);
  const duplicate = partsReview(planImport([part('part-000001.parquet', size(2024)), part('part-000001.parquet', size(2025))]));
  assert.equal(duplicate.blocked, true);
  assert.deepEqual(duplicate.actions, []);
  const gapOnly = partsReview(planImport([part('part-000002.parquet', size(2024))]));
  assert.deepEqual(gapOnly.issues, [{severity: 'warn', text: 'Part 000001 is missing from the numbered set.'}]);
  assert.deepEqual(gapOnly.actions, [{choice: 'all', label: 'Import 1 part'}]);
  assert.equal(partsReview(planImport([part('part-000001.parquet', size(2024))])), undefined);
  assert.equal(blockedText(planImport([part('part-000001.parquet', size(2024)), part('part-000001.parquet', size(2025))])),
    'Two selected files are both named part-000001.parquet. Select each part once.');
});

test('import notices', () => {
  const raw = {name: '2024.json', size: fixtures[2024].bytes.byteLength, head: new Uint8Array(fixtures[2024].bytes.subarray(0, importHeadBytes))};
  assert.equal(blockedText(planImport([raw])),
    '2024.json: This file holds raw F1 UDP packets (format 2024). The browser reads decoded telemetry only. Replay the packets to the local recorder, or record the game in Live.');
  assert.equal(importDoneText({kind: 'imported', id: vegas.document.id, name: vegas.document.name, format: 'json', replaced: false}),
    'Imported F1 2025 file order.');
  assert.equal(importDoneText({kind: 'imported', id: vegas.document.id, name: vegas.document.name, format: 'json', replaced: true}),
    'Imported F1 2025 file order. It replaced the session with the same ID.');
  assert.equal(importDoneText({kind: 'imported', id: 'fixture-2024', name: 'part-000001', format: 'parquet', replaced: true,
    storageChanged: 'browser-copy'}),
  'This recording was already in the library. RaceHub replaced it with the files you chose. It is now a browser copy.');
  assert.equal(gameNoteText('iracing', 'f1'), 'This file names its game: F1. RaceHub did not use the game you chose.');
  assert.equal(gameNoteText('f1', 'f1'), undefined);
  assert.equal(gameNoteText(undefined, 'f1'), undefined);
  assert.equal(progressText(`Indexed ${(brazil.rows.length).toLocaleString()} samples and ${brazil.laps.length} lap segments.`),
    `Indexed ${(brazil.rows.length).toLocaleString()} rows and ${brazil.laps.length} lap segments.`);
  assert.equal(progressText('Indexing part 1/2: 131072 samples'), 'Indexing part 1 of 2');
  assert.equal(conflictText('F1 2025 file order'), 'A session with this ID exists: F1 2025 file order.');
});

test('rename checks and recording-now text', () => {
  assert.equal(renameProblem('   '), 'Enter a session name.');
  assert.equal(renameProblem('x'.repeat(sessionsCopy.nameMaxLength)), undefined);
  assert.equal(renameProblem('x'.repeat(sessionsCopy.nameMaxLength + 1)), 'Use 120 characters or fewer.');
  assert.equal(recordingNowText('Audit replay'), 'Recording Audit replay now. It joins the library after Stop and save.');
  assert.equal(recordingNowText(null), 'Recording now. It joins the library after Stop and save.');
});

test('interface copy uses no long dash and no "samples"', () => {
  const texts = Object.values(sessionsCopy).filter(value => typeof value === 'string');
  for (const text of texts) {
    assert.doesNotMatch(text, /[–—]/);
    assert.doesNotMatch(text, /\bsamples?\b/i);
  }
});
