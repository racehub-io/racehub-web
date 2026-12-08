import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {F1TelemetryClient} from '@racehub-io/f1-telemetry-client';
import {createF1Adapter} from '../../server/adapters.mjs';
import {combineSessions, normalizeSession} from '../telemetry/data.ts';
import {
  driverLabel, driverShortLabel, lapChipText, lapLabel, lapMatchesSearch, lapSearchText, lapShortLabel, lapSpokenLabel, lapTitle,
  recordedName, sharedNames,
} from './lapLabels.ts';

async function readPackets(year) {
  const recording = await readFile(new URL(`../../tests/recordings/${year}.json`, import.meta.url), 'utf8');
  return recording.trim().split(/\r?\n/).map(line => Buffer.from(JSON.parse(line).message.data));
}

async function replaySession(year) {
  const adapter = createF1Adapter();
  const rows = (await readPackets(year)).flatMap(buffer => adapter(buffer).rows);
  return normalizeSession({rows, name: `F1 ${year} capture`}, 'f1');
}

const local2024 = await replaySession(2024);
const local2025 = await replaySession(2025);
const [slot19] = local2024.laps;
const parsed2024 = (await readPackets(2024)).map(buffer => F1TelemetryClient.parseBufferMessage(buffer, true));
const sessionUid = slot19.sessionId;
const lapPacket = parsed2024.find(packet => packet?.packetID === 'lapData' && String(packet.packetData.data.m_header.m_sessionUID) === sessionUid);
const setupsPacket = parsed2024.find(packet => packet?.packetID === 'carSetups' && String(packet.packetData.data.m_header.m_sessionUID) === sessionUid);
const labels = lap => [lapLabel(lap), lapShortLabel(lap), lapSpokenLabel(lap), driverLabel(lap), driverShortLabel(lap), lapTitle(lap),
  lapChipText(lap, true), lapChipText(lap, false)];

test('Car slot 19 comes from the participant ID of the 2024 replay', () => {
  assert.equal(slot19.participantId.split(':').pop(), '19');
  assert.equal(slot19.participant.name, slot19.participantId);
  assert.equal(recordedName(slot19), undefined);
  assert.equal(driverLabel(slot19), 'Car slot 19');
  assert.equal(driverShortLabel(slot19), 'Slot 19');
  assert.equal(slot19.lapNumber, undefined);
  assert.equal(lapLabel(slot19), 'Segment from 11.991 s');
  assert.equal(lapShortLabel(slot19), 'Seg 11.991 s');
  assert.equal(lapSpokenLabel(slot19), 'Segment from 11.991 s');
  assert.equal(lapTitle(slot19), 'Car slot 19 segment from 11.991 s');
  assert.equal(lapChipText(slot19, false), 'Slot 19 Seg 11.991 s');
});

test('L1 uses the lap number from the lap data packet', () => {
  const lapNumber = lapPacket.packetData.data.m_lapData[19].m_currentLapNum;
  assert.equal(lapNumber, 1);
  const lap = {...slot19, lapNumber};
  assert.equal(lapLabel(lap), 'L1');
  assert.equal(lapShortLabel(lap), 'L1');
  assert.equal(lapSpokenLabel(lap), 'L1, Lap 1');
  assert.equal(lapTitle(lap), 'Car slot 19 L1');
  assert.equal(lapChipText(lap, true), 'REF Slot 19 L1');
});

test('a segment without a lap number starts at its first recorded time', () => {
  const startTime = setupsPacket.packetData.data.m_header.m_sessionTime;
  const lap = {...slot19, startTime};
  assert.equal(lapLabel(lap), 'Segment from 125.067 s');
  assert.equal(lapShortLabel(lap), 'Seg 125.067 s');
  assert.equal(lapLabel({...slot19, startTime: Number.NaN}), 'Segment - start time not received');
  assert.equal(lapSpokenLabel(lap), 'Segment from 125.067 s');
  assert.equal(lapSpokenLabel({...slot19, startTime: Number.NaN}), 'Segment - start time not received');
});

test('recorded driver names show as recorded', () => {
  const names = local2025.laps.map(lap => driverLabel(lap));
  assert.ok(names.includes('Player'));
  assert.ok(names.includes('Powerware'));
  const powerware = local2025.laps.find(lap => driverLabel(lap) === 'Powerware');
  assert.equal(driverShortLabel(powerware), 'Powerware');
  assert.equal(lapLabel(powerware), `L${powerware.lapNumber}`);
  assert.equal(lapTitle(powerware), `Powerware L${powerware.lapNumber}`);
  assert.ok(lapMatchesSearch(powerware, 'power'));
  assert.ok(lapMatchesSearch(slot19, 'car slot 19'));
  assert.ok(lapMatchesSearch(slot19, 'Slot 19'));
  assert.ok(lapMatchesSearch(powerware, `lap ${powerware.lapNumber}`));
  assert.ok(!lapMatchesSearch(slot19, 'powerware'));
  assert.ok(lapMatchesSearch(slot19, '  '));
});

test('drivers who share a recorded name keep their car slot', () => {
  const shared = sharedNames(local2025.laps);
  assert.deepEqual([...shared], ['Player']);
  assert.equal(sharedNames(local2024.laps).size, 0);
  const players = local2025.laps.filter(lap => recordedName(lap) === 'Player');
  assert.equal(new Set(players.map(lap => lap.participantId)).size, 6);
  const long = players.map(lap => driverLabel(lap, shared));
  const chips = players.map(lap => lapChipText(lap, false, shared));
  assert.equal(new Set(long).size, players.length);
  assert.equal(new Set(chips).size, players.length);
  const first = players.find(lap => lap.participantId.endsWith(':3'));
  assert.equal(driverLabel(first, shared), 'Player (Car slot 3)');
  assert.equal(driverShortLabel(first, shared), 'Player (Slot 3)');
  assert.equal(lapTitle(first, shared), `Player (Car slot 3) L${first.lapNumber}`);
  assert.equal(lapChipText(first, true, shared), `REF Player (Slot 3) L${first.lapNumber}`);
  assert.ok(lapMatchesSearch(first, 'car slot 3', shared));
  assert.ok(!lapMatchesSearch(first, 'car slot 4', shared));
  const powerware = local2025.laps.find(lap => recordedName(lap) === 'Powerware');
  assert.equal(driverLabel(powerware, shared), 'Powerware');
  assert.equal(lapChipText(powerware, false, shared), `Powerware L${powerware.lapNumber}`);
  assert.equal(driverLabel(slot19, shared), 'Car slot 19');
  assert.ok(players.every(lap => !lapSearchText(lap, shared).includes(lap.lapId)));
});

test('a comparison of two recordings with the same name numbers the recordings', () => {
  const combined = combineSessions([local2025.document, {...local2025.document, id: 'keep-both-copy'}]);
  const shared = sharedNames(combined.laps);
  const chips = combined.laps.map(lap => lapChipText(lap, false, shared));
  assert.equal(new Set(chips).size, combined.laps.length);
  assert.equal(new Set(combined.laps.map(lap => driverLabel(lap, shared))).size, new Set(combined.laps.map(lap => lap.participantId)).size);
  const [first, second] = combined.laps.filter(lap => recordedName(lap) === 'Powerware · F1 2025 capture');
  assert.equal(driverLabel(first, shared), 'Powerware · F1 2025 capture (Car slot 6, Recording 1)');
  assert.equal(lapChipText(second, true, shared), `REF Powerware · F1 2025 capture (Slot 6, Recording 2) L${second.lapNumber}`);
  assert.ok(lapMatchesSearch(second, 'recording 2', shared));
  assert.equal(sharedNames(local2025.laps).recordings, undefined);
});

test('a bare numeric participant ID reads as a car slot', () => {
  const lap = {...slot19, participantId: '0', participant: {...slot19.participant, name: '0'}, lapNumber: 1};
  assert.equal(driverLabel(lap), 'Car slot 0');
  assert.equal(lapChipText(lap, true), 'REF Slot 0 L1');
  assert.equal(lapTitle(lap), 'Car slot 0 L1');
  assert.equal(driverLabel({...lap, participantId: 'driver', participant: {...lap.participant, name: 'driver'}}), 'driver');
});

test('no label shows the raw lap ID', () => {
  for (const lap of [...local2024.laps, ...local2025.laps, {...slot19, lapNumber: 1}]) {
    for (const text of labels(lap)) {
      assert.ok(!text.includes(lap.lapId), text);
      assert.ok(!text.includes(':segment:') && !text.includes('%3A'), text);
      assert.ok(!text.includes(lap.sessionId), text);
    }
  }
});
