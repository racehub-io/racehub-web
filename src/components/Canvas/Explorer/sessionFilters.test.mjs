import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../../../server/adapters.mjs';
import {formatDateTime} from '../../../app/format.ts';
import {sourceTotals, storageKindOf} from '../../../library/storageKind.ts';
import {normalizeSession} from '../../../telemetry/data.ts';
import {
  countText, defaultFilters, filterSessions, focusAfterRemove, gameOptions, isFiltered, matchesQuery, noMatchText, parseGameFilter,
  parseSimulator, parseSort, parseStorageFilter, recorderOnlySessions, searchTerms, sortOptions, sortSessions, storageOptions, trackText,
} from './sessionFilters.ts';

const fixtures = {};
for (const year of [2024, 2025]) {
  const bytes = await readFile(new URL(`../../../../tests/recordings/${year}.json`, import.meta.url));
  const records = bytes.toString('utf8').trim().split(/\r?\n/).map(line => JSON.parse(line));
  const sessionUid = records.find(record => record.parsed.m_header.m_packetId === 6)?.parsed.m_header.m_sessionUID;
  fixtures[year] = {bytes, packets: records.filter(record => record.parsed.m_header.m_sessionUID === sessionUid)};
}
const decode = packets => {
  const adapter = createF1Adapter();
  return packets.flatMap(packet => adapter(Buffer.from(packet.message.data)).rows);
};
const sessionTimeOrder = packets => [...packets].sort((a, b) => a.parsed.m_header.m_sessionTime - b.parsed.m_header.m_sessionTime);
const summary = local => ({
  id: local.document.id, name: local.document.name, simulator: local.document.simulator, trackName: local.document.trackName,
  createdAt: local.document.createdAt, rowCount: local.rows.length, lapCount: local.laps.length,
});
const entry = (local, extra = {}) => ({...summary(local), format: 'json', storage: 'browser-copy', isNew: false, ...extra});

const brazil = normalizeSession({rows: decode(fixtures[2024].packets), name: 'F1 2024 file order', createdAt: '2026-10-17T12:11:00.000Z'}, 'f1');
const vegas = normalizeSession({rows: decode(fixtures[2025].packets), name: 'F1 2025 file order', createdAt: '2026-10-17T12:18:00.000Z'}, 'f1');
const noTrack = normalizeSession({rows: decode(sessionTimeOrder(fixtures[2024].packets)), name: 'F1 2024 replay order', id: randomUUID(),
  createdAt: '2026-10-17T12:17:00.000Z'}, 'f1');
const chosenGame = normalizeSession({rows: decode(fixtures[2025].packets).map(({...row}) => {
    delete row.simulator;
    return row;
  }), name: 'Game chosen on import',
  id: randomUUID(), createdAt: '2026-10-17T12:20:00.000Z'}, 'rfactor2');
const part = {url: '/api/native/sessions/fixture-2024/parts/part-000001.parquet', size: fixtures[2024].bytes.byteLength, name: 'part-000001.parquet'};
const entries = {
  brazil: entry(brazil), vegas: entry(vegas), noTrack: entry(noTrack), chosenGame: entry(chosenGame),
  reference: entry(brazil, {id: 'fixture-2024', name: 'F1 2024 native', createdAt: '2026-10-17T12:12:00.000Z', format: 'parquet',
    storage: storageKindOf([part]), ...sourceTotals([part])}),
};
const all = Object.values(entries);
const ids = list => list.map(item => item.id);
const search = query => ids(filterSessions(all, {...defaultFilters, query}));
const byTime = list => [...list].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

test('the fixtures give the tracks and the game that the filters use', () => {
  assert.equal(entries.brazil.trackName, 'Brazil');
  assert.equal(entries.vegas.trackName, 'Las Vegas');
  assert.equal(entries.noTrack.trackName, '');
  assert.equal(entries.chosenGame.simulator, 'rfactor2');
  assert.equal(entries.reference.storage, 'recorder-reference');
});

test('search matches the track name without regard to case', () => {
  const brazilIds = ids([entries.brazil, entries.reference]);
  assert.deepEqual(search('brazil').sort(), [...brazilIds].sort());
  assert.deepEqual(search('BRAZIL').sort(), [...brazilIds].sort());
  assert.deepEqual(search('las vegas').sort(), ids([entries.vegas, entries.chosenGame]).sort());
  assert.deepEqual(search('  Las   VEGAS ').sort(), ids([entries.vegas, entries.chosenGame]).sort());
  assert.deepEqual(search('track not recorded'), [entries.noTrack.id]);
});

test('search matches game labels with a space, and the game code', () => {
  assert.deepEqual(search('rFactor 2'), [entries.chosenGame.id]);
  assert.deepEqual(search('rfactor 2'), [entries.chosenGame.id]);
  assert.deepEqual(search('rfactor2'), [entries.chosenGame.id]);
  assert.deepEqual(search('iracing'), []);
  assert.equal(matchesQuery(entries.vegas, searchTerms('f1 las vegas')), true);
  assert.equal(matchesQuery(entries.chosenGame, searchTerms('f1 las vegas')), false);
});

test('search matches the name and the shown date text', () => {
  assert.deepEqual(search('replay order'), [entries.noTrack.id]);
  assert.deepEqual(search('native'), [entries.reference.id]);
  for (const item of all) assert.deepEqual(search(formatDateTime(item.createdAt)), [item.id]);
  assert.deepEqual(search('monza'), []);
  assert.deepEqual(search('').sort(), ids(all).sort());
});

test('filters by game and storage, also with a search', () => {
  const filter = changes => ids(filterSessions(all, {...defaultFilters, ...changes}));
  assert.deepEqual(filter({game: 'rfactor2'}), [entries.chosenGame.id]);
  assert.deepEqual(filter({game: 'f1'}).sort(), ids(all.filter(item => item.simulator === 'f1')).sort());
  assert.deepEqual(filter({storage: 'recorder-reference'}), [entries.reference.id]);
  assert.deepEqual(filter({storage: 'browser-copy'}).sort(), ids(all.filter(item => item !== entries.reference)).sort());
  assert.deepEqual(filter({storage: 'browser-copy', query: 'brazil'}), [entries.brazil.id]);
  assert.deepEqual(filter({game: 'iracing'}), []);
});

test('sort orders: newest, oldest, name and track', () => {
  assert.deepEqual(ids(sortSessions(all, 'newest')), ids(byTime(all)));
  assert.deepEqual(ids(sortSessions(all, 'oldest')), ids(byTime(all).reverse()));
  assert.deepEqual(ids(sortSessions(all, 'name')), ids([...all].sort((a, b) => a.name.localeCompare(b.name))));
  assert.deepEqual(ids(sortSessions(all, 'track')),
    [entries.reference.id, entries.brazil.id, entries.chosenGame.id, entries.vegas.id, entries.noTrack.id]);
  assert.deepEqual(ids(filterSessions(all, {...defaultFilters, sort: 'oldest', query: 'brazil'})), [entries.brazil.id, entries.reference.id]);
});

test('a date the browser cannot parse sorts last in both date orders', () => {
  const undated = {...entries.vegas, id: 'undated', createdAt: 'not a date'};
  assert.equal(sortSessions([undated, ...all], 'newest').at(-1).id, 'undated');
  assert.equal(sortSessions([undated, ...all], 'oldest').at(-1).id, 'undated');
});

test('count text and no-match text', () => {
  assert.equal(countText(5, 5, false), '5 sessions');
  assert.equal(countText(2, 5, true), '2 of 5 sessions');
  assert.equal(countText(1, 1, false), '1 session');
  assert.equal(countText(0, 1, true), '0 of 1 session');
  assert.equal(isFiltered(defaultFilters), false);
  assert.equal(isFiltered({...defaultFilters, query: '   '}), false);
  assert.equal(isFiltered({...defaultFilters, storage: 'browser-copy'}), true);
  assert.equal(noMatchText({...defaultFilters, query: ' monza '}), "No session matches 'monza'.");
  assert.equal(noMatchText({...defaultFilters, query: 'monza', game: 'f1'}), "No session matches 'monza' with the selected filters.");
  assert.equal(noMatchText({...defaultFilters, game: 'iracing'}), 'No session matches the selected filters.');
  assert.equal(noMatchText(defaultFilters), undefined);
});

test('select values parse to known filters only', () => {
  assert.deepEqual(gameOptions.map(option => option.label), ['All', 'F1', 'iRacing', 'rFactor 2']);
  assert.deepEqual(storageOptions.map(option => option.label), ['All', 'On recorder disk', 'Browser copy']);
  assert.deepEqual(sortOptions.map(option => option.label), ['Newest', 'Oldest', 'Name', 'Track']);
  assert.equal(parseGameFilter('rfactor2'), 'rfactor2');
  assert.equal(parseGameFilter('rFactor 2'), 'all');
  assert.equal(parseStorageFilter('recorder-reference'), 'recorder-reference');
  assert.equal(parseStorageFilter('disk'), 'all');
  assert.equal(parseSort('track'), 'track');
  assert.equal(parseSort('size'), 'newest');
  assert.equal(parseSimulator(''), undefined);
  assert.equal(parseSimulator('iracing'), 'iracing');
  assert.equal(trackText('  '), 'Track not recorded');
  assert.equal(trackText(' Brazil '), 'Brazil');
});

test('after Remove, focus goes to the next row, else the previous, else Import', () => {
  const visible = ids(sortSessions(all, 'newest'));
  assert.deepEqual(focusAfterRemove(visible, visible[1]), {kind: 'row', id: visible[2]});
  assert.deepEqual(focusAfterRemove(visible, visible.at(-1)), {kind: 'row', id: visible.at(-2)});
  assert.deepEqual(focusAfterRemove([visible[0]], visible[0]), {kind: 'import'});
  assert.deepEqual(focusAfterRemove(visible, 'not-listed'), {kind: 'import'});
});

test('the recorder-only list holds recorder sessions that the library does not have', () => {
  const recorder = [entries.vegas, entries.brazil, entries.noTrack]
    .map(({id, name, simulator, createdAt, trackName, rowCount}) => ({id, name, simulator, createdAt, trackName, rowCount}));
  const library = new Set([entries.brazil.id]);
  assert.deepEqual(ids(recorderOnlySessions(recorder, library)), [entries.vegas.id, entries.noTrack.id]);
  assert.deepEqual(recorderOnlySessions(recorder, new Set(ids(recorder))), []);
});
