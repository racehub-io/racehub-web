import assert from 'node:assert/strict';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import test from 'node:test';
import {helpTopicIds} from '../../../app/routes.ts';
import {importHeadBytes, planImport} from '../../../library/importChecks.ts';
import dataUnits from './data-units.ts';
import {filesTopic} from './files.ts';
import {getStartedTopic} from './get-started.ts';
import {keyboardTopic} from './keyboard.ts';
import liveStatus from './live-status.ts';
import {sourcesTopic} from './sources.ts';
import {troubleshootingTopic} from './troubleshooting.ts';

const root = new URL('../../../../', import.meta.url);
const topicsDir = new URL('./', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const topicSource = id => readFileSync(new URL(`${id}.ts`, topicsDir), 'utf8');
const sources = Object.fromEntries(helpTopicIds.map(id => [id, topicSource(id)]));
const allSources = [...Object.values(sources), readFileSync(new URL('licenceTexts.ts', topicsDir), 'utf8')];
const blockKinds = new Set(['paragraph', 'list', 'table', 'links', 'preformatted', 'shortcut-settings']);

const builds = [false, true];
const topicsFor = pagesBuild => [
  getStartedTopic(pagesBuild), sourcesTopic(pagesBuild), filesTopic(pagesBuild), dataUnits,
  liveStatus, keyboardTopic(pagesBuild), troubleshootingTopic(pagesBuild),
];

function blockTexts(block) {
  switch (block.kind) {
    case 'paragraph': return [block.text];
    case 'list': return block.items;
    case 'table': return [block.caption, ...block.head, ...block.rows.flat()];
    case 'links': return block.items.flatMap(item => [item.label, item.href]);
    case 'preformatted': return [block.label, block.text];
    default: return [];
  }
}

const topicTexts = topic => [topic.title, topic.summary, ...topic.blocks.flatMap(blockTexts)];

test('each help topic ID has one topic file and no other topic file exists', () => {
  const files = readdirSync(topicsDir).filter(name => name.endsWith('.ts') && name !== 'licenceTexts.ts').sort();
  assert.deepEqual(files, helpTopicIds.map(id => `${id}.ts`).sort());
  for (const id of helpTopicIds) {
    assert.match(sources[id], new RegExp(`id: "${id}"`));
    assert.match(sources[id], /export default topic;/);
  }
});

test('topic titles match the titles in the help frame', () => {
  const registry = read('src/components/Help/helpRegistry.ts');
  for (const id of helpTopicIds) {
    const title = new RegExp(`"${id}": "([^"]+)"`).exec(registry)?.[1];
    assert.ok(title, id);
    assert.match(sources[id], new RegExp(`title: "${title}"`));
  }
});

test('topics use only the block kinds of the help renderer, with complete tables and links', () => {
  for (const pagesBuild of builds) {
    for (const topic of topicsFor(pagesBuild)) {
      assert.ok(topic.blocks.length > 0, topic.id);
      for (const block of topic.blocks) {
        assert.ok(blockKinds.has(block.kind), `${topic.id}: ${block.kind}`);
        if (block.kind === 'table') block.rows.forEach(row => assert.equal(row.length, block.head.length, `${topic.id}: ${block.caption}`));
        if (block.kind === 'links') block.items.forEach(item => assert.match(item.href, /^(?:https:\/\/github\.com\/racehub-io\/|\/)/, item.href));
      }
      for (const text of topicTexts(topic)) assert.ok(typeof text === 'string' && text.trim().length > 0, topic.id);
    }
  }
});

test('topic copy has no long dash and no claims that the project does not have', () => {
  for (const source of allSources) {
    assert.doesNotMatch(source, /[–—]/);
    assert.doesNotMatch(source, /certif|guarantee|validated for|proven (?:performance|faster)|lossless|faster than/i);
  }
});

test('no topic says public domain without the scope of the dedication', () => {
  for (const source of allSources) {
    if (/public domain/i.test(source)) assert.match(source, /only rights/);
  }
});

test('every repository path in a topic link exists in this repository', () => {
  const paths = allSources.flatMap(source => [...source.matchAll(/repoFileUrl\("([^"]+)"\)/g)].map(match => match[1]));
  assert.ok(paths.length > 0);
  for (const path of paths) assert.ok(existsSync(new URL(path, root)), path);
});

test('About quotes the CC0 scope and the separate rights exactly from LICENSING.md', () => {
  const licensing = read('LICENSING.md');
  const quoted = [
    'RaceHub applies CC0 1.0 Universal to the copyright and related rights it owns in its original source contributions to this repository.',
    'This dedication grants only rights that RaceHub owns.',
    'It does not grant trademark or patent rights.',
    'Dependencies, SDKs, copied third-party code, artwork, logos, recordings, and data retain their own terms.',
    'All third-party libraries, flag artwork, logos, and interface graphics retain their existing rights.',
  ];
  for (const sentence of quoted) {
    assert.ok(licensing.includes(sentence), sentence);
    assert.ok(sources.about.includes(`"${sentence}"`), sentence);
  }
  assert.ok(sources.about.includes('"Dependency licences: not yet generated."'));
  assert.match(sources.about, /appVersion/);
  assert.match(sources.about, /sourceRef/);
  assert.match(sources.about, /moduleLinks\.map/);
  assert.match(sources.about, /licensingText/);
  assert.match(sources.about, /thirdPartyNoticesText/);
});

test('About bundles LICENSING.md and THIRD-PARTY-NOTICES.txt as raw text', () => {
  const texts = readFileSync(new URL('licenceTexts.ts', topicsDir), 'utf8');
  const imports = [...texts.matchAll(/from "([^"]+)\?raw"/g)].map(match => new URL(match[1], topicsDir));
  assert.deepEqual(imports.map(url => url.pathname.split('/').pop()).sort(), ['LICENSING.md', 'THIRD-PARTY-NOTICES.txt']);
  imports.forEach(url => assert.ok(existsSync(url), url.pathname));
});

test('the Pages build gets the hosted text and no Live steps', () => {
  const pages = topicTexts(getStartedTopic(true)).join('\n');
  assert.match(pages, /This hosted version analyses files\. It cannot receive UDP or record\. Use the local app to record\./);
  assert.doesNotMatch(pages, /Open Live|Start recording|Stop and save/);
  for (const topic of topicsFor(true).filter(item => !item.localOnly)) {
    const text = topicTexts(topic).join('\n');
    assert.doesNotMatch(text, /\bin Live\b|Open Live|Go to Live|\/live\b|g then l|Start recording|Stop and save/, topic.id);
    if (topic.id !== 'sources') assert.doesNotMatch(text, /live preview/i, topic.id);
  }
  assert.equal(liveStatus.localOnly, true);
  const local = topicTexts(getStartedTopic(false)).join('\n');
  assert.match(local, /npm start/);
  assert.match(local, /Start recording/);
  assert.match(local, /Stop and save/);
});

test('Sources keeps the acceptance state of each source and engine', () => {
  const text = topicTexts(sourcesTopic(false)).join('\n');
  assert.match(text, /Native capture accepts F1 24 packets only\./);
  assert.match(text, /Replay checked with recorded F1 24 and F1 25 packets\. Continuous live-game checks are open\./);
  assert.equal(text.match(/Windows only\. Live acceptance is open\./g)?.length, 2);
  assert.match(text, /racehub-iracing-udp/);
  assert.match(text, /rfactor2-udp-broadcaster/);
});

test('Files names every reader format and the multipart Parquet rules', () => {
  const text = topicTexts(filesTopic(false)).join('\n');
  for (const name of ['.json', '.ndjson', '.jsonl', '.csv', '.csv.gz', '.gz', '.rhc', '.parquet', '.pq']) assert.ok(text.includes(name), name);
  assert.match(text, /Select every part of one recording in the same import\./);
  assert.match(text, /It never deletes recorder files on disk\./);
  assert.doesNotMatch(topicTexts(filesTopic(true)).join('\n'), /On recorder disk|Add from recorder/);
});

test('Live status keeps the timing and monitoring limits', () => {
  const text = topicTexts(liveStatus).join('\n');
  assert.match(text, /They are not network latency\./);
  assert.match(text, /Measurement age is unknown for sampled rows\./);
  assert.match(text, /Decoded values appear after you start recording\./);
  assert.match(text, /The recorder accepts 8 live connections\./);
  assert.equal(liveStatus.blocks.find(block => block.kind === 'table')?.rows.length, 6);
});

test('Keyboard holds the shortcut setting in both builds', () => {
  for (const pagesBuild of builds) assert.ok(keyboardTopic(pagesBuild).blocks.some(block => block.kind === 'shortcut-settings'));
});

const number = (source, pattern) => {
  const match = pattern.exec(source);
  assert.ok(match, String(pattern));
  return Number(match[1].replaceAll('_', ''));
};
const mib = (source, name) => `${number(source, new RegExp(`${name} = (\\d+) \\* 1024 \\* 1024;`))} MiB`;
const count = value => value.toLocaleString('en-US');

test('Help states the reader and recorder limits that the code uses', () => {
  const data = read('src/telemetry/data.ts');
  const parquet = read('src/telemetry/parquet.ts');
  const native = read('server/native.mjs');
  const server = read('server/index.mjs');
  const rows = Object.fromEntries(filesTopic(false).blocks.find(block => block.kind === 'table' && block.caption === 'Limits').rows);
  assert.equal(rows['JSON, NDJSON or CSV file'], `${mib(data, 'MAX_FILE_BYTES')}, also after gzip expansion`);
  assert.equal(rows['Rows in one text import'], count(number(data, /MAX_ROWS = ([\d_]+);/)));
  assert.equal(rows['Parquet parts in one import'], `1 to ${count(number(parquet, /input\.sources\.length > ([\d_]+)\)/))}`);
  assert.equal(rows['Parquet parts in one recorder recording'], count(number(native, /value\.parts\.length > (\d+)/)));
  const selected = `${count(number(parquet, /MAX_SELECTED_ROWS = ([\d_]+);/))} rows and ${mib(parquet, 'MAX_SELECTED_BYTES')}`;
  assert.equal(rows['One selected Parquet view'], selected);
  assert.equal(rows['One Parquet row group'], `${count(number(parquet, /MAX_BATCH_ROWS = ([\d_]+);/))} rows and ${mib(parquet, 'MAX_BATCH_BYTES')} for the columns read`);
  assert.equal(rows['Lap segments in one recording'], count(number(parquet, /MAX_INDEX_LAPS = ([\d_]+);/)));
  assert.equal(rows['Driver identities in one Parquet recording'], count(number(parquet, /participants\.size >= (\d+)\)/)));
  const fewerLaps = troubleshootingTopic(true).blocks[0].rows.find(row => row[0] === 'Select fewer laps')[1];
  assert.ok(fewerLaps.includes(`at most ${selected}.`), fewerLaps);
  const sampled = sourcesTopic(false).blocks.find(block => block.kind === 'table' && block.caption === 'Engines').rows.find(row => row[0] === 'Sampled JSON')[1];
  const hz = /minSampleHz: (\d+), maxSampleHz: (\d+), defaultSampleHz: (\d+)/.exec(server);
  assert.ok(hz);
  const maxRows = number(server, /integer\(env\.RACEHUB_MAX_ROWS, (\d+),/);
  const maxBytes = number(server, /integer\(env\.RACEHUB_MAX_BYTES, (\d+) \* 1024 \* 1024,/);
  assert.ok(sampled.includes(`${hz[1]} to ${hz[2]} rows per second per driver. The default is ${hz[3]}.`), sampled);
  assert.ok(sampled.includes(`By default it stops at ${count(maxRows)} rows or ${maxBytes} MiB.`), sampled);
  const connections = number(server, /clients\.size >= (\d+)\) throw httpError\(429/);
  for (const topic of [liveStatus, troubleshootingTopic(false)]) {
    assert.ok(topicTexts(topic).join('\n').includes(`The recorder accepts ${connections} live connections.`), topic.id);
  }
});

test('Troubleshooting names the actions that the app shows', () => {
  const rows = Object.fromEntries(troubleshootingTopic(false).blocks[0].rows);
  const pagesRows = Object.fromEntries(troubleshootingTopic(true).blocks[0].rows);
  const raw = readFileSync(new URL('tests/recordings/2024.json', root)).subarray(0, importHeadBytes);
  const importMessage = pagesBuild => planImport([{name: '2024.json', size: raw.byteLength, head: new Uint8Array(raw)}], pagesBuild)
    .issues[0].text.replace(/^2024\.json: This file holds raw F1 UDP packets \(format 2024\)\. /, '');
  assert.equal(rows['This file holds raw F1 UDP packets'], importMessage(false));
  assert.equal(pagesRows['This file holds raw F1 UDP packets'], importMessage(true));
  assert.doesNotMatch(pagesRows['This file holds raw F1 UDP packets'], /\bin Live\b|local recorder/);
  const removeLabel = /remove: "([^"]+)"/.exec(read('src/components/Canvas/Explorer/sessionCopy.ts'))?.[1];
  assert.ok(removeLabel);
  assert.ok(rows['Browser storage is full'].includes(`Remove it with ${removeLabel} in Sessions.`));
});
