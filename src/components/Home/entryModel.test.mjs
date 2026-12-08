import assert from 'node:assert/strict';
import {access, readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../../server/adapters.mjs';
import {repoFileUrl, sourceRef} from '../../app/buildInfo.ts';
import {formatBytes} from '../../app/format.ts';
import {announceDue, partsReview, planImport, progressAnnounceMs, progressValue} from '../../library/importChecks.ts';
import {checkCopy} from '../../recorder/receiverChecks.ts';
import {initialSnapshot, reduceStatus} from '../../recorder/recorderState.ts';
import {summarizeRecorder} from '../../recorder/recorderSummary.ts';
import {normalizeSession} from '../../telemetry/data.ts';
import {
  continueLine, entryCardOrder, entryCopy, footerLinks, footerRepoFiles, inLibraryText, libraryLine, receiverGame, recordCardView, lateCancelText,
  recordingText, replacedText,
} from './entryModel.ts';

const limits = {maxRows: 500000, maxBytes: 134217728, minSampleHz: 1, maxSampleHz: 60, defaultSampleHz: 10, defaultScope: 'player'};
const ports = {f1: 21790, iracing: 21791, rfactor2: 21792};
const quietReceivers = {iracing: {listening: true, packets: 0, rejected: 0, lastPacketAt: null}, rfactor2: {listening: true, packets: 0, rejected: 0, lastPacketAt: null}};
const idleBefore = {recording: false, recordingId: null, simulator: null, name: null, sampleCount: 0, scope: null, sampleHz: null, engine: null, nativeAvailable: true, captureRate: 'sampled', counters: null, lastPacketAt: null, lastSampleAt: null, error: null, ports, receivers: {f1: {listening: true, packets: 0, rejected: 0, lastPacketAt: null}, ...quietReceivers}, limits};
const idleAfterReplay = {...idleBefore, receivers: {f1: {listening: true, packets: 11, rejected: 0, lastPacketAt: '2026-10-17T16:11:27.344Z'}, ...quietReceivers}};
const nativeBefore = {recording: true, recordingId: '90d950f6-e249-4b62-a44b-7e7820f8f816', simulator: 'f1', name: 'Audit replay - F1 24 fixture 2024.json', sampleCount: 0, scope: 'all', sampleHz: null, engine: 'native', nativeAvailable: true, captureRate: 'source', counters: {received: 0, rejected: 0, dropped: 0, rows: 0, previewDropped: 0}, lastPacketAt: null, lastSampleAt: null, error: null, ports, receivers: idleAfterReplay.receivers, limits};
const nativeAfter = {...nativeBefore, sampleCount: 103, counters: {received: 11, rejected: 0, dropped: 0, rows: 103, previewDropped: 0}, lastPacketAt: '2026-10-17T16:11:45.888Z', lastSampleAt: '2026-10-17T16:11:45.888Z'};
const wrongIdle = {...idleBefore, ports: {f1: 49654, iracing: 55644, rfactor2: 58461}};
const wrongIdleAfter = {...wrongIdle, error: 'An invalid iRacing packet was rejected. Listening continues.', receivers: {...wrongIdle.receivers, iracing: {listening: true, packets: 28, rejected: 28, lastPacketAt: '2026-10-17T19:51:43.662Z'}}};

const at = iso => Date.parse(iso);

function observe(steps, extra = {}) {
  let snapshot = {...initialSnapshot('local'), reachable: true, httpStatus: 200, streamOpen: true};
  for (const [value, time] of steps) snapshot = {...snapshot, ...reduceStatus(snapshot, value, time, () => false).patch, checkedAt: time};
  return {...snapshot, ...extra};
}

function view(snapshot, now) {
  return recordCardView(snapshot, summarizeRecorder(snapshot, now), now);
}

async function replaySession(year) {
  const adapter = createF1Adapter();
  const rows = [];
  const recording = await readFile(new URL(`../../../tests/recordings/${year}.json`, import.meta.url), 'utf8');
  for (const line of recording.trim().split(/\r?\n/)) rows.push(...adapter(Buffer.from(JSON.parse(line).message.data)).rows);
  return normalizeSession({rows, name: `F1 ${year} capture`}, 'f1');
}

const sessions = [await replaySession(2024), await replaySession(2025)];
const entries = sessions.map(({document}) => ({id: document.id, name: document.name, trackName: document.trackName}));

test('local builds show Record first; Pages shows Analyse first', () => {
  assert.deepEqual(entryCardOrder(false), ['record', 'analyse']);
  assert.deepEqual(entryCardOrder(true), ['analyse', 'record']);
});

test('Pages record card needs the local app and checks nothing', () => {
  const snapshot = initialSnapshot('pages');
  assert.deepEqual(view(snapshot, Date.now()), {kind: 'pages', text: 'Needs the local RaceHub app. A hosted page cannot receive game UDP.'});
});

test('record card before the first status answer says Checking...', () => {
  const result = view(initialSnapshot('local'), Date.now());
  assert.equal(result.kind, 'checking');
  assert.equal(result.check.text, 'Checking...');
});

test('record card when the recorder is not reachable names the start command', () => {
  const now = at('2026-10-17T16:11:27.344Z');
  const down = view({...initialSnapshot('local'), checkedAt: now}, now);
  assert.equal(down.kind, 'unreachable');
  assert.equal(down.check.state, 'fail');
  assert.equal(down.check.text, 'Recorder not reachable. Start it with npm start in the racehub-web folder.');
  assert.equal(entryCopy.retry, 'Retry now');
  const closing = view({...initialSnapshot('local'), checkedAt: now, httpStatus: 503}, now);
  assert.equal(closing.check.text, 'The recorder is shutting down.');
});

test('idle record card shows checks 1 to 3 only, then Not recording.', () => {
  const packetAt = at(idleAfterReplay.receivers.f1.lastPacketAt);
  const before = view(observe([[idleBefore, packetAt - 2000]]), packetAt - 1500);
  assert.equal(before.kind, 'idle');
  assert.equal(before.receiver, 'F1 receiver');
  assert.deepEqual(before.checks.map(check => check.id), ['reachable', 'port', 'packets']);
  assert.deepEqual(before.checks.map(check => check.text),
    ['Recorder reachable', 'Port 21790 listening', 'No packets yet. Check the game\'s UDP output and port.']);
  assert.equal(before.text, 'Not recording.');
  const replayed = observe([[idleBefore, packetAt - 2000], [idleAfterReplay, packetAt + 500]]);
  const arriving = view(replayed, packetAt + 1000).checks[2];
  assert.equal(arriving.state, 'ok');
  assert.match(arriving.text, /^Arriving - \d+\.\d\/s - last 1\.0\u00a0s ago$/);
  const quiet = view(replayed, packetAt + 14_400).checks[2];
  assert.equal(quiet.state, 'neutral');
  assert.equal(quiet.text, 'No new packets for 14\u00a0s. The game can be paused or in a menu.');
});

test('idle record card follows the game whose packets arrived last', () => {
  const packetAt = at(wrongIdleAfter.receivers.iracing.lastPacketAt);
  const snapshot = observe([[wrongIdle, packetAt - 3000], [wrongIdleAfter, packetAt + 500]]);
  assert.equal(receiverGame(snapshot), 'iracing');
  const result = view(snapshot, packetAt + 1000);
  assert.equal(result.receiver, 'iRacing receiver');
  assert.equal(result.checks[1].text, 'Port 55644 listening');
  assert.equal(receiverGame(observe([[idleBefore, packetAt]])), 'f1');
});

test('recording record card shows the name and rows, not the checks', () => {
  const packetAt = at(nativeAfter.lastPacketAt);
  const snapshot = observe([[idleAfterReplay, packetAt - 4000], [nativeBefore, packetAt - 2000], [nativeAfter, packetAt + 400]]);
  const result = view(snapshot, packetAt + 1000);
  assert.deepEqual(result, {kind: 'recording', text: 'Recording Audit replay - F1 24 fixture 2024.json - 103 rows'});
  assert.deepEqual(view({...snapshot, pending: 'stop'}, packetAt + 1000),
    {kind: 'recording', text: result.text, pending: checkCopy.saving});
  assert.equal(recordingText({name: null, rows: 1}), 'Recording - 1 row');
  assert.equal(recordingText({name: null}), 'Recording');
});

test('record card after the recorder stopped answering during a recording shows the warn text', () => {
  const packetAt = at(nativeAfter.lastPacketAt);
  const recording = observe([[nativeBefore, packetAt - 2000], [nativeAfter, packetAt + 400]]);
  const lost = {...recording, reachable: false, httpStatus: undefined, checkedAt: packetAt + 6000};
  const result = view(lost, packetAt + 6000);
  assert.equal(result.kind, 'unreachable-recording');
  assert.match(result.text, /^Recorder not reachable\. Last known state at .+: recording Audit replay - F1 24 fixture 2024\.json\. The recording continues if the recorder process still runs\.$/);
  const stale = view({...recording, checkedAt: packetAt + 20_000}, packetAt + 20_000);
  assert.notEqual(stale.kind, 'recording');
});

test('Continue shows only while the last-opened ID is in the library', () => {
  const catalogue = {status: 'ready', entries};
  const [first, second] = entries;
  const shown = continueLine({lastOpenedId: first.id, catalogue});
  assert.equal(shown.kind, 'continue');
  assert.equal(shown.id, first.id);
  assert.equal(shown.text, first.trackName.trim() ? `Continue: ${first.name} - ${first.trackName.trim()}` : `Continue: ${first.name}`);
  assert.equal(continueLine({lastOpenedId: first.id, catalogue: {status: 'ready', entries: [second]}}), undefined);
  assert.equal(continueLine({lastOpenedId: first.id, catalogue: {status: 'loading', entries: []}}), undefined);
  assert.equal(continueLine({lastOpenedId: undefined, catalogue}), undefined);
  assert.equal(continueLine({recorder: {recording: false, name: null}, lastOpenedId: second.id, catalogue}).id, second.id);
});

test('a running recording hides the Continue line; the record card shows it', () => {
  const catalogue = {status: 'ready', entries};
  assert.equal(continueLine({recorder: {recording: true, name: nativeAfter.name}, lastOpenedId: entries[0].id, catalogue}), undefined);
});

test('Library line uses the catalogue count and hides at zero', () => {
  assert.equal(libraryLine({status: 'ready', entries: []}), undefined);
  assert.equal(libraryLine({status: 'loading', entries: []}), undefined);
  assert.deepEqual(libraryLine({status: 'ready', entries: entries.slice(0, 1)}), {kind: 'count', text: 'Library: 1 session in this browser'});
  assert.deepEqual(libraryLine({status: 'ready', entries}), {kind: 'count', text: `Library: ${entries.length} sessions in this browser`});
  assert.deepEqual(libraryLine({status: 'error', entries, error: 'Cannot read the local session library.'}),
    {kind: 'error', text: 'Cannot read the local session library.'});
});

test('footer states the CC0 scope and links files that exist in this repository', async () => {
  assert.equal(entryCopy.footerScope, 'RaceHub is open source. Its own contributions are dedicated under CC0 1.0.');
  assert.doesNotMatch(entryCopy.footerScope, /public domain/i);
  assert.deepEqual(footerLinks.map(link => link.label), ['Source', 'Licence', 'Notices', 'Docs', 'Contribute', 'Security', 'About']);
  assert.equal(footerLinks.find(link => link.label === 'About').href, '/help/about');
  assert.ok(footerLinks.find(link => link.label === 'About').internal);
  for (const [label, path] of Object.entries(footerRepoFiles)) {
    const link = footerLinks.find(item => item.label === label);
    assert.equal(link.href, repoFileUrl(path));
    assert.equal(link.href.split(`/blob/${sourceRef}/`)[1], path);
    await access(new URL(`../../../${path}`, import.meta.url));
  }
});

test('progress and replace texts follow the spec copy', () => {
  assert.deepEqual(progressValue('Indexing part 2 of 3'), {value: 2, max: 3});
  assert.equal(progressValue('Reading part-000001.parquet'), undefined);
  assert.equal(replacedText('browser-copy'),
    'This recording was already in the library. RaceHub replaced it with the files you chose. It is now a browser copy.');
  assert.equal(lateCancelText(entries[0].name), `The import finished before Cancel. ${entries[0].name} is in the library.`);
  for (const text of [...Object.values(entryCopy), replacedText('recorder-reference')]) assert.doesNotMatch(text, /\u2014/);
});

const fixtureSizes = {};
for (const year of [2024, 2025]) fixtureSizes[year] = (await readFile(new URL(`../../../tests/recordings/${year}.json`, import.meta.url))).byteLength;
const part = (name, size = fixtureSizes[2024]) => ({name, size, head: new Uint8Array()});

test('a part plus a same-size copy with a numbering gap needs a pre-check before import', () => {
  const review = partsReview(planImport([part('part-000003.parquet'), part('part-000001.parquet')]));
  assert.deepEqual(review, {
    title: 'Parquet parts - one recording',
    note: 'Order: by file name. RaceHub checks the recording ID and game in each part header when present. It cannot prove that every part is here.',
    blocked: false,
    parts: [{name: 'part-000001.parquet', size: formatBytes(fixtureSizes[2024]), copy: false}, {name: 'part-000003.parquet', size: formatBytes(fixtureSizes[2024]), copy: true}],
    issues: [{severity: 'warn', text: 'Part 000002 is missing from the numbered set.'},
      {severity: 'warn', text: 'part-000003.parquet has the same size as part-000001.parquet. It can be a duplicate.'}],
    copies: ['part-000003.parquet'],
    actions: [{choice: 'without-copies', label: 'Import 1 part without the copy'}, {choice: 'all', label: 'Import all 2'}],
  });
});

test('a numbering gap alone offers one import action for every part', () => {
  const review = partsReview(planImport([part('part-000001.parquet'), part('part-000003.parquet', fixtureSizes[2025])]));
  assert.deepEqual(review.issues.map(issue => issue.text), ['Part 000002 is missing from the numbered set.']);
  assert.deepEqual(review.copies, []);
  assert.deepEqual(review.actions, [{choice: 'all', label: 'Import 2 parts'}]);
});

test('a single part with a numbering gap needs a pre-check before import', () => {
  const review = partsReview(planImport([part('part-000002.parquet')]));
  assert.deepEqual(review.issues.map(issue => issue.text), ['Part 000001 is missing from the numbered set.']);
  assert.deepEqual(review.actions, [{choice: 'all', label: 'Import 1 part'}]);
});

test('a clean multi-part selection gets a pre-check; a clean single part and a text file do not', () => {
  const clean = partsReview(planImport([part('part-000001.parquet'), part('part-000002.parquet', fixtureSizes[2025])]));
  assert.deepEqual(clean.issues, []);
  assert.deepEqual(clean.actions, [{choice: 'all', label: 'Import 2 parts'}]);
  assert.equal(partsReview(planImport([part('part-000001.parquet'), part('part-000001.parquet', fixtureSizes[2025])])).blocked, true);
  assert.equal(partsReview(planImport([part('part-000001.parquet')])), undefined);
  assert.equal(partsReview(planImport([{name: '2024.json', size: fixtureSizes[2024], head: new Uint8Array()}])), undefined);
});

test('screen readers hear import progress at most every 5 s', () => {
  const start = Date.parse('2026-10-17T16:11:27.344Z');
  assert.equal(progressAnnounceMs, 5000);
  assert.equal(announceDue(start, start + progressAnnounceMs - 1), false);
  assert.equal(announceDue(start, start + progressAnnounceMs), true);
  assert.equal(inLibraryText(entries[0].name), `${entries[0].name} is in the library.`);
});
