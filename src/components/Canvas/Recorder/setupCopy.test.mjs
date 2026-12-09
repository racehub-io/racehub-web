import assert from 'node:assert/strict';
import test from 'node:test';
import {
  defaultEngine, engineCopy, engineOptions, gameOptions, nameProblem, nativeEngineNote, parseSampleHz, portNote, portText,
  sampleRateProblem, scopeOptions, sourceCopy, startConfig, startProblem,
} from './setupCopy.ts';

const limits = {maxRows: 500000, maxBytes: 134217728, minSampleHz: 1, maxSampleHz: 60, defaultSampleHz: 10, defaultScope: 'player'};
const texts = lines => lines.map(line => line.text);
const modules = lines => lines.map(line => line.module?.id);

test('F1 copy: the port line, then the engine-specific F1 line', () => {
  const native = sourceCopy('f1', 'native', 21790);
  assert.deepEqual(texts(native), [
    'In the game, send UDP telemetry to this computer, port 21790.',
    'Native capture accepts F1 24 packets only. Sampled JSON reads other F1 years. Only F1 24 and F1 25 have replay checks.',
  ]);
  assert.deepEqual(modules(native), [undefined, 'racehub-rust']);
  const sampled = sourceCopy('f1', 'javascript', 21790);
  assert.deepEqual(texts(sampled), [
    'In the game, send UDP telemetry to this computer, port 21790.',
    'Sampled JSON reads F1 2018 to F1 25 packets through the F1 parser. Only F1 24 and F1 25 have replay checks. The 2026 Season Pack layout is experimental.',
  ]);
  assert.deepEqual(modules(sampled), [undefined, 'f1-telemetry-client']);
  assert.ok(sampled.every(line => line.help === 'sources'));
  assert.equal(sourceCopy('f1', 'native', undefined)[0].text, 'In the game, send UDP telemetry to this computer. The port shows when the recorder is reachable.');
});

test('iRacing and rFactor 2 say live acceptance is open, for both engines', () => {
  for (const engine of ['native', 'javascript']) {
    const iracing = sourceCopy('iracing', engine, 21791);
    assert.deepEqual(texts(iracing), ['iRacing needs the RaceHub iRacing bridge on Windows. Live acceptance is open. The bridge sends speed and pedals for your car only. It sends no race position and no world coordinates.']);
    assert.deepEqual(modules(iracing), ['racehub-iracing-udp']);
    const rfactor = sourceCopy('rfactor2', engine, 21792);
    assert.deepEqual(texts(rfactor), ['rFactor 2 needs the RaceHub broadcaster plug-in on Windows, with telemetry and scoring on. Live acceptance is open.']);
    assert.deepEqual(modules(rfactor), ['rfactor2-udp-broadcaster']);
    for (const line of [...iracing, ...rfactor]) assert.match(line.text, /Live acceptance is open\./);
  }
  assert.ok([...sourceCopy('iracing', 'native', 21791), ...sourceCopy('rfactor2', 'native', 21792)].every(line => !line.text.includes('F1 24')));
  assert.ok(sourceCopy('f1', 'native', 21790).every(line => !line.text.includes('Live acceptance')));
});

test('engine copy uses the recorder limits and the chosen rate', () => {
  assert.equal(engineCopy('native', '10', limits).text, 'Native capture stores every decoded row at the source rate and keeps the original packets. The live preview shows about 2 updates per second per driver and packet family. The preview never changes the capture rate.');
  assert.equal(engineCopy('native', '10', limits).module.id, 'racehub-rust');
  assert.equal(engineCopy('javascript', '10', limits).text, 'Sampled JSON keeps 10 rows per second per driver. Lap changes can add rows. It stops at 500,000 rows or 128.0\u00a0MiB.');
  assert.equal(engineCopy('javascript', '1', limits).text, 'Sampled JSON keeps 1 row per second per driver. Lap changes can add rows. It stops at 500,000 rows or 128.0\u00a0MiB.');
  assert.equal(engineCopy('javascript', '', undefined).text, 'Sampled JSON keeps the chosen number of rows per second per driver. Lap changes can add rows. It stops at the recorder\'s row and size limits.');
});

test('options: games, engines with the native-not-found text, and driver scope', () => {
  assert.deepEqual(gameOptions(), [{value: 'f1', label: 'F1'}, {value: 'iracing', label: 'iRacing'}, {value: 'rfactor2', label: 'rFactor 2'}]);
  assert.deepEqual(engineOptions(true, '10'), [
    {value: 'native', label: 'Native Parquet - source rate'},
    {value: 'javascript', label: 'Sampled JSON - 10 per second per driver'},
  ]);
  const missing = engineOptions(false, '');
  assert.equal(missing[0].disabled, true);
  assert.equal(missing[0].reason, 'Native engine not found when the recorder started. Build the racehub-rust aggregator, then restart the recorder.');
  assert.equal(missing[1].label, 'Sampled JSON');
  assert.deepEqual(scopeOptions(), [{value: 'player', label: 'Your car only'}, {value: 'all', label: 'All drivers'}]);
  assert.equal(defaultEngine(true), 'native');
  assert.equal(defaultEngine(false), 'javascript');
  assert.equal(defaultEngine(undefined), 'javascript');
  assert.equal(nativeEngineNote(true), 'Native engine found at start-up. RaceHub cannot read its version yet.');
  assert.equal(nativeEngineNote(undefined), undefined);
});

test('port is read only and names its flag', () => {
  assert.equal(portText(20777), 'UDP 20777');
  assert.equal(portText(undefined), 'Port not reported');
  assert.equal(portNote('f1'), 'Set when the recorder starts. Change it with --f1-port.');
  assert.equal(portNote('iracing'), 'Set when the recorder starts. Change it with --iracing-port.');
  assert.equal(portNote('rfactor2'), 'Set when the recorder starts. Change it with --rfactor2-port.');
});

test('sample rate, name and start gate reasons', () => {
  assert.equal(parseSampleHz(' 12 '), 12);
  assert.equal(parseSampleHz('1.5'), undefined);
  assert.equal(sampleRateProblem('10', limits), undefined);
  for (const value of ['0', '61', '2.5', '', 'ten']) {
    assert.equal(sampleRateProblem(value, limits), 'Start is not available: choose a whole sample rate from 1 to 60.');
  }
  assert.equal(nameProblem('x'.repeat(120)), undefined);
  assert.equal(nameProblem('x'.repeat(121)), 'Use 120 characters or fewer.');
  const gate = {mode: 'local', checked: true, reachable: true, nativeAvailable: true, limits};
  const setup = {engine: 'javascript', sampleHz: '10', name: ''};
  assert.equal(startProblem(setup, gate), undefined);
  assert.equal(startProblem(setup, {...gate, reachable: false}), 'Start is not available: the recorder is not reachable.');
  assert.equal(startProblem(setup, {...gate, reachable: false, checked: false}), 'Start is not available: checking the recorder.');
  assert.equal(startProblem(setup, {...gate, listening: false, port: 22001}), 'Start is not available: port 22001 is not bound.');
  assert.equal(startProblem({...setup, engine: 'native'}, {...gate, nativeAvailable: false}), 'Start is not available: the native engine was not found. Choose Sampled JSON, or build the native engine.');
  assert.equal(startProblem({...setup, engine: 'native', sampleHz: '0'}, gate), undefined);
  assert.equal(startProblem({...setup, sampleHz: '0'}, gate), 'Start is not available: choose a whole sample rate from 1 to 60.');
  assert.equal(startProblem({...setup, name: 'x'.repeat(121)}, gate), 'Start is not available: use 120 characters or fewer.');
});

test('start config sends only what the server accepts', () => {
  assert.deepEqual(startConfig({simulator: 'f1', engine: 'native', scope: 'all', sampleHz: '10', name: '  '}), {simulator: 'f1', scope: 'all', engine: 'native'});
  assert.deepEqual(startConfig({simulator: 'iracing', engine: 'javascript', scope: 'player', sampleHz: '20', name: ' Audit replay - F1 24 fixture 2024.json '}),
    {simulator: 'iracing', scope: 'player', engine: 'javascript', name: 'Audit replay - F1 24 fixture 2024.json', sampleHz: 20});
});
