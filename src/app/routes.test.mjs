import assert from 'node:assert/strict';
import test from 'node:test';
import {documentTitle, legacyRedirect, notFoundTitle, parseRoute, routeFocusKey, routePath} from './routes.ts';

const ids = [
  'f1:15747386989728148181:19',
  'Audit replay - F1 24 fixture 2024.json',
  'session with spaces: and colons',
  'part/with/slashes',
  '50% done',
];

function split(path) {
  const index = path.indexOf('?');
  return index < 0 ? [path, ''] : [path.slice(0, index), path.slice(index)];
}

test('legacy links redirect in the local build', () => {
  assert.equal(legacyRedirect('/analyser', '', false), '/live');
  assert.equal(legacyRedirect('/analyser', '?view=live', false), '/live');
  assert.equal(legacyRedirect('/analyser/', '?view=live', false), '/live');
  assert.equal(legacyRedirect('/analyser', '?view=sessions', false), '/sessions');
  assert.equal(legacyRedirect('/live', '', false), undefined);
  assert.equal(legacyRedirect('/analyse', '?preview=live', false), undefined);
  assert.equal(legacyRedirect('/sessions', '', false), undefined);
  assert.equal(legacyRedirect('/', '', false), undefined);
});

test('legacy links and Live redirect to Sessions in the Pages build', () => {
  assert.equal(legacyRedirect('/analyser', '', true), '/sessions');
  assert.equal(legacyRedirect('/analyser', '?view=live', true), '/sessions');
  assert.equal(legacyRedirect('/analyser', '?view=sessions', true), '/sessions');
  assert.equal(legacyRedirect('/live', '', true), '/sessions');
  assert.equal(legacyRedirect('/live/', '', true), '/sessions');
  assert.equal(legacyRedirect('/analyse', '?preview=live', true), '/analyse');
  assert.equal(legacyRedirect('/analyse', '?comparison=unsaved', true), undefined);
  assert.equal(legacyRedirect('/sessions', '', true), undefined);
});

test('parseRoute reverses routePath, also after the router decodes the path', () => {
  const routes = [
    {name: 'entry'}, {name: 'live'}, {name: 'sessions'}, {name: 'analyse'},
    {name: 'analyse', preview: 'live'}, {name: 'analyse', comparison: 'unsaved'},
    {name: 'help'}, {name: 'help', topic: 'about'}, {name: 'help', topic: 'get-started'},
    ...ids.flatMap(sessionId => [{name: 'sessions', sessionId}, {name: 'analyse', sessionId}]),
  ];
  for (const route of routes) {
    const [pathname, search] = split(routePath(route));
    assert.deepEqual(parseRoute(pathname, search), route, routePath(route));
    assert.deepEqual(parseRoute(decodeURI(pathname), search), route, `decoded ${routePath(route)}`);
  }
});

test('routePath encodes library IDs as one path segment', () => {
  assert.equal(routePath({name: 'sessions', sessionId: 'f1:15747386989728148181:19'}), '/sessions/f1%3A15747386989728148181%3A19');
  assert.equal(routePath({name: 'analyse', sessionId: 'a b/c'}), '/analyse/a%20b%2Fc');
  assert.equal(routePath({name: 'sessions', sessionId: ''}), '/sessions');
});

test('parseRoute rejects unknown paths and topics', () => {
  assert.equal(parseRoute('/analyser', ''), undefined);
  assert.equal(parseRoute('/nowhere', ''), undefined);
  assert.equal(parseRoute('/sessions/a/b', ''), undefined);
  assert.equal(parseRoute('/sessions//', ''), undefined);
  assert.equal(parseRoute('/help/unknown', ''), undefined);
  assert.equal(parseRoute('/live/x', ''), undefined);
  assert.deepEqual(parseRoute('/sessions/', ''), {name: 'sessions'});
  assert.deepEqual(parseRoute('/Help/Sources', ''), {name: 'help', topic: 'sources'});
  assert.deepEqual(parseRoute('/analyse', '?preview=other'), {name: 'analyse'});
});

test('documentTitle follows spec 4.2 with and without a recording', () => {
  const idle = {recording: false};
  const recording = {recording: true};
  assert.equal(documentTitle({name: 'entry'}, idle), 'RaceHub');
  assert.equal(documentTitle({name: 'live'}, idle), 'Live - RaceHub');
  assert.equal(documentTitle({name: 'sessions', sessionId: 'x'}, idle), 'Sessions - RaceHub');
  assert.equal(documentTitle({name: 'analyse'}, idle), 'Analyse - RaceHub');
  assert.equal(documentTitle({name: 'analyse', sessionId: 'x'}, {recording: false, trackName: 'Brazil'}), 'Brazil - Analyse - RaceHub');
  assert.equal(documentTitle({name: 'analyse'}, {recording: false, trackName: '  '}), 'Analyse - RaceHub');
  assert.equal(documentTitle({name: 'help', topic: 'about'}, idle), 'Help - RaceHub');
  assert.equal(documentTitle({name: 'live'}, recording), 'Recording - Live - RaceHub');
  assert.equal(documentTitle({name: 'entry'}, recording), 'Recording - RaceHub');
  assert.equal(documentTitle({name: 'analyse'}, {recording: true, trackName: 'Brazil'}), 'Recording - Brazil - Analyse - RaceHub');
  assert.equal(notFoundTitle(idle), 'Page not found - RaceHub');
  assert.equal(notFoundTitle(recording), 'Recording - Page not found - RaceHub');
});

test('focus moves on a mode change, not on a Sessions selection', () => {
  assert.equal(routeFocusKey({name: 'sessions'}), routeFocusKey({name: 'sessions', sessionId: 'x'}));
  assert.notEqual(routeFocusKey({name: 'analyse'}), routeFocusKey({name: 'analyse', sessionId: 'x'}));
  assert.notEqual(routeFocusKey({name: 'help', topic: 'about'}), routeFocusKey({name: 'help', topic: 'files'}));
  assert.equal(routeFocusKey(undefined), 'not-found');
});
