import assert from 'node:assert/strict';
import test from 'node:test';
import {createCursorStore, cursorKeyStep} from './cursorStore.ts';

function manualFrames() {
  const callbacks = new Map();
  let next = 1;
  return {
    request(callback) { callbacks.set(next, callback); return next++; },
    cancel(handle) { callbacks.delete(handle); },
    run() { const pending = [...callbacks.values()]; callbacks.clear(); pending.forEach(callback => callback()); },
    get size() { return callbacks.size; },
  };
}

test('pointer moves commit at most once per animation frame', () => {
  const frames = manualFrames();
  const store = createCursorStore(frames);
  let notified = 0;
  const stop = store.subscribe(() => { notified += 1; });
  const before = store.getSnapshot();
  store.point(10);
  store.point(20);
  store.point(30);
  assert.equal(notified, 0);
  assert.equal(store.getSnapshot(), before);
  assert.equal(frames.size, 1);
  frames.run();
  assert.equal(notified, 1);
  assert.deepEqual(store.getSnapshot(), {x: 30, source: 'pointer', sequence: 1});
  store.point(30);
  frames.run();
  assert.equal(notified, 1);
  stop();
  store.point(40);
  frames.run();
  assert.equal(notified, 1);
  assert.equal(store.getSnapshot().x, 40);
});

test('keyboard steps commit at once and drop a pending pointer move', () => {
  const frames = manualFrames();
  const store = createCursorStore(frames);
  let notified = 0;
  store.subscribe(() => { notified += 1; });
  store.point(5);
  store.step(7);
  assert.equal(notified, 1);
  assert.deepEqual(store.getSnapshot(), {x: 7, source: 'keyboard', sequence: 1});
  assert.equal(frames.size, 0);
  store.step(Number.NaN);
  assert.equal(store.getSnapshot().x, undefined);
  assert.equal(store.getSnapshot().source, 'clear');
  store.step(7);
  store.clear();
  assert.deepEqual(store.getSnapshot(), {x: undefined, source: 'clear', sequence: 4});
  store.clear();
  assert.equal(store.getSnapshot().sequence, 4);
});

test('cursor keys move 1 % and 10 % of the visible range and stop at its ends', () => {
  const range = [100, 300];
  assert.equal(cursorKeyStep('ArrowRight', false, undefined, range), 102);
  assert.equal(cursorKeyStep('ArrowLeft', false, 150, range), 148);
  assert.equal(cursorKeyStep('ArrowRight', true, 150, range), 170);
  assert.equal(cursorKeyStep('PageUp', false, 150, range), 170);
  assert.equal(cursorKeyStep('PageDown', false, 150, range), 130);
  assert.equal(cursorKeyStep('ArrowLeft', false, 100, range), 100);
  assert.equal(cursorKeyStep('PageUp', false, 295, range), 300);
  assert.equal(cursorKeyStep('Home', false, 150, range), 100);
  assert.equal(cursorKeyStep('End', false, 150, range), 300);
  assert.equal(cursorKeyStep('Enter', false, 150, range), undefined);
  assert.equal(cursorKeyStep('ArrowRight', false, 150, [300, 100]), undefined);
});
