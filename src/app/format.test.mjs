import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../server/adapters.mjs';
import {carSlotFromId, countWithNoun, engineLabel, formatAge, formatBytes, formatCount, formatDateTime, gameName, participantLabel, withUnit} from './format.ts';

async function replayRows(year) {
  const adapter = createF1Adapter();
  const rows = [];
  const recording = await readFile(new URL(`../../tests/recordings/${year}.json`, import.meta.url), 'utf8');
  for (const line of recording.trim().split(/\r?\n/)) rows.push(...adapter(Buffer.from(JSON.parse(line).message.data)).rows);
  return rows;
}

test('formatBytes uses KiB and MiB', () => {
  assert.equal(formatBytes(86064), '84.0\u00a0KiB');
  assert.equal(formatBytes(78433), '76.6\u00a0KiB');
  assert.equal(formatBytes(128 * 1024 * 1024), '128.0\u00a0MiB');
  assert.equal(formatBytes(512), '512\u00a0B');
  assert.equal(formatBytes(0), '0\u00a0B');
  assert.equal(formatBytes(Number.NaN), 'Not received');
});

test('a number and its unit stay together', () => {
  assert.equal(withUnit('2.9', 's'), '2.9\u00a0s');
  assert.equal(withUnit(0, 'min'), '0\u00a0min');
  for (const text of [formatAge(2900), formatAge(64_000), formatAge(3_725_000), formatBytes(86064), formatBytes(512)]) {
    assert.doesNotMatch(text, /\d (s|min|h|B|KiB|MiB)\b/, text);
  }
});

test('countWithNoun uses the singular noun for one only', () => {
  assert.equal(countWithNoun(1, 'row'), '1 row');
  assert.equal(countWithNoun(0, 'row'), '0 rows');
  assert.equal(countWithNoun(2, 'copy', 'copies'), '2 copies');
});

test('car slots come from the end of the participant ID', () => {
  assert.equal(carSlotFromId('f1:15747386989728148181:19'), 19);
  assert.equal(carSlotFromId('f1:15747386989728148181:0'), 0);
  assert.equal(carSlotFromId('f1:15747386989728148181'), undefined);
  assert.equal(carSlotFromId('f1:15747386989728148181:x'), undefined);
  assert.equal(carSlotFromId('f1::19'), undefined);
});

test('participantLabel uses the name, then the car slot, then the ID', () => {
  assert.equal(participantLabel({name: 'COPPENS', participantId: 'f1:15747386989728148181:19', carIndex: 19}), 'COPPENS');
  assert.equal(participantLabel({name: '  ', participantId: 'f1:15747386989728148181:19', carIndex: 19}), 'Car slot 19');
  assert.equal(participantLabel({participantId: 'f1:15747386989728148181:0'}), 'Car slot 0');
  assert.equal(participantLabel({participantId: 'custom-driver'}), 'custom-driver');
});

test('participantLabel on rows from the licensed F1 24 replay', async () => {
  const rows = await replayRows(2024);
  assert.ok(rows.length > 0);
  for (const row of rows) {
    assert.equal(carSlotFromId(row.participantId), row.carIndex);
    const label = participantLabel({name: row.participant_name, participantId: row.participantId, carIndex: row.carIndex});
    assert.equal(label, row.participant_name ?? `Car slot ${row.carIndex}`);
  }
  assert.equal(participantLabel({participantId: rows[0].participantId}), `Car slot ${rows[0].carIndex}`);
});

test('ages, counts, games and engines', () => {
  assert.equal(formatAge(2900), '2.9\u00a0s');
  assert.equal(formatAge(14_400), '14.4\u00a0s');
  assert.equal(formatAge(0), '0.0\u00a0s');
  assert.equal(formatAge(64_000), '1\u00a0min 4\u00a0s');
  assert.equal(formatAge(3_725_000), '1\u00a0h 2\u00a0min');
  assert.equal(formatAge(-20), '0.0\u00a0s');
  assert.equal(formatAge(Number.NaN), 'Not received');
  assert.equal(formatCount(103), '103');
  assert.equal(formatCount(0), '0');
  assert.equal(gameName('f1'), 'F1');
  assert.equal(gameName('iracing'), 'iRacing');
  assert.equal(gameName('rfactor2'), 'rFactor 2');
  assert.equal(engineLabel('native'), 'Native Parquet - source rate');
  assert.equal(engineLabel('javascript', 10), 'Sampled JSON - 10 per second per driver');
  assert.equal(engineLabel('javascript', null), 'Sampled JSON');
});

test('formatDateTime keeps a value that is not a date', () => {
  assert.equal(formatDateTime('not a date'), 'not a date');
  assert.equal(formatDateTime(''), 'Not received');
  assert.notEqual(formatDateTime('2026-10-17T12:09:00.000Z'), '2026-10-17T12:09:00.000Z');
});
