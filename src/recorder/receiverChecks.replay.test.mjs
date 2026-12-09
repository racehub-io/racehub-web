import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import {configuration, startCollector} from '../../server/index.mjs';
import {hasDrivingData, validMonitorRow} from '../components/Canvas/Recorder/monitor.ts';
import {parseStatus} from './recorderApi.ts';
import {receiverChecks, receiverHeadline} from './receiverChecks.ts';
import {initialSnapshot, reduceStatus} from './recorderState.ts';

async function sessionPackets(year) {
  const records = (await readFile(new URL(`../../tests/recordings/${year}.json`, import.meta.url), 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  const uid = records.find(record => record.parsed.m_header.m_packetId === 6).parsed.m_header.m_sessionUID;
  return records.filter(record => record.parsed.m_header.m_sessionUID === uid)
    .sort((a, b) => a.parsed.m_header.m_sessionTime - b.parsed.m_header.m_sessionTime)
    .map(record => Buffer.from(record.message.data));
}

async function eventually(check, attempts = 400) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const result = await check(); if (result) return result;
    await delay(50);
  }
  assert.fail('The local collector did not reach the expected state.');
}

async function withCollector(env, run) {
  const directory = await mkdtemp(join(tmpdir(), 'racehub-receiver-checks-'));
  const collector = await startCollector(configuration([], {RACEHUB_PORT: '0', RACEHUB_F1_PORT: '0', RACEHUB_IRACING_PORT: '0', RACEHUB_RFACTOR2_PORT: '0', RACEHUB_DATA_DIR: directory, ...env}));
  const url = `http://127.0.0.1:${collector.port}`;
  const socket = dgram.createSocket('udp4');
  const stream = new AbortController();
  const samples = [];
  let streamStatuses = 0;
  const reader = (await fetch(`${url}/api/events`, {signal: stream.signal})).body.getReader();
  const reading = (async () => {
    const decoder = new TextDecoder();
    let pending = '';
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      pending += decoder.decode(value, {stream: true});
      let boundary;
      while ((boundary = pending.indexOf('\n\n')) !== -1) {
        const message = pending.slice(0, boundary); pending = pending.slice(boundary + 2);
        const event = message.match(/^event: (.+)$/m)?.[1];
        const data = message.match(/^data: (.+)$/m)?.[1];
        if (event === 'status') { parseStatus(JSON.parse(data)); streamStatuses++; }
        if (event === 'sample') samples.push(...JSON.parse(data).filter(validMonitorRow));
      }
    }
  })().catch(error => { if (error.name !== 'AbortError') throw error; });
  let snapshot = initialSnapshot('local');
  const observe = async () => {
    const response = await fetch(`${url}/api/status`);
    const status = parseStatus(await response.json());
    const at = Date.now();
    snapshot = {...snapshot, ...reduceStatus(snapshot, status, at, () => false).patch, reachable: response.status === 200, httpStatus: response.status,
      checkedAt: at, streamOpen: streamStatuses > 0, previewRows: samples.length, previewReady: hasDrivingData(samples)};
    return {snapshot, at};
  };
  const send = async (packets, simulator = 'f1') => {
    for (const packet of packets) {
      await new Promise((resolve, reject) => socket.send(packet, collector.status().ports[simulator], '127.0.0.1', error => error ? reject(error) : resolve()));
      await delay(20);
    }
  };
  const api = async (path, body) => {
    const response = await fetch(`${url}${path}`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
    const value = await response.json();
    assert.equal(response.status, 200, value.error);
    return value;
  };
  try {
    await eventually(() => streamStatuses > 0);
    await run({collector, observe, send, api, samples, clearSamples: () => { samples.length = 0; }});
  } finally {
    stream.abort();
    await reading;
    socket.close();
    await collector.close();
    await rm(directory, {recursive: true, force: true});
  }
}

const byId = checks => Object.fromEntries(checks.map(check => [check.id, check]));

test('idle replay of 2024.json, then a Sampled JSON recording turns check 4 ok', async () => {
  const packets = await sessionPackets(2024);
  await withCollector({}, async ({collector, observe, send, api}) => {
    let {snapshot, at} = await observe();
    let check = byId(receiverChecks(snapshot, 'f1', at));
    assert.equal(check.reachable.state, 'ok');
    assert.equal(check.stream.state, 'ok');
    assert.equal(check.port.text, `Port ${collector.status().ports.f1} listening`);
    assert.equal(check.packets.text, 'No packets yet. Check the game\'s UDP output and port.');
    assert.equal(check.valid.state, 'not-checked');

    await delay(1100);
    await send(packets);
    await eventually(() => collector.status().receivers.f1.packets === packets.length);
    ({snapshot, at} = await observe());
    let checks = receiverChecks(snapshot, 'f1', at);
    check = byId(checks);
    assert.equal(check.packets.state, 'ok');
    assert.match(check.packets.text, /^Arriving - \d+\.\d\/s - last \d+\.\d\u00a0s ago$/);
    assert.equal(check.valid.state, 'not-checked');
    assert.equal(check.valid.text, 'Checked only while recording. Idle packets are counted, not decoded.');
    assert.equal(check.recording.text, 'Not recording');
    assert.match(receiverHeadline(checks, false).text, /^Ready to record\. Arriving - /);
    assert.notEqual(receiverHeadline(checks, false).text, 'All checks pass');

    const started = parseStatus(await api('/api/recording/start', {simulator: 'f1', name: 'Receiver check replay - Sampled JSON', scope: 'all', sampleHz: 10, engine: 'javascript'}));
    assert.equal(started.recording, true);
    ({snapshot, at} = await observe());
    check = byId(receiverChecks(snapshot, 'f1', at));
    assert.equal(check.valid.text, 'No rows decoded yet.');
    assert.equal(check.recording.state, 'rec');
    assert.equal(check.recording.text, 'Recording - Sampled JSON - 10 per second per driver');

    await delay(1100);
    await send(packets);
    await eventually(() => collector.status().sampleCount > 0);
    await delay(400);
    ({snapshot, at} = await observe());
    checks = receiverChecks(snapshot, 'f1', at);
    check = byId(checks);
    assert.equal(check.valid.state, 'ok');
    assert.equal(check.valid.text, `Decoding - ${snapshot.status.sampleCount} ${snapshot.status.sampleCount === 1 ? 'row' : 'rows'} decoded - 0 rejected`);
    assert.ok(check.valid.proof.includes(`sampleCount: ${snapshot.status.sampleCount}`));
    assert.equal(snapshot.previewReady, true);
    assert.equal(check.packets.state, 'ok');
    assert.deepEqual(receiverHeadline(checks, true), {state: 'ok', text: 'All checks pass'});

    const stopped = await api('/api/recording/stop', {});
    assert.equal(parseStatus(stopped.status).recording, false);
    assert.ok(stopped.session.rowCount > 0);
  });
});

test('F1 packets on the iRacing port are rejected, and the next recording does not inherit the count', async () => {
  const packets = await sessionPackets(2024);
  await withCollector({}, async ({collector, observe, send, api}) => {
    await observe();
    await api('/api/recording/start', {simulator: 'iracing', name: 'Receiver check replay - wrong game', scope: 'all', sampleHz: 10, engine: 'javascript'});
    await observe();
    await send(packets, 'iracing');
    await eventually(() => collector.status().receivers.iracing.rejected === packets.length);
    let {snapshot, at} = await observe();
    let valid = byId(receiverChecks(snapshot, 'iracing', at)).valid;
    assert.equal(snapshot.status.sampleCount, 0);
    assert.equal(valid.state, 'fail');
    assert.ok(valid.text.startsWith(`All packets rejected - ${packets.length} of ${packets.length}.`));
    assert.equal(receiverHeadline(receiverChecks(snapshot, 'iracing', at), true).text, 'Recording. All packets rejected.');
    assert.equal((await api('/api/recording/stop', {})).session, null);
    await observe();

    await api('/api/recording/start', {simulator: 'iracing', name: 'Receiver check replay - next recording', scope: 'all', sampleHz: 10, engine: 'javascript'});
    ({snapshot, at} = await observe());
    valid = byId(receiverChecks(snapshot, 'iracing', at)).valid;
    assert.equal(snapshot.status.receivers.iracing.rejected, packets.length);
    assert.equal(valid.state, 'neutral');
    assert.equal(valid.text, 'No rows decoded yet.');
    await api('/api/recording/stop', {});
  });
});

test('native capture uses native counters; F1 25 packets are all rejected', {skip: process.env.RACEHUB_NATIVE_BINARY ? false : 'Set RACEHUB_NATIVE_BINARY to run the native part.'}, async () => {
  const packets2024 = await sessionPackets(2024);
  const packets2025 = await sessionPackets(2025);
  await withCollector({RACEHUB_NATIVE_BINARY: process.env.RACEHUB_NATIVE_BINARY}, async ({collector, observe, send, api, clearSamples}) => {
    await send(packets2024);
    await eventually(() => collector.status().receivers.f1.packets === packets2024.length);
    await observe();
    const idlePackets = collector.status().receivers.f1.packets;

    await api('/api/recording/start', {simulator: 'f1', name: 'Receiver check replay - native', scope: 'all', engine: 'native'});
    clearSamples();
    let {snapshot, at} = await observe();
    let check = byId(receiverChecks(snapshot, 'f1', at));
    if (snapshot.status.counters?.received === undefined) assert.equal(check.packets.text, 'Packet count not reported');
    await eventually(() => collector.status().counters?.received === 0);
    ({snapshot, at} = await observe());
    check = byId(receiverChecks(snapshot, 'f1', at));
    assert.equal(check.port.state, 'ok');
    assert.equal(check.packets.text, 'No packets yet. Check the game\'s UDP output and port.');
    await delay(1100);
    await send(packets2024);
    await eventually(() => collector.status().counters?.received === packets2024.length && collector.status().sampleCount > 0);
    await delay(600);
    ({snapshot, at} = await observe());
    const checks = receiverChecks(snapshot, 'f1', at);
    check = byId(checks);
    assert.equal(snapshot.status.receivers.f1.packets, idlePackets);
    assert.ok(check.packets.proof.includes(`counters.received: ${packets2024.length}`));
    assert.ok(check.packets.proof.every(line => !line.startsWith('receivers.')));
    assert.equal(check.packets.state, 'ok');
    assert.equal(check.valid.state, 'ok');
    assert.equal(check.valid.text, `Decoding - ${snapshot.status.sampleCount} rows decoded - 0 rejected`);
    assert.equal(check.recording.text, 'Recording - Native Parquet - source rate');
    assert.deepEqual(receiverHeadline(checks, true), {state: 'ok', text: 'All checks pass'});
    const saved = await api('/api/recording/stop', {});
    assert.equal(saved.session.rowCount, snapshot.status.sampleCount);

    await api('/api/recording/start', {simulator: 'f1', name: 'Receiver check replay - native F1 25', scope: 'all', engine: 'native'});
    await send(packets2025);
    await eventually(() => collector.status().counters?.received === packets2025.length && collector.status().counters?.rejected === packets2025.length);
    ({snapshot, at} = await observe());
    const rejected = receiverChecks(snapshot, 'f1', at);
    const valid = byId(rejected).valid;
    assert.equal(valid.state, 'fail');
    assert.ok(valid.text.startsWith(`All packets rejected - ${packets2025.length} of ${packets2025.length}.`));
    assert.deepEqual(receiverHeadline(rejected, true), {state: 'fail', text: 'Recording. All packets rejected.'});
    const empty = await api('/api/recording/stop', {});
    assert.equal(empty.session, null);
  });
});
