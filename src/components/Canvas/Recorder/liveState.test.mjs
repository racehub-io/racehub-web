import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../../../server/adapters.mjs';
import {formatDateTime} from '../../../app/format.ts';
import {checkCopy, receiverChecks, receiverHeadline, rejectedNextAction} from '../../../recorder/receiverChecks.ts';
import {initialSnapshot, reduceStatus} from '../../../recorder/recorderState.ts';
import {summarizeRecorder} from '../../../recorder/recorderSummary.ts';
import {emptyMonitor, mergeMonitor} from './monitor.ts';
import {captureSummary, lastCountersText, liveState, packetsSinceStart, timingDetails, withoutRepeat} from './liveState.ts';

const limits = {maxRows: 500000, maxBytes: 134217728, minSampleHz: 1, maxSampleHz: 60, defaultSampleHz: 10, defaultScope: 'player'};
const ports = {f1: 21790, iracing: 21791, rfactor2: 21792};
const quietReceivers = {iracing: {listening: true, packets: 0, rejected: 0, lastPacketAt: null}, rfactor2: {listening: true, packets: 0, rejected: 0, lastPacketAt: null}};
const idleBefore = {recording: false, recordingId: null, simulator: null, name: null, sampleCount: 0, scope: null, sampleHz: null, engine: null, nativeAvailable: true, captureRate: 'sampled', counters: null, lastPacketAt: null, lastSampleAt: null, error: null, ports, receivers: {f1: {listening: true, packets: 0, rejected: 0, lastPacketAt: null}, ...quietReceivers}, limits};
const idleAfterReplay = {...idleBefore, receivers: {f1: {listening: true, packets: 11, rejected: 0, lastPacketAt: '2026-10-17T16:11:27.344Z'}, ...quietReceivers}};
const nativeBefore = {recording: true, recordingId: '90d950f6-e249-4b62-a44b-7e7820f8f816', simulator: 'f1', name: 'Audit replay - F1 24 fixture 2024.json', sampleCount: 0, scope: 'all', sampleHz: null, engine: 'native', nativeAvailable: true, captureRate: 'source', counters: {received: 0, rejected: 0, dropped: 0, rows: 0, previewDropped: 0}, lastPacketAt: null, lastSampleAt: null, error: null, ports, receivers: idleAfterReplay.receivers, limits};
const nativePackets = {...nativeBefore, counters: {received: 11, rejected: 0, dropped: 0, rows: 0, previewDropped: 0}, lastPacketAt: '2026-10-17T16:11:45.888Z'};
const nativeAfter = {...nativeBefore, sampleCount: 103, counters: {received: 11, rejected: 0, dropped: 0, rows: 103, previewDropped: 0}, lastPacketAt: '2026-10-17T16:11:45.888Z', lastSampleAt: '2026-10-17T16:11:45.888Z'};
const afterStop = {...idleAfterReplay};
const native2025 = {...nativeBefore, recordingId: 'da2d626a-c39c-4acf-bc1f-7aaea23d4aab', name: 'Audit 2025 fixture - native', sampleCount: 0, counters: {received: 13, rejected: 13, dropped: 0, rows: 0, previewDropped: 0}, lastPacketAt: '2026-10-17T16:15:02.100Z', error: 'Native F1 capture supports F1 2024 only. Received format 2025.'};
const native2025AfterStop = {...idleAfterReplay, error: native2025.error};
const json2024 = {...idleBefore, recording: true, recordingId: '6e05244b-8622-46d7-a3dd-ab378570702f', simulator: 'f1', name: 'Receiver check replay - Sampled JSON', engine: 'javascript', scope: 'all', sampleHz: 10, sampleCount: 1, lastPacketAt: '2026-10-17T16:18:07.603Z', lastSampleAt: '2026-10-17T16:18:07.148Z', receivers: {f1: {listening: true, packets: 22, rejected: 0, lastPacketAt: '2026-10-17T16:18:07.603Z'}, ...quietReceivers}};

const at = iso => Date.parse(iso);
const packetAt = at(nativeAfter.lastPacketAt);
const nativeSetup = {simulator: 'f1', engine: 'native', scope: 'all', sampleHz: '10', name: ''};
const jsonSetup = {...nativeSetup, engine: 'javascript'};

const records = (await readFile(new URL('../../../../tests/recordings/2024.json', import.meta.url), 'utf8')).trim().split('\n').map(line => JSON.parse(line));
const sessionId = records.find(record => record.parsed.m_header.m_packetId === 6).parsed.m_header.m_sessionUID;
const adapter = createF1Adapter();
const fixtureRows = records.filter(record => record.parsed.m_header.m_sessionUID === sessionId)
  .sort((a, b) => a.parsed.m_header.m_sessionTime - b.parsed.m_header.m_sessionTime)
  .flatMap(record => adapter(Buffer.from(record.message.data)).rows);
const monitor = mergeMonitor(emptyMonitor(), fixtureRows, packetAt, 'f1', true);

function observe(steps, extra = {}, handled = () => false) {
  let snapshot = {...initialSnapshot('local'), reachable: true, httpStatus: 200, streamOpen: true};
  for (const [value, time] of steps) snapshot = {...snapshot, ...reduceStatus(snapshot, value, time, handled).patch, checkedAt: time};
  return {...snapshot, ...extra};
}

function state(snapshot, now, setup = nativeSetup) {
  const summary = summarizeRecorder(snapshot, now);
  const checks = receiverChecks(snapshot, setup.simulator, now);
  return {...liveState({snapshot, summary, checks, setup, now}), checks, headline: receiverHeadline(checks, summary.recording)};
}

const recordingSteps = [[idleAfterReplay, packetAt - 4000], [nativeBefore, packetAt - 2000], [nativeAfter, packetAt + 400]];

test('checking and disconnected: Start stays visible with a reason, Retry is offered', () => {
  const checking = state(initialSnapshot('local'), packetAt);
  assert.equal(checking.id, 'checking');
  assert.equal(checking.bar.lead, 'Checking...');
  assert.deepEqual(checking.primary, {kind: 'start', label: 'Start recording', busy: false, disabledReason: 'Start is not available: checking the recorder.'});
  const down = state({...initialSnapshot('local'), checkedAt: packetAt}, packetAt);
  assert.equal(down.id, 'disconnected');
  assert.deepEqual(down.bar, {tone: 'danger', lead: 'Recorder not reachable', detail: 'Start it with npm start.', retry: true});
  assert.equal(down.primary.disabledReason, 'Start is not available: the recorder is not reachable.');
  assert.equal(down.checks.find(check => check.id === 'reachable').state, 'fail');
  assert.ok(down.checks.slice(1).every(check => check.state === 'unknown'));
  assert.equal(down.drivers.message, 'Decoded values appear after you start recording. Recording never starts by itself.');
  const closing = state({...initialSnapshot('local'), checkedAt: packetAt, httpStatus: 503}, packetAt);
  assert.equal(closing.bar.lead, 'The recorder is shutting down.');
  const withValues = state({...observe(recordingSteps, {monitor}), reachable: false, checkedAt: packetAt + 1000, lastKnownRecording: undefined}, packetAt + 1000);
  assert.equal(withValues.id, 'disconnected');
  assert.deepEqual(withValues.drivers, {kind: 'table', frozen: false, label: 'From the last preview. Not current.'});
});

test('disconnected while recording: warn bar with the last known time, Stop has a reason', () => {
  const snapshot = {...observe(recordingSteps, {monitor}), reachable: false, httpStatus: undefined, checkedAt: packetAt + 6000, streamOpen: false};
  const view = state(snapshot, packetAt + 6000);
  assert.equal(view.id, 'disconnected-recording');
  assert.equal(view.bar.tone, 'warn');
  assert.equal(view.bar.lead, `Recorder not reachable. Last known at ${formatDateTime(new Date(packetAt + 400).toISOString())}: recording Audit replay - F1 24 fixture 2024.json.`);
  assert.equal(view.bar.short, 'Recorder not reachable');
  assert.equal(view.bar.retry, true);
  assert.deepEqual(view.primary, {kind: 'stop', label: 'Stop and save', busy: false, disabledReason: 'The recorder is not reachable.'});
  assert.equal(view.drivers.label, 'From the last preview. Not current.');
  assert.equal(view.setupLocked, true);
  assert.equal(state({...snapshot, monitor: emptyMonitor()}, packetAt + 6000).drivers.message, 'No preview values reached this tab yet.');
});

test('waiting and packets while idle: Ready to record, decoded values only after Start', () => {
  const waiting = state(observe([[idleBefore, packetAt]]), packetAt + 100);
  assert.equal(waiting.id, 'waiting');
  assert.equal(waiting.bar.lead, 'Ready to record');
  assert.equal(withoutRepeat(waiting.headline, waiting.checks).text, 'Ready to record');
  assert.equal(waiting.checks.find(check => check.id === 'packets').text, checkCopy.noPackets);
  assert.equal(waiting.drivers.message, 'Decoded values appear after you start recording. Recording never starts by itself.');
  assert.deepEqual(waiting.primary, {kind: 'start', label: 'Start recording', busy: false});
  const replayAt = at(idleAfterReplay.receivers.f1.lastPacketAt);
  const idle = state(observe([[idleBefore, replayAt - 2000], [idleAfterReplay, replayAt + 500]]), replayAt + 1000);
  assert.equal(idle.id, 'packets-idle');
  assert.equal(idle.bar.lead, 'Ready to record. Packets arriving.');
  assert.equal(idle.checks.find(check => check.id === 'valid').state, 'not-checked');
  assert.notEqual(idle.headline.text, 'All checks pass');
  assert.equal(idle.setupLocked, false);
  const held = state(observe([[{...idleBefore, receivers: {...idleBefore.receivers, f1: {...idleBefore.receivers.f1, listening: false}}}, packetAt]]), packetAt + 100);
  assert.equal(held.bar.tone, 'danger');
  assert.equal(held.bar.lead, held.checks.find(check => check.id === 'port').text);
  assert.equal(held.primary.disabledReason, 'Start is not available: port 21790 is not bound.');
  const badRate = state(observe([[idleBefore, packetAt]]), packetAt, {...jsonSetup, sampleHz: '0'});
  assert.equal(badRate.primary.disabledReason, 'Start is not available: choose a whole sample rate from 1 to 60.');
  const noNative = state(observe([[{...idleBefore, nativeAvailable: false}, packetAt]]), packetAt);
  assert.equal(noNative.primary.disabledReason, 'Start is not available: the native engine was not found. Choose Sampled JSON, or build the native engine.');
  assert.equal(state(observe([[{...idleBefore, nativeAvailable: false}, packetAt]]), packetAt, jsonSetup).primary.disabledReason, undefined);
});

test('starting: the bar names the engine, Start shows Starting... and stays busy', () => {
  const snapshot = observe([[idleBefore, packetAt]], {pending: 'start'});
  const native = state(snapshot, packetAt);
  assert.equal(native.id, 'starting');
  assert.equal(native.bar.lead, 'Starting native capture...');
  assert.deepEqual(native.primary, {kind: 'start', label: 'Starting...', busy: true});
  assert.equal(native.setupLocked, true);
  assert.equal(state(snapshot, packetAt, jsonSetup).bar.lead, 'Starting Sampled JSON recording...');
});

test('recording, waiting for packets and with packets but no rows', () => {
  const noPackets = state(observe([[idleAfterReplay, packetAt - 4000], [nativeBefore, packetAt - 2000]]), packetAt);
  assert.equal(noPackets.id, 'recording-no-packets');
  assert.deepEqual(noPackets.bar, {tone: 'rec', lead: 'Recording', name: 'Audit replay - F1 24 fixture 2024.json', retry: false});
  assert.equal(noPackets.drivers.message, 'Recording. No packets yet. Check that the game sends UDP to port 21790.');
  assert.deepEqual(noPackets.primary, {kind: 'stop', label: 'Stop and save', busy: false});
  assert.equal(noPackets.setupLocked, true);
  const snapshot = observe([[idleAfterReplay, packetAt - 4000], [nativeBefore, packetAt - 2000], [nativePackets, packetAt + 400]]);
  assert.equal(packetsSinceStart(snapshot), 11);
  const noRows = state(snapshot, packetAt + 1000);
  assert.equal(noRows.id, 'recording-no-rows');
  assert.equal(noRows.checks.find(check => check.id === 'valid').text, 'No rows decoded yet.');
  assert.equal(noRows.drivers.message, 'Packets arrive. No decoded rows yet.');
  const later = observe([[idleAfterReplay, packetAt - 4000], [nativeBefore, packetAt - 2000], [nativePackets, packetAt + 400], [nativePackets, packetAt + 11_500]]);
  assert.equal(state(later, packetAt + 12_000).id, 'recording-no-rows');
  assert.equal(state(later, packetAt + 12_000).drivers.message, 'No decoded rows yet.');
});

test('metadata only, recording and quiet recording', () => {
  const metadata = state(observe(recordingSteps, {monitor, previewRows: 20, previewReady: false}), packetAt + 1000);
  assert.equal(metadata.id, 'metadata-only');
  assert.equal(metadata.checks.find(check => check.id === 'valid').text, checkCopy.metadataOnly);
  assert.deepEqual(metadata.drivers, {kind: 'table', frozen: false});
  const live = state(observe(recordingSteps, {monitor, previewRows: 103, previewReady: true}), packetAt + 1000);
  assert.equal(live.id, 'recording');
  assert.deepEqual(live.headline, {state: 'ok', text: 'All checks pass'});
  assert.deepEqual(live.drivers, {kind: 'table', frozen: false});
  assert.equal(live.captureLoss, undefined);
  assert.deepEqual(live.notices, []);
  assert.equal(state(observe(recordingSteps, {previewRows: 103, previewReady: true}), packetAt + 1000).drivers.message, 'No preview values reached this tab yet.');
  const quiet = state(observe([...recordingSteps, [nativeAfter, packetAt + 13_400]], {monitor, previewRows: 103, previewReady: true}), packetAt + 14_400);
  assert.equal(quiet.id, 'recording-quiet');
  assert.equal(quiet.checks.find(check => check.id === 'packets').text, 'No new packets for 14\u00a0s. The game can be paused or in a menu.');
  assert.equal(quiet.bar.lead, 'Recording');
  assert.notEqual(quiet.headline.state, 'ok');
});

test('rejecting: all 2025 packets rejected with the recorder message in danger style', () => {
  const view = state(observe([[idleAfterReplay, packetAt - 4000], [{...native2025, counters: {...native2025.counters, received: 0, rejected: 0}, error: null}, packetAt - 2000], [native2025, packetAt]]), packetAt + 500);
  assert.equal(view.id, 'rejecting');
  const valid = view.checks.find(check => check.id === 'valid');
  assert.equal(valid.state, 'fail');
  assert.equal(valid.text, 'All packets rejected - 13 of 13. Recorder message: Native F1 capture supports F1 2024 only. Received format 2025.');
  assert.equal(valid.nextAction, checkCopy.nativeF1Rejected);
  assert.deepEqual(view.headline, {state: 'fail', text: 'Recording. All packets rejected.'});
  assert.deepEqual(view.notices, [{id: 'recorder-message', tone: 'error', lead: 'Recorder message:', text: 'Native F1 capture supports F1 2024 only. Received format 2025.'}]);
  assert.equal(view.drivers.message, 'Nothing decoded. Native capture accepts F1 24 packets only. Stop, then select Sampled JSON.');
  assert.deepEqual(view.primary, {kind: 'stop', label: 'Stop and save', busy: false});
});

test('rejecting: iRacing and rFactor 2 get their own next action', () => {
  const iracingSetup = {...jsonSetup, simulator: 'iracing'};
  const iracingStart = {...json2024, recordingId: 'b1d0c3e2-6a8f-4f0e-9a51-3c1f2b7d9e04', simulator: 'iracing', name: 'iRacing bridge check', sampleCount: 0, lastSampleAt: null, receivers: idleAfterReplay.receivers};
  const iracingRejected = {...iracingStart, receivers: {...idleAfterReplay.receivers, iracing: {listening: true, packets: 5, rejected: 5, lastPacketAt: nativeAfter.lastPacketAt}}};
  const iracingSnapshot = observe([[idleAfterReplay, packetAt - 4000], [iracingStart, packetAt - 2000], [iracingRejected, packetAt]]);
  const iracing = state(iracingSnapshot, packetAt + 500, iracingSetup);
  assert.equal(iracing.id, 'rejecting');
  const next = 'Packets reach port 21791, but none is a RaceHub bridge packet. Check that only the racehub-iracing-udp bridge sends to this port.';
  assert.equal(iracing.drivers.message, `Nothing decoded. ${next}`);
  assert.equal(iracing.checks.find(check => check.id === 'valid').nextAction, next);

  const rfactorStart = {...nativeBefore, recordingId: '4f6a2d1c-8b3e-4c7a-b2d9-0e5f1a6c3b87', simulator: 'rfactor2', name: 'rFactor 2 broadcaster check'};
  const rfactorRejected = {...rfactorStart, counters: {received: 7, rejected: 7, dropped: 0, rows: 0, previewDropped: 0}, lastPacketAt: nativeAfter.lastPacketAt};
  const rfactor = state(observe([[idleAfterReplay, packetAt - 4000], [rfactorStart, packetAt - 2000], [rfactorRejected, packetAt]]), packetAt + 500, {...nativeSetup, simulator: 'rfactor2'});
  assert.equal(rfactor.id, 'rejecting');
  const rfactorNext = 'Packets reach port 21792, but none is a broadcaster packet. Check that only the rfactor2-udp-broadcaster plug-in sends to this port, with telemetry and scoring enabled.';
  assert.equal(rfactor.drivers.message, `Nothing decoded. ${rfactorNext}`);
  assert.equal(rfactor.checks.find(check => check.id === 'valid').nextAction, rfactorNext);

  assert.equal(rejectedNextAction('iracing', undefined), 'Packets reach the recorder port, but none is a RaceHub bridge packet. Check that only the racehub-iracing-udp bridge sends to this port.');
  assert.equal(rejectedNextAction('rfactor2', undefined), 'Packets reach the recorder port, but none is a broadcaster packet. Check that only the rfactor2-udp-broadcaster plug-in sends to this port, with telemetry and scoring enabled.');
  assert.equal(rejectedNextAction('f1', 21790), undefined);
});

test('capture loss shows its own line while recording and after the stop', () => {
  const lossy = {...nativeAfter, counters: {...nativeAfter.counters, dropped: 2}, error: 'The native queue overflowed. The capture counters report missing packets.'};
  const view = state(observe([...recordingSteps.slice(0, 2), [lossy, packetAt + 400]], {monitor, previewRows: 103, previewReady: true}), packetAt + 1000);
  assert.equal(view.captureLoss, 'Capture loss: the native queue dropped 2 packets before writing.');
  assert.deepEqual(view.notices, [{id: 'recorder-message', tone: 'warn', lead: 'Recorder message:', text: lossy.error}]);
  const stopped = state(observe([...recordingSteps.slice(0, 2), [lossy, packetAt + 400], [{...afterStop, error: lossy.error}, packetAt + 2000]], {}, () => true), packetAt + 2500);
  assert.equal(stopped.captureLoss, 'Capture loss: the native queue dropped 2 packets before writing.');
  assert.equal(stopped.notices[0].title, 'From the last recording');
});

test('saving: frozen values from the last preview, Saving... stays busy', () => {
  const view = state(observe(recordingSteps, {monitor, pending: 'stop', previewRows: 103, previewReady: true}), packetAt + 1000);
  assert.equal(view.id, 'saving');
  assert.equal(view.bar.lead, 'Saving Audit replay - F1 24 fixture 2024.json... Native capture can take up to 60\u00a0s.');
  assert.equal(view.bar.short, 'Saving...');
  assert.deepEqual(view.primary, {kind: 'stop', label: 'Saving...', busy: true});
  assert.deepEqual(view.drivers, {kind: 'table', frozen: true, label: 'Recording ended. Values from the last preview.'});
  assert.equal(view.result, undefined);
  const json = state(observe([[idleBefore, packetAt - 2000], [json2024, packetAt]], {pending: 'stop'}), packetAt + 500, jsonSetup);
  assert.equal(json.bar.lead, 'Saving Receiver check replay - Sampled JSON...');
});

test('saved: native and Sampled JSON cards with the next actions', () => {
  const snapshot = observe([...recordingSteps, [afterStop, packetAt + 2000]], {monitor}, () => true);
  const saved = {kind: 'saved', id: nativeAfter.recordingId, name: nativeAfter.name, rows: 103, engine: 'native', storage: 'recorder-reference'};
  const view = state({...snapshot, result: saved}, packetAt + 2500);
  assert.equal(view.id, 'saved');
  assert.deepEqual(view.result, {
    kind: 'saved', tone: 'ok', heading: 'Saved', sessionId: nativeAfter.recordingId, actions: ['show-in-sessions', 'open-in-analyse'],
    text: 'Saved Audit replay - F1 24 fixture 2024.json. 103 rows. The Parquet files stay on the recorder disk. This browser keeps an index.',
    counters: 'Last counters seen in this tab: 11 packets, 0 rejected, 0 dropped.',
  });
  assert.equal(view.drivers.label, 'Recording ended. Values from the last preview.');
  assert.deepEqual(view.primary, {kind: 'start', label: 'Start recording', busy: false});
  assert.equal(view.checks.find(check => check.id === 'recording').text, 'Saved');
  assert.equal(lastCountersText(snapshot), 'Last counters seen in this tab: 11 packets, 0 rejected, 0 dropped.');
  const jsonSnapshot = observe([[idleBefore, packetAt - 2000], [json2024, packetAt], [idleBefore, packetAt + 1000]], {}, () => true);
  const jsonView = state({...jsonSnapshot, result: {kind: 'saved', id: json2024.recordingId, name: json2024.name, rows: 1, engine: 'javascript', storage: 'browser-copy'}}, packetAt + 1500, jsonSetup);
  assert.equal(jsonView.result.text, 'Saved Receiver check replay - Sampled JSON. 1 row. The recorder keeps the original files on disk. This browser keeps a copy.');
  assert.equal(jsonView.result.counters, undefined);
});

test('saved on disk but the browser add failed', () => {
  const snapshot = observe([...recordingSteps, [afterStop, packetAt + 2000]], {}, () => true);
  const view = state({...snapshot, result: {kind: 'import-failed', id: nativeAfter.recordingId, reason: 'Could not add the recording to this browser.'}}, packetAt + 2500);
  assert.equal(view.id, 'import-failed');
  assert.equal(view.result.heading, 'Saved on the recorder disk');
  assert.equal(view.result.text, 'Saved on the recorder disk. Adding it to this browser failed: Could not add the recording to this browser.');
  assert.deepEqual(view.result.actions, ['add-from-recorder']);
  assert.equal(view.result.sessionId, nativeAfter.recordingId);
});

test('stopped with no rows: native 2025 keeps its packets; the old error is from the last recording', () => {
  const steps = [[idleAfterReplay, packetAt - 4000], [{...native2025, counters: {...native2025.counters, received: 0, rejected: 0}, error: null}, packetAt - 2000], [native2025, packetAt], [native2025AfterStop, packetAt + 2000]];
  const snapshot = observe(steps, {}, () => true);
  const view = state({...snapshot, result: {kind: 'no-rows', engine: 'native', received: 13, rejected: 13}}, packetAt + 2500);
  assert.equal(view.id, 'stopped-no-rows');
  assert.equal(view.result.text, 'No rows decoded from 13 packets. The original packets stay in the recorder folder. Sessions cannot list them yet.');
  assert.deepEqual(view.result.actions, []);
  assert.equal(view.result.counters, 'Last counters seen in this tab: 13 packets, 13 rejected, 0 dropped.');
  assert.deepEqual(view.notices, [{id: 'recorder-message', tone: 'warn', lead: 'Recorder message:', text: native2025.error, title: 'From the last recording'}]);
  assert.match(view.checks.find(check => check.id === 'recording').text, /^Not recording$/);
  const json = state({...observe([[idleBefore, packetAt - 2000], [json2024, packetAt], [idleBefore, packetAt + 1000]], {}, () => true), result: {kind: 'no-rows', engine: 'javascript'}}, packetAt + 1500, jsonSetup);
  assert.equal(json.result.text, 'No rows were recorded. The recorder deleted the empty files.');
});

test('stopped by the recorder: warn bar until a session event brings the Saved card', () => {
  const reason = 'The game session changed. The recording was saved. Start a new recording for the new session.';
  const snapshot = observe([[idleBefore, packetAt - 2000], [json2024, packetAt], [{...idleBefore, error: reason}, packetAt + 1000]], {monitor});
  assert.deepEqual(snapshot.result, {kind: 'stopped-by-recorder', error: reason});
  const view = state(snapshot, packetAt + 1500, jsonSetup);
  assert.equal(view.id, 'stopped-by-recorder');
  assert.deepEqual(view.bar, {tone: 'warn', lead: `The recorder stopped this recording: ${reason.replace(/\.$/, '')}.`, short: 'Stopped by the recorder', retry: false});
  assert.equal(view.result, undefined);
  assert.deepEqual(view.notices, []);
  assert.equal(view.checks.find(check => check.id === 'recording').state, 'warn');
  assert.equal(view.drivers.label, 'Recording ended. Values from the last preview.');
  assert.deepEqual(view.primary, {kind: 'start', label: 'Start recording', busy: false});
  const silent = state(observe([[idleBefore, packetAt - 2000], [json2024, packetAt], [idleBefore, packetAt + 1000]]), packetAt + 1500, jsonSetup);
  assert.equal(silent.bar.lead, 'The recorder stopped this recording: no reason reported.');
});

test('errors, info messages and recorder messages are separate notices', () => {
  const error = state(observe([[idleBefore, packetAt]], {localError: 'Could not start recording.'}), packetAt);
  assert.deepEqual(error.notices, [{id: 'local-error', tone: 'error', text: 'Could not start recording.', live: 'alert'}]);
  const info = state(observe([[{...idleBefore, error: 'An interrupted recording was recovered.'}, packetAt]]), packetAt);
  assert.deepEqual(info.notices, [{id: 'recorder-info', tone: 'info', text: 'An interrupted recording was recovered.'}]);
  const port = 'The F1 UDP port is unavailable. Stop the other recorder or select another port.';
  const idle = state(observe([[{...idleBefore, error: port}, packetAt]]), packetAt);
  assert.deepEqual(idle.notices, [{id: 'recorder-message', tone: 'warn', lead: 'Recorder message:', text: port}]);
  const unreachable = state({...observe([[{...idleBefore, error: port}, packetAt]]), reachable: false, checkedAt: packetAt + 5000}, packetAt + 5000);
  assert.deepEqual(unreachable.notices, []);
});

test('Pages has no receiver: the bar says so and Start is never available', () => {
  const view = state(initialSnapshot('pages'), packetAt);
  assert.equal(view.id, 'pages');
  assert.equal(view.bar.lead, checkCopy.pages);
  assert.equal(view.primary.disabledReason, 'Start is not available: the recorder is not reachable.');
  assert.equal(view.drivers.message, checkCopy.pages);
});

test('capture summary and timing details keep technical words out of the main view', () => {
  const idle = observe([[idleAfterReplay, packetAt]]);
  assert.deepEqual(captureSummary(idle, nativeSetup), ['F1', 'Native Parquet - source rate', 'All drivers', 'UDP 21790']);
  assert.deepEqual(captureSummary(idle, {...jsonSetup, scope: 'player'}), ['F1', 'Sampled JSON - 10 per second per driver', 'Your car only', 'UDP 21790']);
  const recording = observe(recordingSteps, {monitor, previewRows: 103, previewReady: true});
  assert.deepEqual(captureSummary(recording, nativeSetup), ['F1', 'Native Parquet - source rate', 'All drivers', '103 rows', 'Setup locked']);
  const native = timingDetails({snapshot: recording, simulator: 'f1', now: packetAt + 1000, previewWindow: 3000});
  assert.deepEqual(native.map(group => group.title), ['Capture', 'Counters', 'Preview', 'Clock']);
  assert.ok(native[0].notes.includes('Native engine found at start-up. RaceHub cannot read its version yet.'));
  assert.ok(native[1].items.some(item => item.label === 'Node receiver (not this capture): packets' && item.value === '11'));
  assert.ok(native[1].notes.includes('Zero drops does not prove a complete capture.'));
  assert.ok(native[1].notes.includes('Preview only. The recording is not affected.'));
  assert.ok(native[2].notes.includes('Preview window: latest 3,000 rows.'));
  assert.ok(native[3].notes.includes('Ages show when this browser first saw a newer source timestamp. They are not network latency.'));
  assert.ok(!native[3].notes.includes('Measurement age is unknown for sampled rows.'));
  const sampled = timingDetails({snapshot: observe([[idleBefore, packetAt - 2000], [json2024, packetAt]]), simulator: 'f1', now: packetAt + 500, previewWindow: 3000});
  assert.ok(sampled[3].notes.includes('Measurement age is unknown for sampled rows.'));
  assert.ok(sampled[1].items.every(item => !item.label.startsWith('Node')));
});

test('Sampled JSON timing counters count from the start of the recording', () => {
  const second = {...json2024, sampleCount: 20, receivers: {...json2024.receivers, f1: {...json2024.receivers.f1, packets: 33}}};
  const counters = snapshot => Object.fromEntries(timingDetails({snapshot, simulator: 'f1', now: packetAt + 3000, previewWindow: 3000})[1].items.map(item => [item.label, item.value]));
  const steps = [[idleAfterReplay, packetAt - 2000], [json2024, packetAt], [second, packetAt + 1000]];
  assert.deepEqual(counters(observe(steps)), {
    Rows: '20', 'Packets in the recording': '11', 'Rejected in the recording': '0',
    'Packets since the recorder started': '33', 'Rejected since the recorder started': '0',
  });
  const stopped = observe([...steps, [{...idleAfterReplay, receivers: second.receivers}, packetAt + 2000]], {}, () => true);
  assert.equal(counters(stopped)['Packets in the recording'], '11');
  const unseen = observe([[second, packetAt + 1000]]);
  assert.equal(counters(unseen)['Packets in the recording'], 'Not received');
  assert.deepEqual(Object.keys(counters(observe([[idleAfterReplay, packetAt]]))), ['Rows', 'Packets since the recorder started', 'Rejected since the recorder started']);
});
