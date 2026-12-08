import assert from 'node:assert/strict';
import test from 'node:test';
import {axisDomain, labelWidth, niceStep, niceTicks, positionTicks, stepDigits, valueDomain, valueTicks} from './axisTicks.ts';
import {channelDetails} from './channelInfo.ts';

test('nice steps use 1, 2 and 5 times a power of ten', () => {
  assert.equal(niceStep(100, 5), 20);
  assert.equal(niceStep(3, 5), 1);
  assert.equal(niceStep(0.9, 5), 0.2);
  assert.equal(niceStep(0.4, 5, true), 1);
  assert.equal(stepDigits(0.2), 1);
  assert.equal(stepDigits(0.05), 2);
  assert.equal(stepDigits(5), 0);
});

test('ticks stay inside the domain and round to the step', () => {
  assert.deepEqual(niceTicks([-1505.9, 1871.7]).values, [-1000, 0, 1000]);
  assert.deepEqual(niceTicks([1871.2, 1872.2]).values, [1871.2, 1871.4, 1871.6, 1871.8, 1872, 1872.2]);
  assert.deepEqual(niceTicks([3, 3]).values, [3]);
  assert.deepEqual(positionTicks([0, 1]).map(tick => tick.label), ['0.0', '0.2', '0.4', '0.6', '0.8', '1.0']);
});

test('percent channels show x100 labels on the recorded scale', () => {
  const throttle = channelDetails('throttle', 'f1');
  const ticks = valueTicks([0, 1], throttle);
  assert.deepEqual(ticks.map(tick => tick.label), ['0', '20', '40', '60', '80', '100']);
  assert.deepEqual(ticks.map(tick => tick.value), [0, 0.2, 0.4, 0.6, 0.8, 1]);
  const gear = channelDetails('gear', 'f1');
  assert.ok(valueTicks([0.5, 3.5], gear).every(tick => Number.isInteger(tick.value)));
});

test('a zero span gets a padded value domain and a half-unit axis domain', () => {
  assert.deepEqual(valueDomain([8, 8], {percent: false}), [7.6, 8.4]);
  assert.deepEqual(valueDomain([0, 0], {percent: false}), [-1, 1]);
  assert.deepEqual(valueDomain([0, 0], {percent: true}), [-0.01, 0.01]);
  assert.equal(valueDomain(undefined, {percent: false}), undefined);
  assert.deepEqual(axisDomain([5, 5]), [4.5, 5.5]);
  assert.deepEqual(axisDomain([0, 10], {x0: 2, x1: 4}), [2, 4]);
  assert.deepEqual(axisDomain([0, 10], {x0: 4, x1: 2}), [0, 10]);
});

test('label width grows with the longest label', () => {
  assert.equal(labelWidth(['8']), 32);
  assert.ok(labelWidth(['-1,000', '1,000']) > labelWidth(['10']));
});
