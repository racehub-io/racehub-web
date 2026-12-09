import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultDashboard, moveDashboardWidget, parseDashboardView, serializeDashboardView } from "./liveDashboardLayout.ts";

test("a partial Fangio view keeps its saved positions and places its missing widgets", () => {
  const view = parseDashboardView(JSON.stringify({
    canvas: ["recorder_0", "value-display_0", "line-chart_1"],
    layouts: {
      lg: [{ i: "line-chart_1", x: 0, y: 0, w: 8, h: 4 }],
      xs: [{ i: "recorder_0", x: 1, y: 0, w: 3, h: 2 }],
    },
    propertySelectors: { "line-chart_1": { selectedParameter: "speed", selectedParticipantId: [0, 1] } },
  }));
  assert.deepEqual(view.map(({ id, x, y, w, h }) => ({ id, x, y, w, h })), [
    { id: "recorder_0", x: 2, y: 4, w: 6, h: 2 },
    { id: "value-display_0", x: 0, y: 6, w: 6, h: 4 },
    { id: "line-chart_1", x: 0, y: 0, w: 8, h: 4 },
  ]);
  assert.equal(view[2].axis, "distance");
  assert.deepEqual(view[2].driverIds, ["0", "1"]);
  assert.deepEqual(parseDashboardView(serializeDashboardView(view)), view);
});

test("an unsafe or unsupported Fangio view fails before any positions can be used", () => {
  const first = { i: "value-display_0", x: 0, y: 0, w: 6, h: 4 };
  for (const view of [
    { canvas: [first.i, first.i], layouts: { lg: [first] } },
    { canvas: [first.i], layouts: { lg: [first, first] } },
    { canvas: [first.i], layouts: { lg: [{ ...first, w: 25 }] } },
    { canvas: [first.i], layouts: { lg: [{ ...first, y: -1 }] } },
    { canvas: ["__proto__"], layouts: { lg: [] } },
    { canvas: ["unknown_0"], layouts: { lg: [] } },
  ]) {
    assert.equal(parseDashboardView(JSON.stringify(view)), undefined);
  }
});

test("moving a desktop widget keeps the saved order used by the stacked dashboard", () => {
  const view = defaultDashboard();
  const chart = view[1];
  const moved = moveDashboardWidget(view, chart.id, { ...chart, y: 1 });
  assert.equal(moved[1].y, 1);
  const reopened = parseDashboardView(serializeDashboardView(moved));
  assert.deepEqual(reopened.map(widget => widget.id), view.map(widget => widget.id));
  assert.deepEqual(reopened.map(({ x, y, w, h }) => ({ x, y, w, h })),
    moved.map(({ x, y, w, h }) => ({ x, y, w, h })));
});

test("a view keeps recorder driver IDs with spaces and the supported maximum length", () => {
  const prefix = "rfactor2:Test Circuit ";
  const suffix = ":0:19";
  const fullId = prefix + "a".repeat(240 - prefix.length - suffix.length) + suffix;
  const [value, chart] = defaultDashboard();
  value.driverId = fullId;
  chart.driverIds = [0, fullId, fullId + "a", "bad\rID", "bad\ud800ID"];
  const reopened = parseDashboardView(serializeDashboardView([value, chart]));
  assert.equal(reopened[0].driverId, fullId);
  assert.deepEqual(reopened[1].driverIds, ["0", fullId]);
});

test("a full Fangio view near 128 KiB can be read after saving recovered placements", () => {
  const canvas = Array.from({ length: 32 }, (_, index) => `line-chart_${index}`);
  const slots = Array.from({ length: 256 }, (_, index) => `f1:144000001:${String(index).padStart(3, "0")}`);
  const propertySelectors = Object.fromEntries(canvas.map(widget =>
    [widget, { selectedParameter: "speed", selectedParticipantId: slots.slice() }]));
  const document = { canvas, layouts: { lg: [] }, propertySelectors };
  let index = 0;
  while (JSON.stringify(document).length > 131060) propertySelectors[canvas[index++ % canvas.length]].selectedParticipantId.pop();
  const view = parseDashboardView(JSON.stringify(document));
  const saved = serializeDashboardView(view);
  assert.ok(saved.length > 128 * 1024);
  assert.deepEqual(parseDashboardView(saved), view);
});
