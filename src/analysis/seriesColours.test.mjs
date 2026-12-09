import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createF1Adapter} from '../../server/adapters.mjs';
import {normalizeSession} from '../telemetry/data.ts';
import {seriesDash, seriesPalette} from '../styles/series.ts';
import {
  assignSeriesColour, colourWarning, contrastRatio, nextSeriesColour, pruneSeriesColours, seriesCopy, seriesStyles,
} from './seriesColours.ts';

async function replaySession(year) {
  const adapter = createF1Adapter();
  const rows = [];
  const recording = await readFile(new URL(`../../tests/recordings/${year}.json`, import.meta.url), 'utf8');
  for (const line of recording.trim().split(/\r?\n/)) rows.push(...adapter(Buffer.from(JSON.parse(line).message.data)).rows);
  return normalizeSession({rows, name: `F1 ${year} capture`}, 'f1');
}

const lapIds = [...(await replaySession(2024)).laps, ...(await replaySession(2025)).laps].map(lap => lap.lapId);
const tokens = await readFile(new URL('../styles/_tokens.scss', import.meta.url), 'utf8');
const token = name => tokens.match(new RegExp(`"${name}":\\s*(#[0-9a-f]{6})`, 'i'))[1];

function selectInOrder(ids) {
  return ids.reduce((colours, id, index) => ({...colours, [id]: assignSeriesColour(colours, ids.slice(0, index))}), {});
}

test('the next lap gets the first palette colour that no selected lap uses', () => {
  assert.equal(nextSeriesColour([]), seriesPalette[0]);
  assert.equal(nextSeriesColour([seriesPalette[0]]), seriesPalette[1]);
  assert.equal(nextSeriesColour([seriesPalette[0], seriesPalette[2]]), seriesPalette[1]);
  assert.equal(nextSeriesColour([seriesPalette[1].toUpperCase()]), seriesPalette[0]);
  assert.equal(nextSeriesColour([...seriesPalette]), seriesPalette[0]);
  assert.equal(nextSeriesColour([...seriesPalette, seriesPalette[0]]), seriesPalette[1]);
  const [first, second, third] = lapIds;
  const colours = {[first]: seriesPalette[0], [second]: seriesPalette[1]};
  assert.equal(assignSeriesColour(colours, [first]), seriesPalette[1]);
  assert.equal(assignSeriesColour(colours, [second, third]), seriesPalette[0]);
});

test('pruning removes the colours of deselected laps', () => {
  const colours = selectInOrder(lapIds);
  const kept = lapIds.slice(2, 5);
  assert.deepEqual(pruneSeriesColours(colours, kept), Object.fromEntries(kept.map(id => [id, colours[id]])));
  assert.deepEqual(pruneSeriesColours(colours, []), {});
  assert.deepEqual(pruneSeriesColours({}, kept), {});
});

test('slots 5 to 8 use the long dash and slots 9 to 12 the dotted pattern', () => {
  assert.equal(seriesPalette.length * seriesDash.length, 12);
  assert.deepEqual([...seriesDash], ['', '8 4', '2 3']);
  assert.ok(lapIds.length > 4);
  const colours = selectInOrder(lapIds);
  const styles = seriesStyles(lapIds, colours, lapIds[0]);
  lapIds.forEach((id, index) => {
    assert.equal(styles[id].slot, index);
    assert.deepEqual({colour: styles[id].colour, dash: styles[id].dash}, {colour: seriesPalette[index % 4], dash: index < 4 ? '' : index < 8 ? '8 4' : '2 3'});
    assert.equal(styles[id].strokeWidth, index === 0 ? 3 : 2);
    assert.equal(styles[id].reference, index === 0);
  });
  const custom = seriesStyles(lapIds.slice(0, 2), {[lapIds[0]]: '#123456', [lapIds[1]]: '#123456'});
  assert.equal(custom[lapIds[0]].dash, '');
  assert.equal(custom[lapIds[1]].dash, '8 4');
  assert.equal(custom[lapIds[0]].slot, undefined);
});

test('contrast follows the spec 9.4 values on the plot background', () => {
  const inset = token('inset');
  const expected = ['5.75', '12.40', '6.39', '11.56'];
  seriesPalette.forEach((colour, index) => {
    assert.equal(contrastRatio(colour, inset).toFixed(2), expected[index]);
    assert.equal(colourWarning(colour, inset), undefined);
  });
  assert.equal(contrastRatio('#000000', '#ffffff'), 21);
  assert.equal(colourWarning(token('grid'), inset), seriesCopy.hardToSee);
  assert.equal(seriesCopy.hardToSee, 'This colour is hard to see on the chart background.');
  assert.equal(contrastRatio('not a colour', inset), undefined);
  assert.equal(colourWarning('not a colour', inset), undefined);
});
