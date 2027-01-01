import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boardApply, boardPatch } from '../client/phone-state.ts';
import { phonePicture } from './phone-picture.ts';
import { png } from './icon.ts';
import { phoneBundle } from './phone-bundle.ts';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('state changes include only changed rows and the new ordering', () => {
  const same = { id: 'a', title: 'A' }, before = { shell: 'one', agents: [same, { id: 'b', title: 'B' }], projects: [], machines: [], retired: true };
  const changed = { id: 'c', title: 'C' }, after = { shell: 'two', agents: [changed, same], projects: [], machines: [] };
  assert.deepEqual(boardPatch(before, after), { set: { shell: 'two' }, unset: ['retired'], rows: { agents: { changed: [changed], order: ['c', 'a'] } } });
  assert.deepEqual(boardApply(before, boardPatch(before, after)), after, 'the phone has what the desk has');
});

const large = { type: 'image/png', data: png(1000) }, small = { type: 'image/png', data: png(180) };
test('a large picture fits the phone and a small one is left alone', { skip: process.platform !== 'darwin' }, async (t) => {
  assert.equal(await phonePicture(small, 780), small);
  const scaled = await phonePicture(large, 780);
  if (scaled === large && process.env.BAKERY_FENCE) { t.skip('sips cannot scale inside this fence: only the scaling is not checked'); return; }
  assert.equal(scaled.data.readUInt32BE(16), 780);
  assert.equal(scaled.data.readUInt32BE(20), 780);
});

test('a picture that cannot be made smaller goes as it was', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'phone-sips-'));
  const tool = (name: string, text: string) => { const f = join(dir, name); writeFileSync(f, `#!/bin/sh\n${text}\n`, { mode: 0o755 }); return f; };
  try {
    const wide = 'if [ "$1" = -g ]; then echo "  pixelWidth: 1000"; exit 0; fi\n';
    assert.equal(await phonePicture(large, 780, join(dir, 'none')), large, 'no converter here');
    assert.equal(await phonePicture(large, 780, tool('no-width', 'echo nothing')), large, 'no width');
    assert.equal(await phonePicture(large, 780, tool('fails', `${wide}exit 13`)), large, 'it fails');
    assert.equal(await phonePicture(large, 780, tool('silent', `${wide}exit 0`)), large, 'it makes no file');
    assert.equal(await phonePicture(large, 780, tool('empty', `${wide}for last; do :; done; : > "$last"`)), large, 'it makes an empty one');
    assert.equal((await phonePicture(large, 780, tool('works', `${wide}for last; do :; done; printf small > "$last"`))).data.toString(), 'small', 'and one that works is used');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the page is built beside the server: one build at a time, with a time limit, and one that failed waits for a change', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'phone-bundle-')), root = join(dir, 'client'), ran = join(dir, 'ran'), says = join(dir, 'says');
  const runs = () => { try { return readFileSync(ran, 'utf8').length; } catch { return 0; } }, touch = (t: string) => writeFileSync(join(root, 'phone-boot.ts'), t);
  try {
    cpSync(join(import.meta.dirname, '../client'), root, { recursive: true });
    const bun = join(dir, 'bun'); writeFileSync(bun, `#!/bin/sh\nprintf x >> '${ran}'\n. '${says}'\n`, { mode: 0o755 });
    writeFileSync(says, 'exit 1');
    const b = phoneBundle(root, bun, 5000);
    assert.equal(b.version(), '', 'nobody waits for it'); await assert.rejects(b.ready(), /did not build/); assert.equal(runs(), 1);
    for (let i = 0; i < 3; i++) { assert.equal(b.version(), ''); await assert.rejects(b.ready(), /did not build/); } assert.equal(runs(), 1, 'not tried again');
    writeFileSync(says, `sleep 0.4; for a; do case "$a" in --metafile=*) meta="\${a#*=}";; esac; [ "$last" = --outdir ] && out="$a"; last="$a"; done; mkdir -p "$out"; echo "let one" > "$out/phone-boot-aaaaaaaa.js"; echo '{"outputs":{"./phone-boot-aaaaaaaa.js":{"entryPoint":"phone-boot.ts","imports":[]}}}' > "$meta"`); touch('1;');
    let ticks = 0; const beat = setInterval(() => { ticks++; }, 20);
    await Promise.all([b.ready(), b.ready(), b.build()]); clearInterval(beat);
    const one = b.version(); assert.match(one, /^[a-f0-9]{20}$/); assert.equal(runs(), 2, 'one at a time'); assert.ok(ticks > 5, `the server goes on meanwhile: ${ticks}`);
    writeFileSync(says, 'exec sleep 30'); touch('12;'); const at = Date.now(); await b.build(); assert.ok(Date.now() - at < 20000, 'a build that hangs is ended'); await b.ready(); assert.equal(b.version(), one, 'the last good page stays'); assert.equal(runs(), 3);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('an open page finds its own later chunks after a rebuild, a name never changes what is in it, and nothing is left in the temporary folder', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'phone-bundle-')), root = join(dir, 'client'), tmp = join(dir, 'tmp'), was = process.env.TMPDIR; mkdirSync(tmp);
  const s = createServer((q, r) => { void b.serve(q, r, q.url!).then((ok) => { if (!ok) { r.writeHead(404); r.end(); } }); }); let b: ReturnType<typeof phoneBundle>;
  try {
    cpSync(join(import.meta.dirname, '../client'), root, { recursive: true }); process.env.TMPDIR = tmp; b = phoneBundle(root);
    await new Promise<void>((r) => s.listen(0, '127.0.0.1', r)); const get = async (path: string) => { const r = await fetch(`http://127.0.0.1:${(s.address() as AddressInfo).port}${path}`); return r.ok ? await r.text() : ''; };
    const seen = new Map<string, string>(), versions: string[][] = [];
    for (let i = 0; i < 6; i++) {
      // a deep module of the first load changes, then one of a later chunk only
      if (i) writeFileSync(join(root, i % 2 ? 'el.ts' : 'trash-view.ts'), `${readFileSync(join(root, i % 2 ? 'el.ts' : 'trash-view.ts'), 'utf8')}\n(globalThis as any).made${i} = ${i};\n`);
      const { files } = await b.made(), parts = files.filter(([, , keep]) => keep);
      for (const [path, a] of parts) { assert.equal(seen.get(path) ?? a.body.toString(), a.body.toString(), `${path} is what it was`); seen.set(path, a.body.toString()); }
      versions.push(parts.map(([path]) => path)); assert.ok(i === 0 || versions[i]!.join() !== versions[i - 1]!.join(), 'another page');
    }
    for (const [i, v] of versions.entries()) for (const path of v) { const kept = versions.slice(-4).some((l) => l.includes(path)); assert.equal(await get(path), kept ? seen.get(path) : '', `version ${i}: ${path}`); }
    assert.deepEqual(readdirSync(tmp), []);
    writeFileSync(join(root, 'phone-boot.ts'), 'const = nothing;;'); await b.build(); assert.deepEqual(readdirSync(tmp), [], 'nor by a build that failed');
  } finally { if (was === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = was; s.close(); s.closeAllConnections(); rmSync(dir, { recursive: true, force: true }); }
});

test('a changed file makes a new page, and one that does not build leaves the last good page', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'phone-bundle-'));
  try {
    cpSync(join(import.meta.dirname, '../client'), dir, { recursive: true });
    const b = phoneBundle(dir); await b.ready(); const one = b.version(); assert.match(one, /^[a-f0-9]{20}$/); await b.build(); assert.equal(b.version(), one);
    writeFileSync(join(dir, 'phone-boot.ts'), "globalThis.other = 1;"); await b.build(); const two = b.version(); assert.notEqual(two, one);
    writeFileSync(join(dir, 'phone-boot.ts'), 'const = nothing;;'); await b.build(); assert.equal(b.version(), two);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
