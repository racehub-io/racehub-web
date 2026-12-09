import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {F1TelemetryClient} from '@racehub-io/f1-telemetry-client';
import {pointBudget, sliceToRange, visiblePoints} from './visiblePoints.ts';

const recorded = [];
for (const year of [2024, 2025]) {
  const recording = await readFile(new URL(`../../tests/recordings/${year}.json`, import.meta.url), 'utf8');
  for (const line of recording.trim().split(/\r?\n/)) {
    const parsed = F1TelemetryClient.parseBufferMessage(Buffer.from(JSON.parse(line).message.data), true);
    if (parsed?.packetID !== 'carTelemetry') continue;
    for (const car of parsed.packetData.data.m_carTelemetryData) {
      for (const value of Object.values(car).flat()) if (typeof value === 'number' && Number.isFinite(value)) recorded.push(value);
    }
  }
}
const points = recorded.map((y, x) => ({x, y}));
const extremes = list => [Math.min(...list.map(point => point.y)), Math.max(...list.map(point => point.y))];

test('slices to the range and returns only recorded points', () => {
  assert.ok(points.length > 400);
  const range = {x0: 100.5, x1: 300.5};
  const inside = points.filter(point => point.x >= range.x0 && point.x <= range.x1);
  const [segment] = visiblePoints([points], range, 1000, false);
  assert.deepEqual(segment, inside);
  assert.ok(segment.every(point => points.includes(point)));
  const [edged] = visiblePoints([points], range, 1000);
  assert.equal(edged[0], points[100]);
  assert.equal(edged[edged.length - 1], points[301]);
  assert.deepEqual(edged.slice(1, -1), inside);
});

test('reduces to about two points per plot pixel and keeps the extrema', () => {
  for (const width of [12, 40, 120]) {
    const [segment] = visiblePoints([points], undefined, width);
    assert.ok(segment.length <= pointBudget(width), `${segment.length} points for ${width} px`);
    assert.ok(segment.length >= Math.floor(pointBudget(width) / 2));
    assert.ok(segment.every(point => points.includes(point)));
    assert.deepEqual(extremes(segment), extremes(points));
    assert.equal(segment[0], points[0]);
    assert.equal(segment[segment.length - 1], points[points.length - 1]);
  }
  const range = {x0: 200, x1: 600};
  const inside = points.filter(point => point.x >= range.x0 && point.x <= range.x1);
  const [zoomed] = visiblePoints([points], range, 40, false);
  assert.ok(zoomed.length <= pointBudget(40));
  assert.deepEqual(extremes(zoomed), extremes(inside));
  assert.equal(pointBudget(358), 716);
});

test('a range between two samples keeps the recorded pair that crosses it', () => {
  const range = {x0: 10.25, x1: 10.75};
  assert.deepEqual(sliceToRange(points, range), [points[10], points[11]]);
  assert.deepEqual(sliceToRange(points, range, false), []);
  assert.deepEqual(visiblePoints([points], {x0: -10, x1: -5}, 100), []);
  assert.deepEqual(sliceToRange([], range), []);
});

test('segments share the budget and gaps stay gaps', () => {
  const first = points.slice(0, 300);
  const second = points.slice(400, 1000);
  const drawn = visiblePoints([first, second], undefined, 50);
  assert.equal(drawn.length, 2);
  assert.ok(drawn[0].every(point => first.includes(point)));
  assert.ok(drawn[1].every(point => second.includes(point)));
  assert.ok(drawn.every(segment => segment.length >= 4));
  assert.ok(drawn[0].length + drawn[1].length <= pointBudget(50) + 2);
});
