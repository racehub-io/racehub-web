import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { emptyMonitor, hasDrivingData, mergeMonitor, observeTraffic, validMonitorRow } from './monitor.ts';

const records = readFileSync(new URL('../../../../tests/recordings/2024.json', import.meta.url), 'utf8').trim().split('\n').map(JSON.parse);
const uid = record => Buffer.from(record.message.data).readBigUInt64LE(7).toString();
const first = family => records.find(record => record.parsed.m_header.m_packetId === family);
const telemetry = first(6);
const lap = records.find(record => record.parsed.m_header.m_packetId === 2 && uid(record) === uid(telemetry));
const damage = first(10);
const session = first(1);
const observedAt = record => Date.parse(record.time);

// These rows use only fields from the licensed recording.
function row(record, values = {}, index = record.parsed.m_header.m_playerCarIndex) {
  const header = record.parsed.m_header;
  return { participantId: `f1:${uid(record)}:${index}`, sessionId: uid(record),
    carIndex: index, playerCarIndex: header.m_playerCarIndex,
    packetId: header.m_packetId, frameId: header.m_frameIdentifier, sessionTime: header.m_sessionTime, ...values };
}
function lapRow(record, index = record.parsed.m_header.m_playerCarIndex) {
  const source = record.parsed.m_lapData[index];
  return row(record, { lap_number: source.m_currentLapNum, lap_distance: source.m_lapDistance,
    last_lap_time: source.m_lastLapTimeInMS, car_position: source.m_carPosition,
    lap_source_time: record.parsed.m_header.m_sessionTime }, index);
}
function telemetryRow(record) {
  const source = record.parsed.m_carTelemetryData[record.parsed.m_header.m_playerCarIndex];
  return row(record, { speed: source.m_speed, throttle: source.m_throttle, brake: source.m_brake,
    gear: source.m_gear, engine_rpm: source.m_engineRPM });
}

test('actual F1 families retain separate driving and lap channels', () => {
  const driving = telemetryRow(telemetry);
  const context = lapRow(lap);
  const inputs = JSON.stringify([driving, context]);
  const before = mergeMonitor(emptyMonitor(), [driving], observedAt(telemetry), 'f1', true);
  const after = mergeMonitor(before, [context], observedAt(lap), 'f1', true);
  const driver = after.drivers.get(driving.participantId);
  assert.equal(driver.values.speed.value, driving.speed);
  assert.equal(driver.values.speed.time, driving.sessionTime);
  assert.equal(driver.values.speed.family, 6);
  assert.equal(driver.values.lap_number.value, context.lap_number);
  assert.equal(driver.values.lap_number.time, context.lap_source_time);
  assert.equal(driver.values.lap_number.family, 2);
  assert.equal(driver.values.car_position.value, context.car_position);
  assert.equal(driver.player, true);
  assert.equal(driver.name, undefined);
  assert.equal(before.drivers.get(driving.participantId).values.lap_number, undefined);
  assert.equal(JSON.stringify([driving, context]), inputs);
});

test('repeated source time and carried lap fields do not refresh channel age', () => {
  const context = lapRow(lap);
  const before = mergeMonitor(emptyMonitor(), [context], observedAt(lap), 'f1', true);
  const carried = row(damage, { lap_number: context.lap_number, lap_distance: context.lap_distance, car_position: context.car_position,
    lap_source_time: context.lap_source_time });
  assert.ok(carried.sessionTime > context.sessionTime);
  const after = mergeMonitor(before, [carried, context], observedAt(damage), 'f1', true);
  const driver = after.drivers.get(context.participantId);
  assert.deepEqual(driver.values.lap_number, before.drivers.get(context.participantId).values.lap_number);
  assert.deepEqual(driver.values.lap_distance, before.drivers.get(context.participantId).values.lap_distance);
  assert.deepEqual(driver.values.car_position, before.drivers.get(context.participantId).values.car_position);
  assert.equal(driver.receivedAt, observedAt(damage));
});

test('replayed telemetry keeps one speed observation for an unchanged timestamp', () => {
  const driving = telemetryRow(telemetry);
  const before = mergeMonitor(emptyMonitor(), [driving], observedAt(telemetry), 'f1', true);
  const after = mergeMonitor(before, [driving], observedAt(lap), 'f1', true);
  const driver = after.drivers.get(driving.participantId);
  assert.equal(driver.speed.length, 1);
  assert.equal(driver.values.speed.receivedAt, observedAt(telemetry));
  assert.equal(driver.values.throttle.receivedAt, observedAt(telemetry));
});

test('out-of-order actual lap packets cannot replace newer channel values', () => {
  const other = records.filter(record => record.parsed.m_header.m_packetId === 2 && uid(record) !== uid(lap))
    .sort((a, b) => a.parsed.m_header.m_sessionTime - b.parsed.m_header.m_sessionTime);
  assert.equal(other.length, 2);
  const older = lapRow(other[0]);
  const newer = lapRow(other[1]);
  const before = mergeMonitor(emptyMonitor(), [newer], observedAt(other[1]), 'f1', true);
  const after = mergeMonitor(before, [older], observedAt(other[1]), 'f1', true);
  assert.equal(after.drivers.get(newer.participantId).values.lap_number.value, newer.lap_number);
  assert.equal(after.drivers.get(newer.participantId).values.lap_number.time, newer.sessionTime);
});

test('an actual source session change removes prior session driver values', () => {
  const driving = telemetryRow(telemetry);
  const other = records.find(record => record.parsed.m_header.m_packetId === 2 && uid(record) !== uid(lap));
  const context = lapRow(other);
  const before = mergeMonitor(emptyMonitor(), [driving], observedAt(telemetry), 'f1', true);
  const after = mergeMonitor(before, [context], observedAt(other), 'f1', true);
  assert.equal(after.sourceSession, uid(other));
  assert.equal(after.drivers.has(driving.participantId), false);
  assert.equal(after.drivers.get(context.participantId).values.speed, undefined);
});

test('actual metadata waits for driving data and sampled time stays row context', () => {
  const metadata = row(session, { track_length: session.parsed.m_trackLength });
  assert.equal(hasDrivingData([metadata]), false);
  const waiting = mergeMonitor(emptyMonitor(), [metadata], observedAt(session), 'f1', true);
  assert.deepEqual(waiting.drivers.get(metadata.participantId).values, {});
  const driving = telemetryRow(telemetry);
  assert.equal(hasDrivingData([driving]), true);
  const sampled = mergeMonitor(emptyMonitor(), [driving], observedAt(telemetry), 'f1', false);
  assert.equal(sampled.drivers.get(driving.participantId).values.speed.clock, 'row');
  for (const invalid of [null, [], {}, { participantId: '', sessionTime: 0 }, { participantId: 'bad' }]) {
    assert.equal(validMonitorRow(invalid), false);
  }
});

test('the dashboard keeps measured weather and wheel values with their own times', () => {
  const player = telemetry.parsed.m_header.m_playerCarIndex;
  const wheel = telemetry.parsed.m_carTelemetryData[player].m_tyresSurfaceTemperature[2];
  const measured = row(telemetry, { tyre_surface_temperature_FL: wheel });
  const conditions = row(session, { weather: session.parsed.m_weather, track_length: session.parsed.m_trackLength });
  const before = mergeMonitor(emptyMonitor(), [conditions], observedAt(session), 'f1', true);
  const after = mergeMonitor(before, [measured], observedAt(telemetry), 'f1', true);
  const driver = after.drivers.get(measured.participantId);
  assert.equal(driver.dashboardValues.tyre_surface_temperature_FL.value, wheel);
  assert.equal(driver.dashboardValues.tyre_surface_temperature_FL.time, measured.sessionTime);
  assert.equal(driver.dashboardValues.weather.value, conditions.weather);
  assert.equal(driver.dashboardValues.weather.receivedAt, observedAt(session));
  assert.equal(driver.dashboardValues.rear_wing_damage, undefined);
  assert.deepEqual(driver.dashboardHistory.tyre_surface_temperature_FL, [{
    at: observedAt(telemetry), time: measured.sessionTime, value: wheel,
  }]);
});

test('the native session packet replaces the clock on a carried track length', () => {
  const track_length = session.parsed.m_trackLength;
  const source = row(session, { track_length });
  const carried = row(first(0), { track_length });
  assert.ok(source.sessionTime < carried.sessionTime);
  assert.equal(source.participantId, carried.participantId);
  const provisional = mergeMonitor(emptyMonitor(), [carried], observedAt(session), 'f1', true);
  assert.equal(provisional.drivers.get(source.participantId).dashboardValues.track_length.clock, 'row');
  for (const packets of [[carried, source], [source, carried]]) {
    const measured = mergeMonitor(emptyMonitor(), packets, observedAt(session), 'f1', true);
    const driver = measured.drivers.get(source.participantId);
    assert.deepEqual(driver.dashboardValues.track_length, { value: track_length, receivedAt: observedAt(session),
      time: source.sessionTime, family: 1, clock: 'source' });
    assert.deepEqual(driver.dashboardHistory.track_length, [{ at: observedAt(session), time: source.sessionTime, value: track_length }]);
  }
});

test('carried dashboard measurements in sampled rows keep the original age', () => {
  const source = damage.parsed.m_carDamageData[damage.parsed.m_header.m_playerCarIndex];
  const sample = { ...telemetryRow(telemetry), damage_source_time: damage.parsed.m_header.m_sessionTime,
    rear_wing_damage: source.m_rearWingDamage };
  const before = mergeMonitor(emptyMonitor(), [sample], observedAt(telemetry), 'f1', false);
  const repeated = { ...sample, sessionTime: damage.parsed.m_header.m_sessionTime };
  const after = mergeMonitor(before, [repeated], observedAt(damage), 'f1', false);
  const driver = after.drivers.get(sample.participantId);
  assert.equal(driver.dashboardValues.rear_wing_damage.value, source.m_rearWingDamage);
  assert.equal(driver.dashboardValues.rear_wing_damage.receivedAt, observedAt(telemetry));
  assert.equal(driver.dashboardHistory.rear_wing_damage.length, 1);
  assert.equal(driver.laps, undefined);
});

test('a recorded lap transition keeps the official finish and omits unreported laps', () => {
  const [before, after] = records.filter(record => record.parsed.m_header.m_packetId === 2 && uid(record) !== uid(lap))
    .sort((left, right) => left.parsed.m_header.m_sessionTime - right.parsed.m_header.m_sessionTime);
  const starts = [lapRow(before, 0), lapRow(before, 4), lapRow(before, 19)];
  const finishes = [lapRow(after, 0), lapRow(after, 4), lapRow(after, 19)];
  const initial = mergeMonitor(emptyMonitor(), starts, observedAt(before), 'f1', true);
  const observed = mergeMonitor(initial, finishes, observedAt(after), 'f1', true);
  const same = mergeMonitor(observed, [...starts, ...finishes], observedAt(after), 'f1', true);
  assert.deepEqual(same.drivers.get(starts[0].participantId).laps, [{ number: 2, timeMs: 70836 }]);
  assert.deepEqual(same.drivers.get(starts[1].participantId).laps, [{ number: 3, timeMs: 70143 }]);
  assert.deepEqual(same.drivers.get(starts[2].participantId).laps, [{ number: 2, timeMs: 87861 }]);
  assert.equal(initial.drivers.get(starts[0].participantId).laps, undefined);
  const next = mergeMonitor(same, [telemetryRow(telemetry)], observedAt(telemetry), 'f1', true);
  assert.equal(next.drivers.has(starts[0].participantId), false);
  assert.equal(next.drivers.get(telemetryRow(telemetry).participantId).laps, undefined);
});

test('nearby status snapshots do not shorten the packet-rate window', () => {
  const motion = first(0);
  const packetCount = record => records.filter(item => observedAt(item) <= observedAt(record)).length;
  const initial = observeTraffic(undefined, uid(session), packetCount(session), observedAt(session), observedAt(session));
  const measured = observeTraffic(initial, uid(session), packetCount(motion), observedAt(motion), observedAt(motion));
  assert.equal(measured.window, observedAt(motion) - observedAt(session));
  const duplicate = observeTraffic(measured, uid(session), packetCount(motion), observedAt(lap), observedAt(motion));
  assert.equal(duplicate.at, measured.at);
  assert.equal(duplicate.rate, measured.rate);
  const nearby = observeTraffic(duplicate, uid(session), packetCount(damage), observedAt(damage), observedAt(damage));
  assert.equal(nearby.at, measured.at);
  assert.equal(nearby.rate, measured.rate);
  assert.equal(nearby.changedAt, observedAt(damage));
  const next = records.find(record => record.parsed.m_header.m_packetId === 2 && uid(record) !== uid(lap));
  const later = observeTraffic(nearby, uid(session), packetCount(next), observedAt(next), observedAt(next));
  assert.equal(later.rate, (packetCount(next) - packetCount(motion)) * 1000 / (observedAt(next) - observedAt(motion)));
  const reset = observeTraffic(later, uid(next), packetCount(next), observedAt(next), observedAt(next));
  assert.equal(reset.rate, undefined);
});
