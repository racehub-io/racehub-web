import assert from 'node:assert/strict';
import test from 'node:test';
import {emptyMonitor} from '../components/Canvas/Recorder/monitor.ts';
import {formatDateTime} from '../app/format.ts';
import {captureResultText, showsStrip, stopConfirmText, stripContent, summarizeRecorder} from './recorderSummary.ts';

const recording = {recording: true, recordingId: '90d950f6-e249-4b62-a44b-7e7820f8f816', simulator: 'f1', name: 'Audit replay - F1 24 fixture 2024.json', sampleCount: 103, scope: 'all', sampleHz: null, engine: 'native', nativeAvailable: true, captureRate: 'source', counters: {received: 11, rejected: 0, dropped: 0, rows: 103, previewDropped: 0}, lastPacketAt: '2026-10-17T16:11:45.888Z', lastSampleAt: '2026-10-17T16:11:45.888Z', error: null, ports: {f1: 21790, iracing: 21791, rfactor2: 21792}, receivers: {f1: {listening: true, packets: 11, rejected: 0, lastPacketAt: '2026-10-17T16:11:27.344Z'}}};
const idle = {...recording, recording: false, recordingId: null, simulator: null, name: null, sampleCount: 0, scope: null, engine: null, captureRate: 'sampled', counters: null, lastPacketAt: null, lastSampleAt: null};

const seenAt = Date.parse(recording.lastSampleAt);
const rowsKey = `rows:${recording.recordingId}`;
const live = {mode: 'local', reachable: true, httpStatus: 200, checkedAt: seenAt, streamOpen: true, status: recording, statusAt: seenAt,
  lastKnownRecording: {name: recording.name, at: seenAt}, packetsBySimulator: {},
  rows: {key: rowsKey, count: 103, at: seenAt, changedAt: seenAt}, pending: '', monitor: emptyMonitor(), previewRows: 0, previewReady: false};

test('a fresh reachable status that says recording drives the strip', () => {
  const summary = summarizeRecorder(live, seenAt + 2900);
  assert.equal(summary.recording, true);
  assert.equal(summary.unreachableWhileRecording, false);
  assert.equal(summary.name, 'Audit replay - F1 24 fixture 2024.json');
  assert.equal(summary.simulator, 'f1');
  assert.equal(summary.engine, 'native');
  assert.equal(summary.rows, 103);
  assert.equal(summary.lastRowAt, seenAt);
  assert.equal(showsStrip(summary), true);
  assert.deepEqual(stripContent(summary, seenAt + 2900), {kind: 'recording', lead: 'Recording Audit replay - F1 24 fixture 2024.json',
    game: 'F1', engine: 'Native Parquet', rows: '103 rows', lastRow: 'last row 2.9\u00a0s ago'});
  assert.equal(stopConfirmText(summary.name), 'Stop recording and save Audit replay - F1 24 fixture 2024.json?');
});

test('unreachable after a recording gives unreachableWhileRecording and the warn text', () => {
  const failedAt = seenAt + 6000;
  const summary = summarizeRecorder({...live, reachable: false, httpStatus: undefined, checkedAt: failedAt, streamOpen: false}, failedAt);
  assert.equal(summary.recording, false);
  assert.equal(summary.unreachableWhileRecording, true);
  assert.equal(summary.lastKnownAt, seenAt);
  assert.equal(summary.name, 'Audit replay - F1 24 fixture 2024.json');
  assert.equal(summary.rows, undefined);
  assert.equal(showsStrip(summary), true);
  const content = stripContent(summary, failedAt);
  assert.equal(content.kind, 'unreachable');
  assert.equal(content.text, `Recorder not reachable. Last known state at ${formatDateTime(recording.lastSampleAt)}: recording Audit replay - F1 24 fixture 2024.json. The recording continues if the recorder process still runs.`);
});

test('never recording: true from a status older than 10 s', () => {
  const summary = summarizeRecorder(live, seenAt + 10_001);
  assert.equal(summary.recording, false);
  assert.equal(summary.unreachableWhileRecording, true);
  assert.equal(stripContent(summary, seenAt + 10_001).kind, 'unreachable');
  assert.equal(summarizeRecorder(live, seenAt + 10_000).recording, true);
});

test('an idle status shows no strip and no last known recording', () => {
  const summary = summarizeRecorder({...live, status: idle, lastKnownRecording: undefined}, seenAt + 1000);
  assert.equal(summary.recording, false);
  assert.equal(summary.unreachableWhileRecording, false);
  assert.equal(summary.name, null);
  assert.equal(showsStrip(summary), false);
  assert.equal(stripContent(summary, seenAt + 1000), undefined);
  const down = summarizeRecorder({...live, status: idle, lastKnownRecording: undefined, reachable: false}, seenAt + 1000);
  assert.equal(down.unreachableWhileRecording, false);
  assert.equal(showsStrip(down), false);
});

test('the Pages build never reports a recording', () => {
  const summary = summarizeRecorder({...live, mode: 'pages'}, seenAt + 1000);
  assert.equal(summary.recording, false);
  assert.equal(summary.unreachableWhileRecording, false);
  assert.equal(summary.reachable, false);
  assert.equal(showsStrip(summary), false);
});

test('result copy follows the saved card texts', () => {
  assert.equal(captureResultText({kind: 'saved', id: recording.recordingId, name: recording.name, rows: 103, engine: 'native', storage: 'recorder-reference'}),
    'Saved Audit replay - F1 24 fixture 2024.json. 103 rows. The Parquet files stay on the recorder disk. This browser keeps an index.');
  assert.equal(captureResultText({kind: 'saved', id: '6e05244b-8622-46d7-a3dd-ab378570702f', name: 'Audit 2025 fixture - sampled JSON', rows: 7, engine: 'javascript', storage: 'browser-copy'}),
    'Saved Audit 2025 fixture - sampled JSON. 7 rows. The recorder keeps the original files on disk. This browser keeps a copy.');
  assert.equal(captureResultText({kind: 'no-rows', engine: 'native', received: 13, rejected: 13}),
    'No rows decoded from 13 packets. The original packets stay in the recorder folder. Sessions cannot list them yet.');
  assert.equal(captureResultText({kind: 'no-rows', engine: 'javascript'}), 'No rows were recorded. The recorder deleted the empty files.');
  assert.equal(captureResultText({kind: 'stopped-by-recorder', error: 'Native F1 capture supports F1 2024 only. Received format 2025.'}),
    'The recorder stopped this recording: Native F1 capture supports F1 2024 only. Received format 2025.');
});
