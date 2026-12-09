import assert from 'node:assert/strict';
import test from 'node:test';
import {
  captureLoss, checkCopy, checkName, lastRecordingText, receiverChecks, receiverHeadline, receiverNowText,
} from './receiverChecks.ts';
import {initialSnapshot, reduceStatus} from './recorderState.ts';

const limits = {maxRows: 500000, maxBytes: 134217728, minSampleHz: 1, maxSampleHz: 60, defaultSampleHz: 10, defaultScope: 'player'};
const ports = {f1: 21790, iracing: 21791, rfactor2: 21792};
const quietReceivers = {iracing: {listening: true, packets: 0, rejected: 0, lastPacketAt: null}, rfactor2: {listening: true, packets: 0, rejected: 0, lastPacketAt: null}};
const idleBefore = {recording: false, recordingId: null, simulator: null, name: null, sampleCount: 0, scope: null, sampleHz: null, engine: null, nativeAvailable: true, captureRate: 'sampled', counters: null, lastPacketAt: null, lastSampleAt: null, error: null, ports, receivers: {f1: {listening: true, packets: 0, rejected: 0, lastPacketAt: null}, ...quietReceivers}, limits};
const idleAfterReplay = {...idleBefore, receivers: {f1: {listening: true, packets: 11, rejected: 0, lastPacketAt: '2026-10-17T16:11:27.344Z'}, ...quietReceivers}};
const nativeBefore = {recording: true, recordingId: '90d950f6-e249-4b62-a44b-7e7820f8f816', simulator: 'f1', name: 'Audit replay - F1 24 fixture 2024.json', sampleCount: 0, scope: 'all', sampleHz: null, engine: 'native', nativeAvailable: true, captureRate: 'source', counters: {received: 0, rejected: 0, dropped: 0, rows: 0, previewDropped: 0}, lastPacketAt: null, lastSampleAt: null, error: null, ports, receivers: idleAfterReplay.receivers, limits};
const nativeAfter = {...nativeBefore, sampleCount: 103, counters: {received: 11, rejected: 0, dropped: 0, rows: 103, previewDropped: 0}, lastPacketAt: '2026-10-17T16:11:45.888Z', lastSampleAt: '2026-10-17T16:11:45.888Z'};
const afterStop = {...idleAfterReplay};
const native2025 = {...nativeBefore, recordingId: 'da2d626a-c39c-4acf-bc1f-7aaea23d4aab', name: 'Audit 2025 fixture - native', sampleCount: 0, counters: {received: 13, rejected: 13, dropped: 0, rows: 0, previewDropped: 0}, error: 'Native F1 capture supports F1 2024 only. Received format 2025.'};
const native2025AfterStop = {...idleAfterReplay, error: native2025.error};
const json2025Waiting = {...idleBefore, recording: true, recordingId: '6e05244b-8622-46d7-a3dd-ab378570702f', simulator: 'f1', name: 'Audit 2025 fixture - sampled JSON', engine: 'javascript', scope: 'all', sampleHz: 10, sampleCount: 0, counters: null, lastPacketAt: '2026-10-17T16:18:02.750Z', lastSampleAt: null, receivers: {f1: {listening: true, packets: 24, rejected: 0, lastPacketAt: '2026-10-17T16:18:02.750Z'}, ...quietReceivers}};
const json2025 = {...json2025Waiting, sampleCount: 7, lastPacketAt: '2026-10-17T16:18:07.603Z', lastSampleAt: '2026-10-17T16:18:07.148Z', receivers: {f1: {listening: true, packets: 37, rejected: 0, lastPacketAt: '2026-10-17T16:18:07.603Z', playerAvailable: false}, ...quietReceivers}};
const wrongPorts = {f1: 49654, iracing: 55644, rfactor2: 58461};
const wrongIdle = {...idleBefore, ports: wrongPorts, receivers: {f1: {listening: true, packets: 0, rejected: 0, lastPacketAt: null}, ...quietReceivers}};
const wrongStart = {...wrongIdle, recording: true, recordingId: '327d9376-c816-4789-82dd-755da317e976', simulator: 'iracing', name: 'Wrong game - F1 24 packets on the iRacing port', scope: 'all', sampleHz: 10, engine: 'javascript'};
const wrongRejected = {...wrongStart, lastPacketAt: '2026-10-17T19:51:43.662Z', error: 'An invalid iRacing packet was rejected. Listening continues.', receivers: {...wrongIdle.receivers, iracing: {listening: true, packets: 28, rejected: 28, lastPacketAt: '2026-10-17T19:51:43.662Z'}}};
const wrongIdleAfter = {...wrongIdle, error: wrongRejected.error, receivers: wrongRejected.receivers};
const wrongSecond = {...wrongRejected, recordingId: '6aad41cd-e9c5-4bd9-908d-9c5c14b927cd', name: 'Wrong game - second recording', error: null};

const at = iso => Date.parse(iso);

function observe(steps, extra = {}) {
  let snapshot = {...initialSnapshot('local'), reachable: true, httpStatus: 200, streamOpen: true};
  for (const [value, time] of steps) snapshot = {...snapshot, ...reduceStatus(snapshot, value, time, () => false).patch, checkedAt: time};
  return {...snapshot, ...extra};
}
const byId = checks => Object.fromEntries(checks.map(check => [check.id, check]));

test('idle with 11 packets: valid telemetry is not checked and the headline never passes', () => {
  const packetAt = at(idleAfterReplay.receivers.f1.lastPacketAt);
  const snapshot = observe([[idleBefore, packetAt - 2000], [idleAfterReplay, packetAt + 500]]);
  const checks = receiverChecks(snapshot, 'f1', packetAt + 1000);
  const check = byId(checks);
  assert.deepEqual(checks.map(item => item.id), ['reachable', 'stream', 'port', 'packets', 'valid', 'recording']);
  assert.equal(check.reachable.state, 'ok');
  assert.equal(check.reachable.text, 'Recorder reachable');
  assert.equal(check.stream.text, 'Live updates connected');
  assert.equal(check.port.text, 'Port 21790 listening');
  assert.equal(check.packets.state, 'ok');
  assert.match(check.packets.text, /^Arriving - \d+\.\d\/s - last 1\.0\u00a0s ago$/);
  assert.equal(check.valid.state, 'not-checked');
  assert.equal(check.valid.text, 'Checked only while recording. Idle packets are counted, not decoded.');
  assert.equal(check.recording.text, 'Not recording');
  const headline = receiverHeadline(checks, false);
  assert.equal(headline.state, 'neutral');
  assert.match(headline.text, /^Ready to record\. Arriving - \d+\.\d\/s - last 1\.0\u00a0s ago\.$/);
});

test('0.0/s with a recent rise is Quiet, never ok; no rise for 10 s is neutral', () => {
  const packetAt = at(idleAfterReplay.receivers.f1.lastPacketAt);
  const snapshot = observe([[idleAfterReplay, packetAt + 500], [idleAfterReplay, packetAt + 2500]]);
  const quiet = byId(receiverChecks(snapshot, 'f1', packetAt + 2900)).packets;
  assert.equal(quiet.state, 'neutral');
  assert.equal(quiet.text, 'Quiet - last packet 2.9\u00a0s ago');
  const stale = byId(receiverChecks(snapshot, 'f1', packetAt + 14_400)).packets;
  assert.equal(stale.state, 'neutral');
  assert.equal(stale.text, 'No new packets for 14\u00a0s. The game can be paused or in a menu.');
  const fresh = observe([[idleBefore, packetAt - 500]]);
  assert.equal(byId(receiverChecks(fresh, 'f1', packetAt)).packets.text, 'No packets yet. Check the game\'s UDP output and port.');
  const single = observe([[idleAfterReplay, packetAt + 500]]);
  assert.equal(byId(receiverChecks(single, 'f1', packetAt + 600)).packets.text, 'Measuring rate...');
});

test('native capture with 11 received, 103 rows and 0 rejected uses native counters only', () => {
  const packetAt = at(nativeAfter.lastPacketAt);
  const snapshot = observe([[idleAfterReplay, packetAt - 4000], [nativeBefore, packetAt - 2000], [nativeAfter, packetAt + 400]],
    {previewRows: 103, previewReady: true});
  const now = packetAt + 1000;
  const checks = receiverChecks(snapshot, 'f1', now);
  const check = byId(checks);
  assert.equal(check.packets.state, 'ok');
  assert.match(check.packets.text, /^Arriving - \d+\.\d\/s - last 1\.0\u00a0s ago$/);
  assert.ok(check.packets.proof.some(line => line === 'counters.received: 11'));
  assert.ok(check.packets.proof.every(line => !line.startsWith('receivers.')));
  assert.equal(check.valid.state, 'ok');
  assert.equal(check.valid.text, 'Decoding - 103 rows decoded - 0 rejected');
  assert.equal(check.recording.state, 'rec');
  assert.equal(check.recording.text, 'Recording - Native Parquet - source rate');
  assert.deepEqual(receiverHeadline(checks, true), {state: 'ok', text: 'All checks pass'});
  assert.equal(captureLoss(snapshot), undefined);
  const later = byId(receiverChecks(snapshot, 'f1', packetAt + 12_400)).valid;
  assert.equal(later.state, 'neutral');
  assert.equal(later.text, '103 rows decoded. None new for 12\u00a0s.');
});

test('the headline passes only when checks 1, 1a, 2, 3 and 4 are ok and 5 is Recording', () => {
  const packetAt = at(nativeAfter.lastPacketAt);
  const steps = [[nativeBefore, packetAt - 2000], [nativeAfter, packetAt + 400]];
  const now = packetAt + 1000;
  const passing = observe(steps, {previewRows: 103, previewReady: true});
  assert.equal(receiverHeadline(receiverChecks(passing, 'f1', now), true).text, 'All checks pass');
  const noStream = receiverHeadline(receiverChecks({...passing, streamOpen: false}, 'f1', now), true);
  assert.deepEqual(noStream, {state: 'warn', text: 'Recording. Live updates not connected. Status refreshes every 5\u00a0s.'});
  const metadata = receiverHeadline(receiverChecks({...passing, previewReady: false}, 'f1', now), true);
  assert.equal(metadata.state, 'warn');
  assert.equal(metadata.text, `Recording. ${checkCopy.metadataOnly}`);
  const saving = receiverChecks({...passing, pending: 'stop'}, 'f1', now);
  assert.notEqual(receiverHeadline(saving, true).text, 'All checks pass');
  const quiet = receiverHeadline(receiverChecks(passing, 'f1', packetAt + 12_000), true);
  assert.notEqual(quiet.text, 'All checks pass');
  const idlePacketAt = at(idleAfterReplay.receivers.f1.lastPacketAt);
  const idle = observe([[idleBefore, idlePacketAt - 2000], [idleAfterReplay, idlePacketAt + 500]]);
  const idleChecks = receiverChecks(idle, 'f1', idlePacketAt + 1000);
  assert.ok(byId(idleChecks).packets.state === 'ok');
  assert.notEqual(receiverHeadline(idleChecks, false).text, 'All checks pass');
  assert.notEqual(receiverHeadline(idleChecks, true).text, 'All checks pass');
});

test('idle, a failed port or stream check gives a short headline above the full check text', () => {
  const held = {...idleBefore, receivers: {...idleBefore.receivers, f1: {...idleBefore.receivers.f1, listening: false}}};
  const checks = receiverChecks(observe([[held, 0]]), 'f1', 1000);
  assert.match(byId(checks).port.text, /^Port 21790 is not bound\. Another program can hold it\./);
  assert.deepEqual(receiverHeadline(checks, false), {state: 'fail', text: 'Port 21790 is not bound.'});
  const noStream = receiverChecks({...observe([[idleBefore, 0]]), streamOpen: false}, 'f1', 1000);
  assert.deepEqual(receiverHeadline(noStream, false), {state: 'warn', text: 'Live updates not connected.'});
});

test('native F1 2025: 13 of 13 rejected and 0 rows is a failure with the recorder message', () => {
  const now = at('2026-10-17T16:18:00.000Z');
  const snapshot = observe([[native2025, now - 1500], [native2025, now]]);
  const checks = receiverChecks(snapshot, 'f1', now);
  const valid = byId(checks).valid;
  assert.equal(valid.state, 'fail');
  assert.equal(valid.text, 'All packets rejected - 13 of 13. Recorder message: Native F1 capture supports F1 2024 only. Received format 2025.');
  assert.equal(valid.nextAction, 'Native capture accepts F1 24 packets only. Sampled JSON reads other F1 years. Only F1 24 and F1 25 have replay checks.');
  assert.deepEqual(receiverHeadline(checks, true), {state: 'fail', text: 'Recording. All packets rejected.'});
});

test('Sampled JSON 2025 with all drivers does not wait for your car', () => {
  const now = at(json2025.lastPacketAt) + 1000;
  const snapshot = observe([[native2025AfterStop, now - 9000], [json2025Waiting, now - 4000], [json2025, now - 600]], {previewRows: 7, previewReady: true});
  const check = byId(receiverChecks(snapshot, 'f1', now));
  assert.equal(check.valid.state, 'ok');
  assert.equal(check.valid.text, 'Decoding - 7 rows decoded - 0 rejected');
  assert.equal(check.recording.text, 'Recording - Sampled JSON - 10 per second per driver');
  const player = byId(receiverChecks({...snapshot, status: {...json2025, scope: 'player'}}, 'f1', now));
  assert.equal(player.valid.state, 'warn');
  assert.equal(player.valid.text, 'Waiting for your car. \'Your car only\' drops rows until the game names your car.');
});

test('an unreachable recorder fails check 1 and leaves the others unknown', () => {
  const start = initialSnapshot('local');
  const checking = receiverChecks(start, 'f1', 0);
  assert.equal(checking[0].text, 'Checking...');
  assert.deepEqual(receiverHeadline(checking, false), {state: 'unknown', text: 'Checking...'});
  const down = receiverChecks({...start, checkedAt: 10}, 'f1', 20);
  assert.equal(down[0].state, 'fail');
  assert.equal(down[0].text, 'Recorder not reachable. Start it with npm start in the racehub-web folder.');
  assert.equal(down[0].nextAction, 'Retry now');
  assert.ok(down.slice(1).every(check => check.state === 'unknown'));
  assert.equal(byId(down).port.text, 'Port state not reported');
  assert.deepEqual(receiverHeadline(down, false), {state: 'fail', text: 'Recorder not reachable'});
  const stale = receiverChecks({...observe([[nativeAfter, 0]]), reachable: false, httpStatus: 503, checkedAt: 6000}, 'f1', 6000);
  assert.equal(stale[0].text, 'The recorder is shutting down.');
  assert.ok(stale.slice(1).every(check => check.state === 'unknown'));
  const pages = receiverChecks({...start, mode: 'pages'}, 'f1', 0);
  assert.ok(pages.every(check => check.state === 'not-checked'));
});

test('after stop the last recording and the receiver now stay apart', () => {
  const packetAt = at(afterStop.receivers.f1.lastPacketAt);
  const snapshot = observe([[afterStop, packetAt + 20_000]], {lastCapture: nativeAfter, result: {kind: 'saved', id: nativeAfter.recordingId, name: nativeAfter.name, rows: 103, engine: 'native', storage: 'recorder-reference'}});
  assert.equal(lastRecordingText(snapshot), 'Last recording: 11 packets received, 103 rows decoded, 0 rejected, 0 dropped');
  assert.equal(receiverNowText(snapshot, 'f1', packetAt + 21_000), 'Receiver now: 11 packets counted outside native capture, last 21.0\u00a0s ago');
  const check = byId(receiverChecks(snapshot, 'f1', packetAt + 21_000));
  assert.equal(check.recording.state, 'ok');
  assert.equal(check.recording.text, 'Saved');
  assert.equal(check.valid.state, 'not-checked');
  assert.equal(captureLoss(snapshot), undefined);
  const stopped = byId(receiverChecks({...snapshot, result: {kind: 'stopped-by-recorder', error: null}}, 'f1', packetAt + 21_000));
  assert.equal(stopped.recording.state, 'warn');
  assert.equal(stopped.recording.text, 'Stopped by the recorder: no reason reported');
});

test('Sampled JSON counts rejections per recording, not since the recorder started', () => {
  const now = at(wrongRejected.lastPacketAt) + 500;
  const first = observe([[wrongIdle, now - 3000], [wrongStart, now - 2000], [wrongRejected, now]]);
  const failed = byId(receiverChecks(first, 'iracing', now)).valid;
  assert.equal(failed.state, 'fail');
  assert.equal(failed.text, 'All packets rejected - 28 of 28. Recorder message: An invalid iRacing packet was rejected. Listening continues.');
  assert.equal(failed.nextAction, 'Packets reach port 55644, but none is a RaceHub bridge packet. Check that only the racehub-iracing-udp bridge sends to this port.');
  const second = observe([[wrongIdle, now - 3000], [wrongStart, now - 2000], [wrongRejected, now], [wrongIdleAfter, now + 1000], [wrongSecond, now + 2000]]);
  const fresh = byId(receiverChecks(second, 'iracing', now + 2100)).valid;
  assert.equal(fresh.state, 'neutral');
  assert.equal(fresh.text, 'No rows decoded yet.');
  assert.ok(fresh.proof.includes('receivers.iracing.rejected at the start: 28'));
  const unobserved = byId(receiverChecks(observe([[wrongSecond, now + 2000]]), 'iracing', now + 2100)).valid;
  assert.equal(unobserved.state, 'neutral');
  assert.equal(unobserved.text, 'No rows decoded yet.');
  assert.ok(unobserved.proof.includes('receivers.iracing at the start of this recording: not observed in this tab'));
});

test('each receiver check has one visible name', () => {
  const packetAt = at(idleAfterReplay.receivers.f1.lastPacketAt);
  const checks = receiverChecks(observe([[idleBefore, packetAt - 2000], [idleAfterReplay, packetAt + 500]]), 'f1', packetAt + 1000);
  assert.deepEqual(checks.map(check => checkName(check.id)), ['Recorder', 'Live updates', 'Port', 'Packets', 'Valid telemetry', 'Recording']);
  const valid = checks.find(check => check.id === 'valid');
  assert.equal(`${checkName(valid.id)} - ${valid.text}`, 'Valid telemetry - Checked only while recording. Idle packets are counted, not decoded.');
});
