import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import test from 'node:test';

const docs = new URL('./', import.meta.url);
const wiki = new URL('wiki/', docs);
const checked = [
  ['README.md', new URL('../README.md', docs)],
  ['docs/revamp/PRODUCT-SPEC.md', new URL('revamp/PRODUCT-SPEC.md', docs)],
  ...readdirSync(wiki).filter(name => name.endsWith('.md')).map(name => [`docs/wiki/${name}`, new URL(name, wiki)]),
];

const removedLabels = [
  'View live samples',
  'Load recorder sessions',
  'Local recorder',
  'Parquet - full game rate',
  'Manage sessions and export',
  'Remove unavailable charts',
  'Import options',
  'Export original Parquet',
  'Pause live samples',
  'Import recording',
  'Show timing details',
  'Compare with open session',
];

test('docs name no label that the redesigned interface removed', () => {
  assert.ok(checked.length > 3);
  for (const [name, url] of checked) {
    const text = readFileSync(url, 'utf8');
    for (const label of removedLabels) assert.ok(!text.includes(label), `${name} still names "${label}"`);
  }
});

test('docs name the reader formats that the import accepts', () => {
  const formats = readFileSync(new URL('Data-and-Units.md', wiki), 'utf8');
  for (const name of ['`.jsonl`', '`.csv.gz`', '`.rhc`', 'NDJSON', 'CSV']) assert.ok(formats.includes(name), name);
});
