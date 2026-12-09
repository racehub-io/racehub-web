import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import {createF1Adapter} from '../../../../server/adapters.mjs';
import {configuration, startCollector} from '../../../../server/index.mjs';
import {emptyMonitor, mergeMonitor, validMonitorRow} from './monitor.ts';
import {
  channelNotSent, columnNotes, defaultSelection, defaultSort, driverRows, focusedDriver, focusedStateLine, labelledSpoken,
  packetFamilyName, playerDriverId, resolveSelection, rovingTarget, rowAge, sortDrivers, speedTrace,
  tableColumns, tableNotes, valueDetail, valueState, valueView, valueWithUnit,
} from './monitorView.ts';

const fixture = async year => (await readFile(new URL(`../../../../tests/recordings/${year}.json`, import.meta.url), 'utf8'))
  .trim().split('\n').map(line => JSON.parse(line));
const uid = record => Buffer.from(record.message.data).readBigUInt64LE(7).toString();

async function sessionRecords(year, order) {
  const records = await fixture(year);
  const id = uid(records.find(record => record.parsed.m_header.m_packetId === 6));
  const session = records.filter(record => uid(record) === id);
  return order === 'file' ? session : session.sort((a, b) => a.parsed.m_header.m_sessionTime - b.parsed.m_header.m_sessionTime);
}

function sampledRows(records) {
  const adapter = createF1Adapter();
  return records.flatMap(record => adapter(Buffer.from(record.message.data)).rows);
}

function nativeDecoderRows(records) {
  let participants = [];
  let visible = [];
  let laps = [];
  const rows = [];
  for (const record of records) {
    const data = record.parsed;
    const header = data.m_header;
    const family = header.m_packetId;
    const time = header.m_sessionTime;
    const player = header.m_playerCarIndex;
    const indexes = participants.length ? participants.map((_, index) => index) : player < 22 ? [player] : [];
    let channels = [];
    if (family === 4) {
      const active = data.m_participants.slice(0, Math.min(data.m_numActiveCars, 22));
      participants = active.map(item => ({participant_name: item.m_name}));
      visible = active.map(item => item.m_yourTelemetry !== 0);
    } else if (family === 2) {
      laps = data.m_lapData.map(lap => ({car_position: lap.m_carPosition, lap_number: lap.m_currentLapNum, lap_distance: lap.m_lapDistance, lap_source_time: time}));
      channels = indexes.map(index => [index, laps[index]]);
    } else if (family === 6) {
      channels = indexes.map(index => {
        const car = data.m_carTelemetryData[index];
        return [index, {speed: car.m_speed, throttle: car.m_throttle, brake: car.m_brake, gear: car.m_gear, engine_rpm: car.m_engineRPM}];
      });
    } else if ([0, 1, 5, 7, 10].includes(family)) {
      channels = indexes.map(index => [index, {}]);
    } else if (family === 13 && player < 22) {
      channels = [[player, {}]];
    }
    for (const [index, values] of channels) {
      if ([5, 6, 7, 10].includes(family) && index !== player && !visible[index]) continue;
      const lap = laps[index];
      const carried = lap && lap.lap_source_time <= time
        ? {lap_number: lap.lap_number, lap_distance: lap.lap_distance, lap_source_time: lap.lap_source_time} : {};
      rows.push({...participants[index], ...carried, ...values, participantId: `f1:${uid(record)}:${index}`, sessionId: uid(record),
        simulator: 'f1', carIndex: index, playerCarIndex: player, packetId: family, frameId: header.m_frameIdentifier, sessionTime: time});
    }
  }
  return rows;
}

const records2024 = await sessionRecords(2024);
const native2024 = nativeDecoderRows(records2024);
const seenAt = Date.parse(records2024.at(-1).time);
const nativeMonitor = mergeMonitor(emptyMonitor(), native2024, seenAt, 'f1', true);
const view = (monitor, now, sort = defaultSort(monitor.drivers.values(), 'f1'), simulator = 'f1') => driverRows(monitor, {simulator, now, sort});

test('native-shaped 2024 rows sort by race position with COPPENS first and YOU from the player index', () => {
  assert.equal(native2024.length, 103);
  assert.equal(defaultSort(nativeMonitor.drivers.values(), 'f1'), 'position');
  const rows = view(nativeMonitor, seenAt + 1000);
  assert.equal(rows.length, 20);
  assert.deepEqual(rows.slice(0, 5).map(row => [row.position, row.label]), [[1, 'COPPENS'], [2, 'GILES'], [3, 'MURRAY'], [4, 'ROTH'], [5, 'LEVASSEUR']]);
  assert.deepEqual(rows.filter(row => row.you).map(row => row.label), ['COPPENS']);
  assert.equal(rows[0].slot, 19);
  assert.ok(rows.every(row => row.labelKind === 'name'));
  assert.notEqual(rows.findIndex(row => row.slot === 19), rows.findIndex(row => row.slot === 0));
  assert.equal(playerDriverId(nativeMonitor.drivers.values(), 'f1'), rows[0].id);
  assert.equal(defaultSelection(rows), rows[0].id);
  assert.equal(resolveSelection('missing', rows), rows[0].id);
  assert.equal(resolveSelection(rows[1].id, rows), rows[1].id);
});

test('COPPENS keeps zero as current values; other drivers say Not received for driving values', () => {
  const rows = view(nativeMonitor, seenAt + 1000);
  const coppens = rows[0].values;
  assert.deepEqual(['speed', 'throttle', 'brake', 'gear', 'engine_rpm', 'lap_distance'].map(channel => [coppens[channel].state, coppens[channel].text]),
    [['current', '0.0'], ['current', '0.0'], ['current', '0.0'], ['current', 'N'], ['current', '3429'], ['current', '-1505.9']]);
  assert.equal(coppens.speed.value, 0);
  assert.equal(coppens.speed.cardText, '0.0\u00a0km/h');
  assert.equal(coppens.speed.spoken, '0.0\u00a0km/h, current');
  assert.equal(coppens.throttle.cardText, '0.0\u00a0%');
  assert.equal(coppens.lap_distance.note, 'before the line');
  assert.equal(rows[0].drivingNote, undefined);
  const giles = rows[1];
  assert.equal(giles.values.lap_distance.text, '1076.8');
  assert.equal(giles.values.lap_distance.note, undefined);
  for (const channel of ['speed', 'throttle', 'brake', 'gear', 'engine_rpm']) {
    assert.equal(giles.values[channel].state, 'not-received');
    assert.equal(giles.values[channel].text, 'Not received');
  }
  assert.equal(giles.values.speed.cardText, 'Speed not received');
  assert.equal(giles.drivingNote, 'Driving values not received.');
  assert.equal(giles.age.text, 'Metadata only');
});

test('values older than 3 s are old: the age is in the tag and the spoken text, not in the card text, and 0 stays a value', () => {
  const driver = nativeMonitor.drivers.get(view(nativeMonitor, seenAt)[0].id);
  assert.equal(valueState(driver.values.speed, seenAt + 3000), 'current');
  assert.equal(valueState(driver.values.speed, seenAt + 3001), 'retained');
  assert.equal(valueState(undefined, seenAt), 'not-received');
  const old = valueView(driver, 'speed', {simulator: 'f1', now: seenAt + 4200, you: true, playerKnown: true});
  assert.equal(old.state, 'retained');
  assert.equal(old.text, '0.0');
  assert.equal(old.tag, 'old 4.2\u00a0s');
  assert.equal(old.cardText, '0.0\u00a0km/h');
  assert.equal(old.spoken, '0.0\u00a0km/h, old, last new value 4.2\u00a0s ago');
  assert.equal(labelledSpoken(old), 'Speed 0.0\u00a0km/h, old, last new value 4.2\u00a0s ago');
  const position = valueView(driver, 'car_position', {simulator: 'f1', now: seenAt, you: true, playerKnown: true});
  assert.equal(position.text, '1');
  const zero = {...driver, values: {...driver.values, car_position: {...driver.values.car_position, value: 0}}};
  const invalid = valueView(zero, 'car_position', {simulator: 'f1', now: seenAt, you: true, playerKnown: true});
  assert.equal(invalid.text, 'No position');
  assert.equal(invalid.spoken, 'No position');
});

test('newest driving age ignores metadata-only rows', () => {
  const telemetry = native2024.filter(row => row.packetId === 6);
  const later = native2024.filter(row => row.packetId !== 6);
  assert.equal(telemetry.length, 1);
  const first = mergeMonitor(emptyMonitor(), telemetry, seenAt, 'f1', true);
  const after = mergeMonitor(first, later, seenAt + 5000, 'f1', true);
  const coppens = after.drivers.get(telemetry[0].participantId);
  assert.equal(coppens.receivedAt, seenAt + 5000);
  assert.deepEqual(rowAge(coppens, seenAt + 5000), {kind: 'driving', ageMs: 5000, clock: 'source', state: 'retained', text: '5.0\u00a0s ago'});
  const giles = [...after.drivers.values()].find(driver => driver.name === 'GILES');
  assert.equal(rowAge(giles, seenAt + 5000).text, 'Metadata only');
});

test('packet families have names and numbers', () => {
  const coppens = view(nativeMonitor, seenAt)[0].values;
  assert.equal(coppens.speed.family, 'Car telemetry (6)');
  assert.equal(coppens.lap_distance.family, 'Lap data (2)');
  assert.equal(coppens.lap_distance.clock, 'source');
  assert.equal(packetFamilyName('f1', 2), 'Lap data (2)');
  assert.equal(packetFamilyName('f1', 0), 'Motion (0)');
  assert.equal(packetFamilyName('f1', undefined), 'Not reported');
  assert.equal(packetFamilyName('f1', 15), 'Not reported');
  assert.equal(packetFamilyName('iracing', undefined), 'Bridge row');
  assert.equal(packetFamilyName('rfactor2', 0), 'Telemetry (0)');
  assert.equal(packetFamilyName('rfactor2', 1), 'Scoring (1)');
});

test('Sampled JSON 2024 rows show arrival ages and a sampled family', () => {
  const rows = sampledRows(records2024);
  assert.equal(rows.length, 1);
  const monitor = mergeMonitor(emptyMonitor(), rows, seenAt, 'f1', false);
  const [row] = view(monitor, seenAt + 1500);
  assert.equal(row.label, 'Car slot 19');
  assert.equal(row.labelKind, 'slot');
  assert.equal(row.you, true);
  assert.equal(row.values.speed.text, '0.0');
  assert.equal(row.values.speed.state, 'current');
  assert.equal(row.values.speed.ageText, 'arrived 1.5\u00a0s ago');
  assert.equal(row.values.speed.family, 'Sampled row');
  assert.equal(row.values.lap_distance.state, 'not-received');
  assert.equal(row.age.text, 'arrived 1.5\u00a0s ago');
  assert.equal(defaultSort(monitor.drivers.values(), 'f1'), 'slot');
});

test('Sampled JSON 2025 in file order: six "Player" names, no YOU badge for player index 255', async () => {
  const records = await sessionRecords(2025, 'file');
  const rows = sampledRows(records);
  assert.equal(rows.length, 7);
  assert.ok(rows.every(row => row.playerCarIndex === 255));
  const monitor = mergeMonitor(emptyMonitor(), rows, Date.parse(records.at(-1).time), 'f1', false);
  const now = Date.parse(records.at(-1).time) + 500;
  const view2025 = view(monitor, now);
  assert.deepEqual(view2025.map(row => row.slot), [2, 0, 1, 3, 4, 6, 5]);
  assert.deepEqual(view2025.map(row => row.position), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(view2025.some(row => row.you), false);
  assert.equal(playerDriverId(monitor.drivers.values(), 'f1'), undefined);
  const players = view2025.filter(row => row.label === `Player (Car slot ${row.slot})`);
  assert.equal(players.length, 6);
  assert.ok(players.every(row => row.drivingNote === 'Driving values not received.'));
  const named = view2025.find(row => !row.label.startsWith('Player'));
  assert.equal(named.slot, 6);
  assert.equal(named.values.speed.state, 'current');
  assert.equal(named.values.speed.text, String(rows.find(row => row.carIndex === 6).speed.toFixed(1)));
  assert.equal(defaultSelection(view2025), view2025[0].id);
});

test('sort by car slot and by name', () => {
  const bySlot = sortDrivers(nativeMonitor.drivers.values(), 'slot').map(driver => driver.carIndex);
  assert.deepEqual(bySlot, Array.from({length: 20}, (_, index) => index));
  const byName = view(nativeMonitor, seenAt, 'name').map(row => row.label);
  assert.deepEqual(byName, [...byName].sort((a, b) => a.localeCompare(b)));
  assert.equal(byName[0], 'ATIYEH');
});

test('focused driver lists all eight retained channels with state words', () => {
  const focused = focusedDriver(view(nativeMonitor, seenAt + 1000)[0]);
  assert.equal(focused.label, 'COPPENS');
  assert.equal(focused.you, true);
  assert.deepEqual(focused.headerParts, ['Car slot 19', 'Pos 1', 'Lap 1']);
  assert.deepEqual(focusedDriver(view(nativeMonitor, seenAt + 4200)[0]).headerParts, ['Car slot 19', 'Pos 1 old 4.2\u00a0s', 'Lap 1 old 4.2\u00a0s']);
  assert.deepEqual(focused.lines.map(line => line.label), ['Position', 'Lap', 'Lap distance', 'Speed', 'Throttle', 'Brake', 'Gear', 'Engine']);
  assert.ok(focused.lines.every(line => line.stateText === 'current'));
  const giles = focusedDriver(view(nativeMonitor, seenAt + 1000)[1]);
  assert.equal(giles.lines.find(line => line.channel === 'speed').stateText, 'Not received');
});

test('speed trace keeps gaps over 3 s as gaps and never extrapolates', () => {
  const coppens = nativeMonitor.drivers.get(view(nativeMonitor, seenAt)[0].id);
  const single = speedTrace(coppens, seenAt + 1000);
  assert.equal(single.points, 1);
  assert.deepEqual(single.segments, [[{at: seenAt, value: 0}]]);
  assert.equal(single.summary, '1 point in the last 60\u00a0s. Latest 0.0\u00a0km/h.');
  assert.equal(single.caption, 'Browser receive time. Values are not extrapolated.');
  assert.equal(speedTrace(coppens, seenAt + 61_000).points, 0);
  assert.equal(speedTrace(undefined, seenAt).summary, 'No speed values in the last 60\u00a0s.');
  const value = coppens.speed[0].value;
  const points = [0, 500, 4000].map(offset => ({at: seenAt + offset, value, time: coppens.speed[0].time}));
  const gapped = speedTrace({...coppens, speed: points}, seenAt + 5000);
  assert.deepEqual(gapped.segments.map(segment => segment.length), [2, 1]);
});

test('view text: units, spoken labels, focused state lines and value details come from the real 2024 rows', () => {
  const rows = view(nativeMonitor, seenAt + 1000);
  const coppens = rows[0].values;
  assert.equal(valueWithUnit(coppens.speed), '0.0\u00a0km/h');
  assert.equal(valueWithUnit(coppens.gear), 'N');
  assert.equal(valueWithUnit(rows[1].values.speed), 'Not received');
  assert.equal(labelledSpoken(coppens.throttle), 'Throttle 0.0\u00a0%, current');
  assert.equal(labelledSpoken(coppens.lap_distance), 'Lap distance -1505.9\u00a0m, current, before the line');
  assert.equal(labelledSpoken(rows[1].values.speed), 'Speed not received');
  const lines = focusedDriver(rows[0]).lines;
  assert.equal(focusedStateLine(lines.find(line => line.channel === 'speed')), 'current, 1.0\u00a0s ago');
  const old = focusedDriver(view(nativeMonitor, seenAt + 4200)[0]).lines.find(line => line.channel === 'speed');
  assert.equal(focusedStateLine(old), 'old 4.2\u00a0s');
  assert.equal(focusedStateLine(focusedDriver(rows[1]).lines.find(line => line.channel === 'speed')), undefined);
  const driver = nativeMonitor.drivers.get(rows[0].id);
  assert.equal(valueDetail(coppens.speed), `source time ${driver.values.speed.time.toFixed(3)}\u00a0s - clock source - Car telemetry (6)`);
  assert.equal(valueDetail(coppens.lap_distance), `source time ${driver.values.lap_distance.time.toFixed(3)}\u00a0s - clock source - Lap data (2)`);
  assert.equal(valueDetail(rows[1].values.speed), undefined);
});

test('column notes are listed once and roving keys stop at the ends', () => {
  assert.deepEqual(columnNotes(tableColumns('iracing'), tableNotes('iracing', 1, 'javascript')),
    ['iRacing does not send race position.', 'iRacing sends this for your car only.']);
  assert.deepEqual(columnNotes(tableColumns('f1'), []), []);
  assert.equal(rovingTarget('ArrowDown', 0, 20, 10), 1);
  assert.equal(rovingTarget('ArrowDown', 19, 20, 10), 19);
  assert.equal(rovingTarget('ArrowUp', 0, 20, 10), 0);
  assert.equal(rovingTarget('Home', 7, 20, 10), 0);
  assert.equal(rovingTarget('End', 7, 20, 10), 19);
  assert.equal(rovingTarget('PageDown', 15, 20, 10), 19);
  assert.equal(rovingTarget('PageUp', 15, 20, 10), 5);
  assert.equal(rovingTarget('Enter', 3, 20, 10), undefined);
  assert.equal(rovingTarget('ArrowDown', 0, 0, 10), undefined);
});

test('iRacing columns and not-sent rules follow the bridge contract', () => {
  assert.equal(tableColumns('iracing').some(column => column.id === 'position'), false);
  assert.equal(tableColumns('f1')[0].id, 'position');
  assert.equal(tableColumns('iracing').find(column => column.id === 'speed').note, 'iRacing sends this for your car only.');
  assert.deepEqual(tableNotes('iracing', 1, 'javascript'), ['iRacing does not send race position.']);
  assert.deepEqual(tableNotes('f1', 256, 'native'), ['Showing the first 256 drivers. The recording keeps all of them.']);
  assert.deepEqual(tableNotes('f1', 20, 'native'), []);
  assert.equal(channelNotSent('iracing', 'speed', false, true), true);
  assert.equal(channelNotSent('iracing', 'speed', false, false), false);
  assert.equal(channelNotSent('iracing', 'speed', true, true), false);
  assert.equal(channelNotSent('iracing', 'lap_distance', false, true), false);
  assert.equal(channelNotSent('iracing', 'car_position', true, true), true);
  assert.equal(channelNotSent('f1', 'speed', false, true), false);
  assert.equal(defaultSort(nativeMonitor.drivers.values(), 'iracing'), 'slot');
});

test('a native replay of 2024.json gives the same driver order', {skip: process.env.RACEHUB_NATIVE_BINARY ? false : 'Set RACEHUB_NATIVE_BINARY to run the native part.'}, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'racehub-monitor-view-'));
  const collector = await startCollector(configuration([], {RACEHUB_PORT: '0', RACEHUB_F1_PORT: '0', RACEHUB_IRACING_PORT: '0',
    RACEHUB_RFACTOR2_PORT: '0', RACEHUB_DATA_DIR: directory, RACEHUB_NATIVE_BINARY: process.env.RACEHUB_NATIVE_BINARY}));
  const url = `http://127.0.0.1:${collector.port}`;
  const socket = dgram.createSocket('udp4');
  const stream = new AbortController();
  const samples = [];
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
        if (message.match(/^event: (.+)$/m)?.[1] === 'sample') samples.push(...JSON.parse(message.match(/^data: (.+)$/m)[1]).filter(validMonitorRow));
      }
    }
  })().catch(error => { if (error.name !== 'AbortError') throw error; });
  const post = async (path, body) => {
    const response = await fetch(`${url}${path}`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
    const value = await response.json();
    assert.equal(response.status, 200, value.error);
    return value;
  };
  try {
    await post('/api/recording/start', {simulator: 'f1', name: 'Monitor view replay - native', scope: 'all', engine: 'native'});
    for (let attempt = 0; attempt < 200 && collector.status().counters?.received !== 0; attempt++) await delay(50);
    for (const record of records2024) {
      await new Promise((resolve, reject) => socket.send(Buffer.from(record.message.data), collector.status().ports.f1, '127.0.0.1', error => error ? reject(error) : resolve()));
      await delay(20);
    }
    for (let attempt = 0; attempt < 200 && (collector.status().sampleCount < native2024.length || samples.length < native2024.length); attempt++) await delay(50);
    assert.equal(collector.status().sampleCount, native2024.length);
    const monitor = mergeMonitor(emptyMonitor(), samples, seenAt, 'f1', true);
    const rows = view(monitor, seenAt + 1000);
    assert.deepEqual(rows.slice(0, 5).map(row => row.label), ['COPPENS', 'GILES', 'MURRAY', 'ROTH', 'LEVASSEUR']);
    assert.deepEqual(rows.filter(row => row.you).map(row => row.label), ['COPPENS']);
    assert.equal(rows[0].values.engine_rpm.text, '3429');
    assert.equal(rows[0].values.lap_distance.text, '-1505.9');
    assert.equal(rows[1].values.speed.state, 'not-received');
    await post('/api/recording/stop', {});
  } finally {
    stream.abort();
    await reading;
    socket.close();
    await collector.close();
    await rm(directory, {recursive: true, force: true});
  }
});
