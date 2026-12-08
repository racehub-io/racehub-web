import assert from 'node:assert/strict';
import test from 'node:test';
import {itemOffsets, scrollToShow, visibleRange} from './virtualList.ts';

const offsets = itemOffsets([32, 56, 56, 32, 56, 56, 56]);

test('offsets are prefix sums of the item heights', () => {
  assert.deepEqual(offsets, [0, 32, 88, 144, 176, 232, 288, 344]);
  assert.deepEqual(itemOffsets([]), [0]);
});

test('the visible range covers the viewport plus overscan and stays in bounds', () => {
  assert.deepEqual(visibleRange(offsets, 0, 100, 0), {start: 0, end: 3});
  assert.deepEqual(visibleRange(offsets, 150, 50, 0), {start: 3, end: 5});
  assert.deepEqual(visibleRange(offsets, 150, 50, 2), {start: 1, end: 7});
  assert.deepEqual(visibleRange(itemOffsets([]), 0, 100), {start: 0, end: 0});
});

test('scrolling to an item only moves when it is out of view', () => {
  assert.equal(scrollToShow(offsets, 0, 100, 100), 0);
  assert.equal(scrollToShow(offsets, 6, 0, 100), 244);
  assert.equal(scrollToShow(offsets, 2, 40, 100), 44);
  assert.equal(scrollToShow(offsets, 1, 20, 100), 20);
  assert.equal(scrollToShow(offsets, 9, 40, 100), 40);
});
