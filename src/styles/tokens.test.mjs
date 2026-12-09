import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {seriesDash, seriesPalette} from './series.ts';

const source = await readFile(new URL('./_tokens.scss', import.meta.url), 'utf8');

function mapBody(name) {
  const match = source.match(new RegExp(`^\\$${name}:\\s*\\(\\n([\\s\\S]*?)\\n\\);`, 'm'));
  assert.ok(match, `map $${name} is missing`);
  return match[1];
}

function colourMap(name) {
  const entries = [...mapBody(name).matchAll(/^\s*"([a-z0-9-]+)":\s*(#[0-9a-f]{6}),$/gim)];
  return Object.fromEntries(entries.map(([, key, value]) => [key, value.toLowerCase()]));
}

function luminance(hex) {
  const [red, green, blue] = [1, 3, 5]
    .map(index => parseInt(hex.slice(index, index + 2), 16) / 255)
    .map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first, second) {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

const colours = colourMap('colors');
const series = colourMap('series');
const colour = name => {
  const value = colours[name] ?? series[name];
  assert.ok(value, `token ${name} is missing`);
  return value;
};

test('colour roles hold the spec 9.1 values', () => {
  assert.deepEqual(colours, {
    'bg': '#0b0f14', 'surface': '#121922', 'raised': '#1a2430', 'inset': '#0e141b', 'selected': '#223044',
    'border': '#2c3a49', 'control': '#6f8399', 'control-hover': '#8a9db2', 'text': '#e7edf4',
    'text-muted': '#a0adbc', 'text-faint': '#8494a3', 'on-primary': '#0b0f14', 'primary-hover': '#ffffff',
    'primary-pressed': '#c9d3de', 'ok': '#5fcf8e', 'warn': '#f2b85b', 'danger': '#ff8a7a', 'rec': '#ff5f6d',
    'ok-fill': '#10261b', 'warn-fill': '#2a2112', 'danger-fill': '#2c1614', 'rec-fill': '#2b1318',
    'grid': '#243140', 'range': '#24364d', 'cursor': '#e7edf4',
  });
});

test('series.ts equals the --rh-series values in _tokens.scss', () => {
  assert.deepEqual([...seriesPalette], ['series-1', 'series-2', 'series-3', 'series-4'].map(colour));
  assert.equal(Object.keys(series).length, seriesPalette.length);
  assert.ok(seriesPalette.every(value => /^#[0-9a-f]{6}$/.test(value)));
  const dash = source.match(/^\$series-dash:\s*\(([^)]*)\);/m);
  assert.ok(dash, 'list $series-dash is missing');
  assert.deepEqual([...seriesDash], [...dash[1].matchAll(/"([^"]*)"/g)].map(([, value]) => value));
});

test('the contrast formula follows WCAG 2.x', () => {
  assert.equal(contrast('#000000', '#ffffff'), 21);
  assert.equal(contrast('#777777', '#777777'), 1);
  assert.equal(contrast('#e7edf4', '#0b0f14').toFixed(2), '16.31');
});

const surfaces = ['bg', 'surface', 'raised', 'inset', 'selected'];

const textPairs = [
  ...['text', 'text-muted', 'ok', 'warn', 'danger', 'rec'].flatMap(text => surfaces.map(surface => [text, surface])),
  ...['bg', 'surface', 'raised', 'inset'].map(surface => ['text-faint', surface]),
  ...['text', 'primary-hover', 'primary-pressed'].map(fill => ['on-primary', fill]),
  ...['ok', 'warn', 'danger', 'rec'].flatMap(status => [[status, `${status}-fill`], ['text', `${status}-fill`]]),
];

test('every text pair in spec 9.2 reaches 4.5:1', () => {
  for (const [text, surface] of textPairs) {
    const ratio = contrast(colour(text), colour(surface));
    assert.ok(ratio >= 4.5, `${text} on ${surface} is ${ratio.toFixed(2)}:1`);
  }
});

const nonTextPairs = [
  ...surfaces.map(surface => ['control', surface]),
  ['control-hover', 'surface'],
  ...surfaces.map(surface => ['text', surface]),
  ...surfaces.map(surface => ['cursor', surface]),
  ...['ok', 'warn', 'danger', 'rec'].map(status => [status, 'surface']),
  ...['series-1', 'series-2', 'series-3', 'series-4'].map(line => [line, 'inset']),
];

test('every non-text pair in spec 9.3 reaches 3:1', () => {
  for (const [mark, surface] of nonTextPairs) {
    const ratio = contrast(colour(mark), colour(surface));
    assert.ok(ratio >= 3, `${mark} on ${surface} is ${ratio.toFixed(2)}:1`);
  }
});

test('hover changes the control border visibly', () => {
  assert.ok(contrast(colour('control-hover'), colour('control')) >= 1.4);
});
