import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../server/adapters.mjs';
import {parseRoute} from '../app/routes.ts';
import {normalizeSession} from '../telemetry/data.ts';
import {
  comparisonErrorText, emptySlot, openSlotCopy, openSlotReducer, openSlotStatusText, replaceWarning, routeAction, unsavedComparison,
} from './openSlot.ts';

async function replaySession(year) {
  const adapter = createF1Adapter();
  const rows = [];
  const recording = await readFile(new URL(`../../tests/recordings/${year}.json`, import.meta.url), 'utf8');
  for (const line of recording.trim().split(/\r?\n/)) rows.push(...adapter(Buffer.from(JSON.parse(line).message.data)).rows);
  return normalizeSession({rows, name: `F1 ${year} capture`}, 'f1');
}

const local2024 = await replaySession(2024);
const local2025 = await replaySession(2025);
const library = {kind: 'library', id: local2024.document.id, name: local2024.document.name, format: 'json', storage: 'browser-copy', local: local2024};
const other = {kind: 'library', id: local2025.document.id, name: local2025.document.name, format: 'json', storage: 'browser-copy', local: local2025};
const comparison = {kind: 'comparison', id: 'comparison-of-fixtures', name: `${library.name} vs ${library.name}`, saved: false,
  sourceIds: [library.id], local: local2024};
const preview = {kind: 'live-preview', name: 'Recording (live preview)', recordingId: null, ended: false};
const reduce = (state, ...actions) => actions.reduce(openSlotReducer, state);
const route = (path, search = '') => parseRoute(path, search);

test('fixture sessions have distinct library IDs', () => {
  assert.ok(local2024.rows.length > 0 && local2025.rows.length > 0);
  assert.notEqual(library.id, other.id);
});

test('opening a library session moves through opening to open', () => {
  const opening = reduce(emptySlot, {type: 'open-start', id: library.id});
  assert.deepEqual(opening, {status: 'opening', id: library.id});
  assert.deepEqual(reduce(opening, {type: 'open-done', entry: library}), {status: 'open', entry: library});
  assert.deepEqual(reduce(opening, {type: 'open-missing', id: library.id}), {status: 'missing', id: library.id});
  assert.deepEqual(reduce(opening, {type: 'open-failed', id: library.id, message: 'Cannot read this local session.'}),
    {status: 'error', id: library.id, message: 'Cannot read this local session.'});
});

test('stale open results never replace a newer open', () => {
  const opening = reduce(emptySlot, {type: 'open-start', id: other.id});
  assert.equal(reduce(opening, {type: 'open-done', entry: library}), opening);
  assert.equal(reduce(opening, {type: 'open-missing', id: library.id}), opening);
  assert.equal(reduce(opening, {type: 'open-failed', id: library.id, message: 'x'}), opening);
  assert.equal(reduce(emptySlot, {type: 'open-done', entry: library}), emptySlot);
});

test('a refresh replaces the open library entry in place and never the preview', () => {
  const state = reduce(emptySlot, {type: 'open-start', id: library.id}, {type: 'open-done', entry: library});
  const refreshed = {...library, name: 'Renamed in Sessions'};
  assert.deepEqual(reduce(state, {type: 'open-done', entry: refreshed}), {status: 'open', entry: refreshed});
  const previewing = reduce(state, {type: 'preview-open', entry: preview});
  assert.equal(reduce(previewing, {type: 'open-done', entry: refreshed}), previewing);
});

test('the live preview keeps the earlier item as returnTo and ends without losing it', () => {
  const open = reduce(emptySlot, {type: 'open-start', id: library.id}, {type: 'open-done', entry: library});
  const previewing = reduce(open, {type: 'preview-open', entry: preview});
  assert.deepEqual(previewing, {status: 'open', entry: preview, returnTo: library});
  const reopened = reduce(previewing, {type: 'preview-open', entry: {...preview, name: 'Second preview'}});
  assert.equal(reopened.returnTo, library);
  const ended = reduce(previewing, {type: 'preview-ended'});
  assert.deepEqual(ended, {status: 'open', entry: {...preview, ended: true}, returnTo: library});
  assert.equal(reduce(ended, {type: 'preview-ended'}), ended);
  assert.equal(reduce(open, {type: 'preview-ended'}), open);
  assert.deepEqual(reduce(ended, {type: 'return'}), {status: 'open', entry: library});
  assert.deepEqual(reduce(emptySlot, {type: 'preview-open', entry: preview}), {status: 'open', entry: preview});
});

test('returnTo restores an unsaved comparison', () => {
  const comparing = reduce(emptySlot, {type: 'comparison-open', entry: comparison});
  const previewing = reduce(comparing, {type: 'preview-open', entry: preview}, {type: 'preview-ended'});
  assert.equal(previewing.returnTo, comparison);
  assert.deepEqual(reduce(previewing, {type: 'return'}), {status: 'open', entry: comparison});
  assert.equal(reduce(comparing, {type: 'return'}), comparing);
});

test('saving a comparison keeps it open under the saved ID', () => {
  const comparing = reduce(emptySlot, {type: 'comparison-open', entry: comparison});
  const saved = reduce(comparing, {type: 'comparison-saved', id: comparison.id});
  assert.deepEqual(saved, {status: 'open', entry: {...comparison, saved: true}});
  assert.equal(reduce(saved, {type: 'comparison-saved', id: comparison.id}), saved);
  assert.deepEqual(replaceWarning(saved, 'open-library'), {kind: 'none'});
});

test('reload, close and rename transitions', () => {
  assert.deepEqual(reduce(emptySlot, {type: 'reload-gone', what: 'preview'}), {status: 'preview-gone'});
  assert.deepEqual(reduce(emptySlot, {type: 'reload-gone', what: 'comparison'}), {status: 'comparison-gone'});
  const previewing = reduce(emptySlot, {type: 'open-start', id: library.id}, {type: 'open-done', entry: library}, {type: 'preview-open', entry: preview});
  assert.deepEqual(reduce(previewing, {type: 'close'}), {status: 'empty'});
  const renamed = reduce(previewing, {type: 'renamed', id: library.id, name: 'Brazil practice'});
  assert.equal(renamed.entry, preview);
  assert.equal(renamed.returnTo.name, 'Brazil practice');
  assert.equal(renamed.returnTo.local.document.name, 'Brazil practice');
  assert.equal(renamed.returnTo.local.session.name, 'Brazil practice');
  assert.equal(library.local.document.name, local2024.document.name);
  assert.equal(reduce(emptySlot, {type: 'renamed', id: library.id, name: 'x'}), emptySlot);
});

test('replaceWarning asks before an unsaved comparison or an open item is replaced', () => {
  const open = reduce(emptySlot, {type: 'open-start', id: library.id}, {type: 'open-done', entry: library});
  const comparing = reduce(emptySlot, {type: 'comparison-open', entry: comparison});
  assert.deepEqual(replaceWarning(emptySlot, 'open-preview'), {kind: 'none'});
  assert.deepEqual(replaceWarning(open, 'open-library'), {kind: 'none'});
  assert.deepEqual(replaceWarning(open, 'open-preview'), {kind: 'replace-open', name: library.name});
  assert.deepEqual(replaceWarning(comparing, 'open-library'), {kind: 'unsaved-comparison', name: comparison.name});
  assert.deepEqual(replaceWarning(comparing, 'open-preview'), {kind: 'replace-open', name: comparison.name});
  assert.deepEqual(replaceWarning(comparing, 'open-comparison'), {kind: 'none'});
  const previewing = reduce(comparing, {type: 'preview-open', entry: preview});
  assert.deepEqual(replaceWarning(previewing, 'open-preview'), {kind: 'none'});
  assert.deepEqual(replaceWarning(previewing, 'open-library'), {kind: 'unsaved-comparison', name: comparison.name});
});

test('the route is the truth for the open library session', () => {
  const open = reduce(emptySlot, {type: 'open-start', id: library.id}, {type: 'open-done', entry: library});
  const idRoute = route(`/analyse/${encodeURIComponent(library.id)}`);
  assert.deepEqual(routeAction(idRoute, open), {kind: 'none'});
  assert.deepEqual(routeAction(route(`/analyse/${encodeURIComponent(other.id)}`), open), {kind: 'open', id: other.id});
  assert.deepEqual(routeAction(idRoute, emptySlot), {kind: 'open', id: library.id});
  for (const status of ['opening', 'missing']) assert.deepEqual(routeAction(idRoute, {status, id: library.id}), {kind: 'none'});
  assert.deepEqual(routeAction(idRoute, {status: 'error', id: library.id, message: 'x'}), {kind: 'none'});
  assert.deepEqual(routeAction(route('/analyse'), open), {kind: 'redirect', path: `/analyse/${encodeURIComponent(library.id)}`});
  assert.deepEqual(routeAction(route('/analyse'), {status: 'opening', id: library.id}), {kind: 'redirect', path: `/analyse/${encodeURIComponent(library.id)}`});
  assert.deepEqual(routeAction(route('/analyse'), emptySlot), {kind: 'none'});
  assert.deepEqual(routeAction(route('/analyse'), {status: 'missing', id: library.id}), {kind: 'close'});
  assert.deepEqual(routeAction(route('/sessions'), emptySlot), {kind: 'none'});
  assert.deepEqual(routeAction(undefined, open), {kind: 'none'});
});

test('reloads of the preview and comparison routes give the ended states', () => {
  const previewRoute = route('/analyse', '?preview=live');
  const comparisonRoute = route('/analyse', '?comparison=unsaved');
  assert.deepEqual(routeAction(previewRoute, emptySlot), {kind: 'gone', what: 'preview'});
  assert.deepEqual(routeAction(previewRoute, {status: 'preview-gone'}), {kind: 'none'});
  assert.deepEqual(routeAction(previewRoute, reduce(emptySlot, {type: 'preview-open', entry: preview})), {kind: 'none'});
  assert.deepEqual(routeAction(comparisonRoute, emptySlot), {kind: 'gone', what: 'comparison'});
  assert.deepEqual(routeAction(comparisonRoute, {status: 'comparison-gone'}), {kind: 'none'});
  const comparing = reduce(emptySlot, {type: 'comparison-open', entry: comparison});
  assert.deepEqual(routeAction(comparisonRoute, comparing), {kind: 'none'});
  assert.deepEqual(routeAction(comparisonRoute, reduce(comparing, {type: 'comparison-saved', id: comparison.id})),
    {kind: 'redirect', path: `/analyse/${comparison.id}`});
  assert.deepEqual(routeAction(route('/analyse'), comparing), {kind: 'redirect', path: '/analyse?comparison=unsaved'});
  const ended = reduce(emptySlot, {type: 'reload-gone', what: 'preview'});
  assert.equal(openSlotStatusText(ended), 'The live preview ended when the tab closed.');
  assert.equal(openSlotStatusText({status: 'comparison-gone'}), 'The unsaved comparison ended when the tab closed.');
  assert.equal(openSlotStatusText({status: 'missing', id: library.id}), "This session is no longer in this browser's library.");
  assert.equal(openSlotStatusText(emptySlot), undefined);
});

test('the combined row limit names the comparison, not an import', () => {
  assert.equal(comparisonErrorText('The recording has more than 500,000 samples. Split it before import.'), openSlotCopy.comparisonLimit);
  assert.equal(comparisonErrorText('This recording is already in the comparison.'), 'This recording is already in the comparison.');
});

test('Back from the live preview to the held item returns to it from memory', () => {
  const open = reduce(emptySlot, {type: 'open-start', id: library.id}, {type: 'open-done', entry: library});
  const previewing = reduce(open, {type: 'preview-open', entry: preview});
  assert.deepEqual(routeAction(route(`/analyse/${encodeURIComponent(library.id)}`), previewing), {kind: 'return'});
  assert.deepEqual(routeAction(route(`/analyse/${encodeURIComponent(other.id)}`), previewing), {kind: 'open', id: other.id});
  assert.deepEqual(routeAction(route('/analyse', '?preview=live'), previewing), {kind: 'none'});
  assert.deepEqual(routeAction(route('/analyse'), previewing), {kind: 'redirect', path: '/analyse?preview=live'});
  const comparing = reduce(emptySlot, {type: 'comparison-open', entry: comparison}, {type: 'preview-open', entry: preview}, {type: 'preview-ended'});
  assert.deepEqual(routeAction(route('/analyse', '?comparison=unsaved'), comparing), {kind: 'return'});
  const restored = reduce(comparing, {type: 'return'});
  assert.deepEqual(routeAction(route('/analyse', '?comparison=unsaved'), restored), {kind: 'none'});
  const alone = reduce(emptySlot, {type: 'preview-open', entry: preview});
  assert.deepEqual(routeAction(route('/analyse', '?comparison=unsaved'), alone), {kind: 'gone', what: 'comparison'});
});

test('a comparison held as returnTo behind a live preview is the one to save', () => {
  const previewing = reduce(emptySlot, {type: 'comparison-open', entry: comparison}, {type: 'preview-open', entry: preview});
  assert.equal(unsavedComparison(previewing), comparison);
  assert.deepEqual(replaceWarning(previewing, 'open-library'), {kind: 'unsaved-comparison', name: comparison.name});
  const saved = reduce(previewing, {type: 'comparison-saved', id: comparison.id});
  assert.deepEqual(saved, {status: 'open', entry: preview, returnTo: {...comparison, saved: true}});
  assert.equal(unsavedComparison(saved), undefined);
  assert.deepEqual(replaceWarning(saved, 'open-library'), {kind: 'none'});
  assert.equal(reduce(previewing, {type: 'comparison-saved', id: library.id}), previewing);
  assert.equal(unsavedComparison(reduce(emptySlot, {type: 'open-start', id: library.id}, {type: 'open-done', entry: library})), undefined);
});

test('Back and Forward keep an unsaved comparison held until it is saved or discarded', () => {
  const comparing = reduce(emptySlot, {type: 'open-start', id: library.id}, {type: 'open-done', entry: library}, {type: 'comparison-open', entry: comparison});
  const back = route(`/analyse/${encodeURIComponent(library.id)}`);
  const forward = route('/analyse', '?comparison=unsaved');
  assert.deepEqual(routeAction(back, comparing), {kind: 'open', id: library.id});
  const opening = reduce(comparing, {type: 'open-start', id: library.id});
  assert.deepEqual(opening, {status: 'opening', id: library.id, returnTo: comparison});
  assert.deepEqual(routeAction(back, opening), {kind: 'none'});
  assert.deepEqual(routeAction(forward, opening), {kind: 'return'});
  const holding = reduce(opening, {type: 'open-done', entry: library});
  assert.deepEqual(holding, {status: 'open', entry: library, returnTo: comparison});
  assert.deepEqual(routeAction(back, holding), {kind: 'none'});
  assert.deepEqual(routeAction(route('/analyse'), holding), {kind: 'redirect', path: `/analyse/${encodeURIComponent(library.id)}`});
  assert.deepEqual(routeAction(forward, holding), {kind: 'return'});
  assert.deepEqual(reduce(holding, {type: 'return'}), {status: 'open', entry: comparison});
  for (const intent of ['open-library', 'open-preview', 'open-comparison']) {
    assert.deepEqual(replaceWarning(holding, intent), {kind: 'unsaved-comparison', name: comparison.name});
  }
  const elsewhere = reduce(holding, {type: 'open-start', id: other.id}, {type: 'open-done', entry: other});
  assert.deepEqual(elsewhere, {status: 'open', entry: other, returnTo: comparison});
  const missing = reduce(holding, {type: 'open-start', id: other.id}, {type: 'open-missing', id: other.id});
  assert.deepEqual(missing, {status: 'missing', id: other.id, returnTo: comparison});
  assert.deepEqual(routeAction(route('/analyse'), missing), {kind: 'redirect', path: '/analyse?comparison=unsaved'});
  assert.deepEqual(reduce(missing, {type: 'return'}), {status: 'open', entry: comparison});
  assert.deepEqual(reduce(holding, {type: 'preview-open', entry: preview}), {status: 'open', entry: preview, returnTo: comparison});
  assert.deepEqual(reduce(holding, {type: 'comparison-saved', id: comparison.id}), {status: 'open', entry: library, returnTo: {...comparison, saved: true}});
  assert.deepEqual(reduce(holding, {type: 'comparison-discarded'}), {status: 'open', entry: library});
  assert.deepEqual(reduce(comparing, {type: 'comparison-discarded'}), emptySlot);
  assert.equal(reduce(elsewhere, {type: 'close'}), emptySlot);
  const open = reduce(emptySlot, {type: 'open-start', id: library.id}, {type: 'open-done', entry: library});
  assert.equal(reduce(open, {type: 'comparison-discarded'}), open);
  assert.deepEqual(reduce(open, {type: 'open-start', id: other.id}), {status: 'opening', id: other.id});
});

test('a route item that this page dropped says no longer open, not ended at tab close', () => {
  const previewClosed = reduce(emptySlot, {type: 'reload-gone', what: 'preview', inPage: true});
  assert.deepEqual(previewClosed, {status: 'preview-gone', inPage: true});
  assert.equal(openSlotStatusText(previewClosed), 'The live preview is no longer open.');
  const comparisonClosed = reduce(emptySlot, {type: 'reload-gone', what: 'comparison', inPage: true});
  assert.equal(openSlotStatusText(comparisonClosed), 'The unsaved comparison is no longer open.');
  assert.deepEqual(routeAction(route('/analyse', '?preview=live'), previewClosed), {kind: 'none'});
  assert.deepEqual(routeAction(route('/analyse', '?comparison=unsaved'), comparisonClosed), {kind: 'none'});
  const holding = reduce(emptySlot, {type: 'comparison-open', entry: comparison}, {type: 'open-start', id: library.id}, {type: 'open-done', entry: library});
  const gone = reduce(holding, {type: 'reload-gone', what: 'preview', inPage: true});
  assert.deepEqual(gone, {status: 'preview-gone', inPage: true, returnTo: comparison});
  assert.deepEqual(routeAction(route('/analyse', '?comparison=unsaved'), gone), {kind: 'return'});
});

test('removing a library session keeps a held unsaved comparison and drops only the removed item', () => {
  const open = {status: 'open', entry: library};
  assert.equal(reduce(open, {type: 'removed', id: library.id}), emptySlot);
  assert.equal(reduce(open, {type: 'removed', id: other.id}), open);
  assert.deepEqual(reduce({status: 'open', entry: library, returnTo: comparison}, {type: 'removed', id: library.id}),
    {status: 'open', entry: comparison});
  assert.deepEqual(reduce({status: 'open', entry: preview, returnTo: library}, {type: 'removed', id: library.id}),
    {status: 'open', entry: preview});
  assert.deepEqual(reduce({status: 'missing', id: library.id, returnTo: comparison}, {type: 'removed', id: library.id}),
    {status: 'open', entry: comparison});
  assert.equal(reduce({status: 'opening', id: library.id}, {type: 'removed', id: library.id}), emptySlot);
  const unsaved = {status: 'open', entry: comparison};
  assert.equal(reduce(unsaved, {type: 'removed', id: library.id}), unsaved);
  assert.equal(reduce(emptySlot, {type: 'removed', id: library.id}), emptySlot);
});
