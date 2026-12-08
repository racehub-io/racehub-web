import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../../../server/adapters.mjs';
import {combineSessions, MAX_ROWS, normalizeSession} from '../../../telemetry/data.ts';
import {openSlotCopy} from '../../../workspace/openSlot.ts';
import {
  combinedOrigin, compareCopy, compareEligibility, comparisonSources, differentTrackText, rowSources, savedComparisonOrigin,
  trackMissing,
} from './compareEligibility.ts';

const fixtures = {};
for (const year of [2024, 2025]) {
  const records = (await readFile(new URL(`../../../../tests/recordings/${year}.json`, import.meta.url), 'utf8')).trim().split(/\r?\n/).map(line => JSON.parse(line));
  const sessionUid = records.find(record => record.parsed.m_header.m_packetId === 6)?.parsed.m_header.m_sessionUID;
  fixtures[year] = records.filter(record => record.parsed.m_header.m_sessionUID === sessionUid);
}
const decode = packets => {
  const adapter = createF1Adapter();
  return packets.flatMap(packet => adapter(Buffer.from(packet.message.data)).rows);
};
const sessionTimeOrder = packets => [...packets].sort((a, b) => a.parsed.m_header.m_sessionTime - b.parsed.m_header.m_sessionTime);
const candidate = (local, extra = {}) => ({
  id: local.document.id, name: local.document.name, simulator: local.document.simulator, trackName: local.document.trackName,
  createdAt: local.document.createdAt, rowCount: local.rows.length, lapCount: local.laps.length, format: 'json', storage: 'browser-copy',
  isNew: false, ...extra,
});
const openLibrary = (local, format = 'json') => ({status: 'open', entry: {kind: 'library', id: local.document.id, name: local.document.name,
  format, storage: 'browser-copy', local}});
const readerError = documents => {
  try {
    combineSessions(documents);
    return undefined;
  } catch (failure) {
    return failure.message;
  }
};

const vegas = normalizeSession({rows: decode(fixtures[2025]), name: 'F1 2025 file order'}, 'f1');
const keepBoth = normalizeSession({...vegas.document, id: randomUUID()});
const brazil = normalizeSession({rows: decode(fixtures[2024]), name: 'F1 2024 file order'}, 'f1');
const noTrack = normalizeSession({rows: decode(sessionTimeOrder(fixtures[2024])), name: 'F1 2024 replay order', id: randomUUID()}, 'f1');
const otherGame = normalizeSession({rows: decode(fixtures[2025]).map(({...row}) => {
    delete row.simulator;
    return row;
  }), name: 'Game chosen on import',
  id: randomUUID()}, 'rfactor2');

test('same game and track: eligible, and the reader combines them', () => {
  assert.deepEqual(compareEligibility(openLibrary(vegas), candidate(keepBoth)), {eligible: true});
  assert.equal(readerError([vegas.document, keepBoth.document]), undefined);
});

test('different game: blocked, and the reader rejects it', () => {
  assert.equal(otherGame.document.trackName, vegas.document.trackName);
  assert.deepEqual(compareEligibility(openLibrary(vegas), candidate(otherGame)),
    {eligible: false, block: 'different-game', reason: 'Different game.'});
  assert.equal(readerError([vegas.document, otherGame.document]), 'Only recordings from the same game and track can be compared.');
});

test('different track: blocked with both track names, and the reader rejects it', () => {
  assert.deepEqual(compareEligibility(openLibrary(vegas), candidate(brazil)),
    {eligible: false, block: 'different-track', reason: 'Different track. Open: Las Vegas. This one: Brazil.'});
  assert.equal(differentTrackText('Las Vegas', 'Brazil'), 'Different track. Open: Las Vegas. This one: Brazil.');
  assert.equal(readerError([vegas.document, brazil.document]), 'Only recordings from the same game and track can be compared.');
});

test('missing track on either side: blocked, and the reader rejects it', () => {
  assert.equal(noTrack.document.trackName, '');
  const missing = {eligible: false, block: 'track-missing', reason: 'Track name not recorded.'};
  assert.deepEqual(compareEligibility(openLibrary(noTrack), candidate(brazil)), missing);
  assert.deepEqual(compareEligibility(openLibrary(brazil), candidate(noTrack)), missing);
  assert.equal(readerError([noTrack.document, brazil.document]), 'Track identity is missing. Compare laps within this recording instead.');
  assert.equal(readerError([brazil.document, noTrack.document]), 'Only recordings from the same game and track can be compared.');
  assert.equal(trackMissing('Unknown'), true);
  assert.equal(trackMissing(' Track not recorded '), true);
  assert.equal(trackMissing('Las Vegas'), false);
});

test('Parquet on either side: the Parquet reason, even with nothing open', () => {
  const parquet = {eligible: false, block: 'parquet', reason: openSlotCopy.parquetComparison};
  assert.equal(compareCopy.parquet,
    'Comparison across recordings is not available for Parquet recordings. Compare laps inside this recording in Analyse.');
  assert.deepEqual(compareEligibility({status: 'empty'}, candidate(keepBoth, {format: 'parquet', storage: 'recorder-reference'})), parquet);
  assert.deepEqual(compareEligibility(openLibrary(vegas), candidate(keepBoth, {format: 'parquet'})), parquet);
  assert.deepEqual(compareEligibility(openLibrary(vegas, 'parquet'), candidate(keepBoth)), parquet);
});

test('a recording already in the comparison: blocked, and the reader rejects it', () => {
  const combined = combineSessions([vegas.document, keepBoth.document]);
  const comparison = {status: 'open', entry: {kind: 'comparison', id: combined.document.id, name: combined.document.name, saved: false,
    sourceIds: [vegas.document.id, keepBoth.document.id], local: combined}};
  assert.deepEqual([...comparisonSources(comparison.entry)].sort(), [vegas.document.id, keepBoth.document.id].sort());
  const already = {eligible: false, block: 'already-compared', reason: 'This recording is already in the comparison.'};
  assert.deepEqual(compareEligibility(comparison, candidate(vegas)), already);
  assert.deepEqual(compareEligibility(comparison, candidate(keepBoth)), already);
  assert.equal(readerError([combined.document, vegas.document]), 'This recording is already in the comparison.');
  const saved = normalizeSession(combined.document);
  assert.deepEqual(compareEligibility(openLibrary(saved), candidate(vegas)), already);
  const third = normalizeSession({...vegas.document, id: randomUUID()});
  assert.deepEqual(compareEligibility(comparison, candidate(third)), {eligible: true});
  assert.equal(readerError([combined.document, third.document]), undefined);
});

test('a saved comparison that holds the open recording: blocked, and the reader rejects it', () => {
  const combined = combineSessions([vegas.document, keepBoth.document]);
  const saved = normalizeSession(combined.document);
  const sources = rowSources(combined.document.rows, combined.document.id);
  assert.deepEqual([...sources].sort(), [vegas.document.id, keepBoth.document.id].sort());
  const already = {eligible: false, block: 'already-compared', reason: 'This recording is already in the comparison.'};
  assert.deepEqual(compareEligibility(openLibrary(vegas), candidate(saved), undefined, sources), already);
  assert.equal(readerError([vegas.document, combined.document]), 'This recording is already in the comparison.');
  const third = normalizeSession({...vegas.document, id: randomUUID()});
  assert.deepEqual(compareEligibility(openLibrary(third), candidate(saved), undefined, sources), {eligible: true});
  assert.equal(readerError([third.document, combined.document]), undefined);
});

test('candidate sources not read yet or not readable: no action until the rows prove it', () => {
  assert.deepEqual(compareEligibility(openLibrary(vegas), candidate(keepBoth), undefined, 'reading'),
    {eligible: false, block: 'reading', reason: 'Reading this session...'});
  assert.deepEqual(compareEligibility(openLibrary(vegas), candidate(keepBoth), undefined, 'unreadable'),
    {eligible: false, block: 'unreadable', reason: 'Cannot read this local session.'});
  assert.deepEqual(compareEligibility(openLibrary(vegas), candidate(brazil), undefined, 'reading'),
    {eligible: false, block: 'different-track', reason: 'Different track. Open: Las Vegas. This one: Brazil.'});
  const combined = combineSessions([vegas.document, keepBoth.document]);
  const comparison = {status: 'open', entry: {kind: 'comparison', id: combined.document.id, name: combined.document.name, saved: false,
    sourceIds: [], local: combined}};
  assert.equal(compareEligibility(comparison, candidate(vegas), undefined, 'reading').block, 'already-compared');
});

test('the comparison origin comes from the source IDs in the stored rows', () => {
  const combined = combineSessions([vegas.document, keepBoth.document]);
  assert.equal(combinedOrigin(rowSources(combined.document.rows, combined.document.id)), 'comparison');
  assert.equal(combinedOrigin(rowSources(vegas.document.rows, vegas.document.id)), undefined);
  assert.deepEqual([...rowSources([], vegas.document.id)], [vegas.document.id]);
});

test('nothing open, a live preview, or the open session itself', () => {
  const notOpen = {eligible: false, block: 'not-open', reason: 'Open a session in Analyse first.'};
  assert.deepEqual(compareEligibility({status: 'empty'}, candidate(vegas)), notOpen);
  assert.deepEqual(compareEligibility({status: 'opening', id: vegas.document.id}, candidate(keepBoth)), notOpen);
  assert.deepEqual(compareEligibility({status: 'open', entry: {kind: 'live-preview', name: 'Live preview', recordingId: null, ended: false}},
    candidate(vegas)), notOpen);
  assert.deepEqual(compareEligibility(openLibrary(vegas), candidate(vegas)),
    {eligible: false, block: 'same-session', reason: compareCopy.sameSession});
});

test('the combined row count at the reader limit is blocked', () => {
  assert.deepEqual(compareEligibility(openLibrary(vegas), candidate(keepBoth, {rowCount: MAX_ROWS - vegas.rows.length})), {eligible: true});
  assert.deepEqual(compareEligibility(openLibrary(vegas), candidate(keepBoth, {rowCount: MAX_ROWS - vegas.rows.length + 1})),
    {eligible: false, block: 'row-limit', reason: 'The combined recordings exceed 500,000 rows. Compare fewer laps.'});
});

test('slot reader for the comparison origin', () => {
  const combined = combineSessions([vegas.document, keepBoth.document]);
  const saved = {status: 'open', entry: {kind: 'comparison', id: combined.document.id, name: combined.document.name, saved: true,
    sourceIds: [], local: combined}};
  assert.equal(savedComparisonOrigin(saved, combined.document.id), 'comparison');
  assert.equal(savedComparisonOrigin({...saved, entry: {...saved.entry, saved: false}}, combined.document.id), undefined);
  assert.equal(savedComparisonOrigin(openLibrary(vegas), vegas.document.id), undefined);
});
