// The page for makers says what the readers take: its examples are read by the real ones, and every right there is stands in the table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DOES, READS, readManifest } from '../desk/app-manifest.ts';
import { readPreset } from './preset-core.ts';

const page = readFileSync(new URL('../apps/README.md', import.meta.url), 'utf8');
const blocks = [...page.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1]!);
const base = { id: 'acme.one', version: '1.0.0', title: 'One', publisher: 'acme', bakery: '>=1.0.0', platforms: ['darwin'], windows: [{ id: 'main', page: 'index.html' }] };

test('the whole examples are taken by the readers', () => {
  assert.equal(blocks.length, 2);
  assert.equal(readPreset(blocks.find((b) => b.includes('"prompts"'))!).name, 'Calm desk');
  assert.equal(readManifest(blocks.find((b) => b.includes('"publisher"'))!).id, 'acme.weather');
});

test('each line of the table is taken as it stands, and no right is missing', () => {
  const table = page.slice(page.indexOf('## The primitives'), page.indexOf('**Not there yet:**')), seen = new Set<string>();
  for (const [, code] of table.matchAll(/`("[a-z]+": [^`]+)`/g)) {
    const part = JSON.parse(`{${code}}`) as Record<string, unknown>, key = Object.keys(part)[0]!; seen.add(key);
    const own = ['windows', 'widgets', 'actions', 'server'].includes(key);
    const net = key === 'secrets' ? { net: ['api.github.com'] } : {};
    readManifest(JSON.stringify(own ? { ...base, ...(key === 'actions' ? { rights: { storage: true } } : {}), ...part } : { ...base, rights: { ...net, ...part } }));
  }
  assert.deepEqual([...seen].sort(), ['actions', 'do', 'files', 'net', 'read', 'secrets', 'server', 'storage', 'typed', 'widgets', 'windows']);
  for (const w of [...READS, ...DOES]) assert.ok(table.includes(`"${w}"`) || table.includes(`\`${w}\``), w);
});
