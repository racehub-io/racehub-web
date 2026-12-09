import assert from 'node:assert/strict';
import test from 'node:test';
import {idleSequence, isTextEntry, nextShortcut, readShortcutSetting, sequenceTimeoutMs, shortcutSetting, writeShortcutSetting} from './shortcuts.ts';

const base = {enabled: true, textEntry: false, modifier: false};

function press(keys, options = {}) {
  let sequence = idleSequence;
  const actions = [];
  for (const [key, now] of keys) {
    const step = nextShortcut(sequence, {...base, ...options, key, now});
    sequence = step.sequence;
    actions.push(step.action);
  }
  return actions;
}

test('g then l, s or a within 1.5 s goes to a mode', () => {
  assert.deepEqual(press([['g', 1000], ['l', 1500]]), [undefined, 'go-live']);
  assert.deepEqual(press([['g', 1000], ['s', 1000 + sequenceTimeoutMs]]), [undefined, 'go-sessions']);
  assert.deepEqual(press([['g', 1000], ['a', 1100]]), [undefined, 'go-analyse']);
});

test('the sequence ends after 1.5 s or after another key', () => {
  assert.deepEqual(press([['g', 1000], ['l', 1001 + sequenceTimeoutMs]]), [undefined, undefined]);
  assert.deepEqual(press([['g', 1000], ['x', 1100], ['l', 1200]]), [undefined, undefined, undefined]);
  assert.deepEqual(press([['l', 1000]]), [undefined]);
  assert.deepEqual(press([['g', 1000], ['Shift', 1100], ['s', 1200]]), [undefined, undefined, 'go-sessions']);
});

test('? opens Help and / focuses search', () => {
  assert.deepEqual(press([['?', 1000], ['/', 2000]]), ['open-help', 'focus-search']);
});

test('no action in text fields', () => {
  assert.deepEqual(press([['g', 1000], ['l', 1100], ['?', 1200], ['/', 1300]], {textEntry: true}), [undefined, undefined, undefined, undefined]);
  assert.equal(isTextEntry({tagName: 'INPUT', type: 'search'}), true);
  assert.equal(isTextEntry({tagName: 'INPUT'}), true);
  assert.equal(isTextEntry({tagName: 'TEXTAREA'}), true);
  assert.equal(isTextEntry({tagName: 'SELECT'}), true);
  assert.equal(isTextEntry({tagName: 'DIV', isContentEditable: true}), true);
  assert.equal(isTextEntry({tagName: 'DIV', role: 'combobox'}), true);
  assert.equal(isTextEntry({tagName: 'INPUT', type: 'checkbox'}), false);
  assert.equal(isTextEntry({tagName: 'BUTTON'}), false);
  assert.equal(isTextEntry(undefined), false);
});

test('no action with Control, Meta or Alt, or on a held key', () => {
  assert.deepEqual(press([['g', 1000], ['l', 1100]], {modifier: true}), [undefined, undefined]);
  assert.deepEqual(press([['?', 1000]], {repeat: true}), [undefined]);
});

test('no action when the setting is off', () => {
  assert.deepEqual(press([['g', 1000], ['l', 1100], ['?', 1200], ['/', 1300]], {enabled: false}), [undefined, undefined, undefined, undefined]);
});

test('the setting defaults to on and keeps a change without browser storage', () => {
  assert.equal(readShortcutSetting(), true);
  assert.equal(shortcutSetting(), true);
  writeShortcutSetting(false);
  assert.equal(shortcutSetting(), false);
  assert.equal(readShortcutSetting(), false);
  writeShortcutSetting(true);
  assert.equal(shortcutSetting(), true);
});
