import assert from 'node:assert/strict';
import test from 'node:test';
import {isDot, lineEnd, linePath, linearScale, plotBox, spreadLabels} from './chartGeometry.ts';

test('scales map the domain to the plot', () => {
  const x = linearScale([0, 100], 50, 250);
  assert.equal(x(0), 50);
  assert.equal(x(50), 150);
  assert.equal(linearScale([3, 3], 0, 10)(3), 5);
});

test('paths connect recorded points; steps draw horizontal then vertical moves', () => {
  const x = linearScale([0, 2], 0, 20);
  const y = linearScale([0, 1], 10, 0);
  const points = [{x: 0, y: 0}, {x: 1, y: 1}, {x: 2, y: 0}];
  assert.equal(linePath(points, x, y), 'M0,10L10,0L20,10');
  assert.equal(linePath(points, x, y, true), 'M0,10H10V0H20V10');
});

test('segments under one pixel draw as dots', () => {
  const x = linearScale([0, 1000], 0, 1000);
  const y = linearScale([0, 1], 100, 0);
  assert.equal(isDot([{x: 5, y: 0.5}], x, y), true);
  assert.equal(isDot([{x: 5, y: 0.5}, {x: 5, y: 0.5}, {x: 5.2, y: 0.5}], x, y), true);
  assert.equal(isDot([{x: 5, y: 0.5}, {x: 9, y: 0.5}], x, y), false);
});

test('the line end is the last point of the last segment that has points', () => {
  assert.deepEqual(lineEnd([[{x: 1, y: 1}], [{x: 2, y: 3}, {x: 4, y: 5}], []]), {x: 4, y: 5});
  assert.equal(lineEnd([]), undefined);
  assert.deepEqual(plotBox(400, 260, 50), {left: 50, top: 24, width: 334, height: 196});
});

test('end labels that meet are spread apart and stay inside the plot', () => {
  assert.deepEqual(spreadLabels([100, 100, 100], 14, 10, 200), [100, 114, 128]);
  assert.deepEqual(spreadLabels([50, 120], 14, 10, 200), [50, 120]);
  assert.deepEqual(spreadLabels([5, 6], 14, 10, 200), [10, 24]);
  assert.deepEqual(spreadLabels([200, 195, 199], 14, 10, 200), [200, 172, 186]);
  assert.deepEqual(spreadLabels([], 14, 10, 200), []);
});
