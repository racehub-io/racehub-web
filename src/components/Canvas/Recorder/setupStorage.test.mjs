import assert from 'node:assert/strict';
import test from 'node:test';
import {parseSetupChoice, readSetupChoice, setupStorageKey, writeSetupChoice} from './setupStorage.ts';

test('a stored setup comes back with its game, engine, drivers scope, rate and name draft', () => {
  const choice = {simulator: 'rfactor2', engine: 'javascript', scope: 'all', sampleHz: '20', name: 'Fixture replay - F1 24 2024.json'};
  assert.deepEqual(parseSetupChoice(JSON.stringify(choice)), choice);
  assert.deepEqual(parseSetupChoice(JSON.stringify({simulator: 'iracing', name: ''})), {simulator: 'iracing', name: ''});
});

test('a missing, broken or no longer valid game or engine gives the defaults', () => {
  assert.equal(parseSetupChoice(null), undefined);
  assert.equal(parseSetupChoice(''), undefined);
  assert.equal(parseSetupChoice('{'), undefined);
  assert.equal(parseSetupChoice('[]'), undefined);
  assert.equal(parseSetupChoice(JSON.stringify({simulator: 'acc', engine: 'native', name: ''})), undefined);
  assert.equal(parseSetupChoice(JSON.stringify({simulator: 'f1', engine: 'wasm', name: ''})), undefined);
  assert.deepEqual(parseSetupChoice(JSON.stringify({simulator: 'f1', scope: 'team', sampleHz: 10, name: 3})), {simulator: 'f1', name: ''});
});

test('storage that is missing or throws never breaks the setup', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  try {
    Object.defineProperty(globalThis, 'sessionStorage', {configurable: true, get: () => { throw new Error('blocked'); }});
    assert.equal(readSetupChoice(), undefined);
    assert.equal(writeSetupChoice({simulator: 'f1', name: ''}), false);
    const stored = new Map();
    Object.defineProperty(globalThis, 'sessionStorage', {configurable: true, value: {getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value)}});
    assert.equal(writeSetupChoice({simulator: 'iracing', engine: 'native', scope: 'player', name: 'Draft'}), true);
    assert.ok(stored.has(setupStorageKey));
    assert.deepEqual(readSetupChoice(), {simulator: 'iracing', engine: 'native', scope: 'player', name: 'Draft'});
  } finally {
    if (original) Object.defineProperty(globalThis, 'sessionStorage', original);
    else delete globalThis.sessionStorage;
  }
});
