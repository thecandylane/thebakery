// node --test desk/pack.check.ts: the one file of an app or a preset. What goes in comes out; a hostile one is refused whole and writes nothing.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { gather, MOST, readPack, unpack, writePack } from './pack.ts';

const file = (files: unknown, more: object = {}) => JSON.stringify({ bakery: 1, kind: 'app', files, ...more }), one = (path: unknown, more: object = { text: 'x' }) => file([{ path, ...more }]);
const tmp = async (go: (d: string) => Promise<void>) => { const d = mkdtempSync(join(tmpdir(), 'pack-')); try { await go(d); } finally { rmSync(d, { recursive: true, force: true }); } };

test('a folder goes in and the same files come out, words and bytes; hidden ones stay out', () => tmp(async (d) => {
  const a = join(d, 'a'), bytes = Buffer.from([0, 255, 254, 10, 128]); mkdirSync(join(a, 'img'), { recursive: true });
  writeFileSync(join(a, 'index.html'), '<p>grüß 😀'); writeFileSync(join(a, 'img', 'x.png'), bytes); writeFileSync(join(a, '.env'), 'HIDDEN=1'); mkdirSync(join(a, '.git')); writeFileSync(join(a, '.git', 'config'), 'x');
  const raw = writePack('app', await gather(a)); assert.ok(!raw.includes('HIDDEN')); await unpack(readPack(raw, 'app').files, join(d, 'b'));
  assert.equal(readFileSync(join(d, 'b', 'index.html'), 'utf8'), '<p>grüß 😀'); assert.deepEqual(readFileSync(join(d, 'b', 'img', 'x.png')), bytes); assert.ok(!existsSync(join(d, 'b', '.env')) && !existsSync(join(d, 'b', '.git')));
  await assert.rejects(unpack(readPack(raw).files, join(d, 'b')), /EEXIST/, 'never over a file that is there');
}));
test('no path leads out, none is hidden, none is there twice, and none is a file and a folder', () => {
  assert.equal(readPack(one('a/b c.txt')).files.size, 1, 'the control');
  for (const p of ['../x', 'a/../../x', '/etc/x', 'a//b', './x', '.env', 'a/.git/config', 'a\\..\\x', 'C:\\x', 'a\0b', 'a\nb', 'x.', 'x ', 'nul', 'aux.txt', '', 'a/', '~/x', 'x'.repeat(201), 'a/b/c/d/e/f/g/h/i', 7, null, ['a']]) assert.throws(() => readPack(one(p)), /no path inside/, JSON.stringify(p));
  assert.throws(() => readPack(file([{ path: 'A.html', text: '' }, { path: 'a.html', text: '' }])), /twice/);
  assert.throws(() => readPack(file([{ path: 'a/b', text: '' }, { path: 'A', text: '' }])), /a file and a folder/);
});
test('a word that is not known, too many, too big, a link or no content is refused', () => {
  const x = [{ path: 'a', text: 'x' }];
  for (const [raw, why] of [['', /not a \.bakery/], ['[]', /not a \.bakery/], ['null', /not a \.bakery/], [file([]), /empty/], [file(x, { grants: ['net'] }), /"grants" is not known/], [one('a', { text: 'x', link: '/etc/hosts' }), /"link" is not known/], [one('a', { text: 'x', mode: 511 }), /"mode"/],
    [one('a', {}), /no content/], [one('a', { text: 'x', b64: '' }), /no content/], [one('a', { b64: '%%%%' }), /not readable/], [file(x, { bakery: 2 }), /newer/], [file(x, { kind: 'mod' }), /not a \.bakery/],
    [file(Array.from({ length: MOST.app.files + 1 }, (_, i) => ({ path: `f${i}`, text: '' }))), /More than 200/], [file([1, 2].map((i) => ({ path: `f${i}`, text: 'x'.repeat(6e6) }))), /More than 10 MB/]] as const) assert.throws(() => readPack(raw), why);
  assert.throws(() => readPack(file(x, { kind: 'preset' }), 'app'), /is a preset/);
});
test('a link in the folder, or a path of this machine in a file, is not handed on', () => tmp(async (d) => {
  writeFileSync(join(d, 'index.html'), 'src="/home/somebody/x"'); await assert.rejects(gather(d, ['/home/somebody']), /index\.html holds a path/); writeFileSync(join(d, 'index.html'), 'fine'); await gather(d, ['/home/somebody']);
  symlinkSync('/etc/hosts', join(d, 'hosts')); await assert.rejects(gather(d), /link/);
}));
