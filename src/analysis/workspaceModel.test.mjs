import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../server/adapters.mjs';
import {normalizeSession} from '../telemetry/data.ts';
import {recordedChannels} from '../components/Canvas/LineChartPanel/analysis.ts';
import {
  addChart, addCheck, applyPreset, canMove, chartIdFor, chartIdPattern, hiddenCharts, isValidWorkspace, moveChart, removeChart,
  removeHiddenCharts, replaceChart, setPanel, toggleCollapsed, visibleChartIds, workspaceCopy,
} from './workspaceModel.ts';

async function replaySession(year) {
  const adapter = createF1Adapter();
  const rows = [];
  const recording = await readFile(new URL(`../../tests/recordings/${year}.json`, import.meta.url), 'utf8');
  for (const line of recording.trim().split(/\r?\n/)) rows.push(...adapter(Buffer.from(JSON.parse(line).message.data)).rows);
  return normalizeSession({rows, name: `F1 ${year} capture`}, 'f1');
}

const local2024 = await replaySession(2024);
const keys = recordedChannels((await replaySession(2025)).rows);
const limit = 12;
const chart = (id, parameter) => ({id, parameter, collapsed: false});
const workspace = charts => ({charts, showDelta: true, showMap: false});
const context = visibleIds => ({visibleIds, keys, limit, simulator: 'f1'});
const braking = {label: 'Braking', channels: ['speed', 'brake', 'steer', 'steer_angle']};

test('add refuses a channel that another chart shows', () => {
  const start = workspace([chart('speed', 'speed')]);
  assert.ok(keys.includes('throttle'));
  const added = addChart(start, 'throttle', 'chart-new', context(['speed']));
  assert.equal(added.ok, true);
  assert.equal(added.message, 'Added Throttle.');
  assert.deepEqual(added.workspace.charts.map(item => item.parameter), ['speed', 'throttle']);
  assert.deepEqual(addCheck(added.workspace, 'speed', context(['speed', 'chart-new'])), {ok: false, reason: 'Speed is already in another chart.'});
  assert.deepEqual(addCheck(start, 'absent-channel', context(['speed'])), {ok: false, reason: workspaceCopy.noValues('Absent-channel')});
  const repaired = addChart(start, 'throttle', 'bad id', context(['speed']));
  assert.ok(chartIdPattern.test(repaired.workspace.charts[1].id));
});

test('charts without values do not count, but the saved list stays at 12', () => {
  const visibleKeys = keys.filter(key => key !== 'speed').slice(0, 11);
  const charts = visibleKeys.map((key, index) => chart(`chart-${index}`, key));
  const full = workspace([...charts, chart('hidden-1', 'absent-channel')]);
  assert.equal(full.charts.length, limit);
  const visible = charts.map(item => item.id);
  assert.deepEqual(addCheck(full, 'speed', context(visible)), {ok: false, reason: workspaceCopy.hiddenFull(limit)});
  const roomy = workspace(charts);
  assert.equal(addCheck(roomy, 'speed', context(visible)).ok, true);
  const atLimit = workspace([...charts, chart('chart-11', 'speed')]);
  assert.deepEqual(addCheck(atLimit, keys.find(key => !atLimit.charts.some(item => item.parameter === key)), context(atLimit.charts.map(item => item.id))),
    {ok: false, reason: workspaceCopy.limitReached(limit)});
  assert.deepEqual(hiddenCharts(full, visible).map(item => item.id), ['hidden-1']);
  const cleaned = removeHiddenCharts(full, visible);
  assert.equal(cleaned.message, 'Removed 1 hidden chart.');
  assert.equal(cleaned.workspace.charts.length, 11);
  assert.equal(workspaceCopy.hidden(1), '1 chart hidden: no values for these laps.');
});

test('a chart is visible when its channel, or the recorded steering angle for steer, has values', () => {
  const start = workspace([chart('speed', 'speed'), chart('hidden', 'absent-channel'), chart('steer', 'steer')]);
  assert.deepEqual(visibleChartIds(start, keys), ['speed', 'steer']);
  assert.deepEqual(visibleChartIds(start, ['speed', 'steer_angle']), ['speed', 'steer']);
  assert.deepEqual(visibleChartIds(start, []), []);
  assert.ok(local2024.rows.every(row => row.steer === 0));
  assert.deepEqual(visibleChartIds(start, recordedChannels(local2024.rows)), ['speed', 'steer']);
});

test('move swaps among visible charts and skips hidden ones', () => {
  const start = workspace([chart('a', 'speed'), chart('hidden', 'absent-channel'), chart('b', 'throttle'), chart('c', 'brake')]);
  const visible = ['a', 'b', 'c'];
  assert.equal(canMove(start, 'a', -1, visible), false);
  assert.equal(canMove(start, 'c', 1, visible), false);
  assert.equal(canMove(start, 'hidden', 1, visible), false);
  const moved = moveChart(start, 'a', 1, visible);
  assert.deepEqual(moved.charts.map(item => item.id), ['b', 'hidden', 'a', 'c']);
  assert.deepEqual(moveChart(moved, 'a', -1, visible).charts.map(item => item.id), ['a', 'hidden', 'b', 'c']);
  assert.equal(moveChart(start, 'a', -1, visible), start);
});

test('remove gives the next visible chart for focus', () => {
  const start = workspace([chart('a', 'speed'), chart('hidden', 'absent-channel'), chart('b', 'throttle')]);
  const result = removeChart(start, 'a', ['a', 'b'], 'f1');
  assert.equal(result.nextChartId, 'b');
  assert.equal(result.message, 'Removed Speed.');
  assert.equal(removeChart(start, 'b', ['a', 'b']).nextChartId, undefined);
  assert.equal(removeChart(start, 'absent', ['a']).workspace, start);
});

test('replace, collapse, presets and panels keep the v2 schema', () => {
  const start = workspace([chart('a', 'speed'), chart('b', 'throttle')]);
  assert.deepEqual(replaceChart(start, 'b', 'speed', context(['a', 'b'])), {ok: false, reason: 'Speed is already in another chart.'});
  const replaced = replaceChart(start, 'b', 'brake', context(['a', 'b']));
  assert.equal(replaced.message, 'The chart now shows Brake.');
  assert.deepEqual(replaced.workspace.charts.map(item => item.parameter), ['speed', 'brake']);
  assert.equal(toggleCollapsed(start, 'a').charts[0].collapsed, true);
  const preset = applyPreset(start, braking, ['speed', 'brake', 'steer_angle'], limit);
  assert.equal(preset.ok, true);
  assert.equal(preset.message, 'Replaced 2 charts.');
  assert.deepEqual(preset.workspace.charts.map(item => item.parameter), ['speed', 'brake', 'steer_angle']);
  assert.ok(preset.workspace.charts.every(item => chartIdPattern.test(item.id)));
  assert.ok(isValidWorkspace(preset.workspace, limit));
  assert.deepEqual(applyPreset(start, braking, keys, limit).workspace.charts.map(item => item.parameter), ['speed', 'brake', 'steer']);
  assert.deepEqual(applyPreset(start, braking, [], limit), {ok: false, reason: workspaceCopy.presetEmpty});
  assert.equal(applyPreset(workspace([]), braking, keys, limit).message, 'Opened Braking.');
  assert.deepEqual(setPanel(start, 'delta', false), {...start, showDelta: false});
  assert.deepEqual(setPanel(start, 'map', true), {...start, showMap: true});
  assert.equal(chartIdFor('steer_angle', ['preset-steer-angle']), 'preset-steer-angle-2');
  assert.equal(isValidWorkspace(workspace([chart('preset-steer_angle', 'steer_angle')]), limit), false);
});
