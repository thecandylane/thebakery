// What a file is by its bytes, which part of it goes out, and which files never do: node --test desk/media.check.ts
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { linkSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { bytesMedia, giveMedia, givePage, openMedia, rangeOf } from './media.ts';
import { heard } from './phone-door.ts';
import { kindOf, pictureKind } from './picture-kind.ts';

const b = (...parts: (string | number[])[]) => Buffer.concat([...parts.map((p) => (typeof p === 'string' ? Buffer.from(p, 'latin1') : Buffer.from(p))), Buffer.alloc(64)]);
const KINDS: [string, Buffer][] = [
  ['audio/mpeg', b('ID3', [4, 0])], ['audio/mpeg', b([0xff, 0xfb, 0x90, 0x64])], ['audio/mpeg', b([0xff, 0xf3, 0x44, 0xc4])], ['audio/wav', b('RIFF', [1, 0, 0, 0], 'WAVEfmt ')],
  ['audio/mp4', b([0, 0, 0, 28], 'ftypM4A ')], ['video/mp4', b([0, 0, 0, 28], 'ftypisom')], ['video/mp4', b([0, 0, 0, 28], 'ftypmp42')], ['audio/ogg', b('OggS', [0, 2], 'OpusHead')], ['video/ogg', b('OggS', [0, 2], '\x80theora')],
  ['audio/flac', b('fLaC')], ['video/webm', b([0x1a, 0x45, 0xdf, 0xa3], '\x42\x82\x84webm', 'V_VP9 A_OPUS')], ['audio/webm', b([0x1a, 0x45, 0xdf, 0xa3], '\x42\x82\x84webm', 'A_OPUS')], ['application/pdf', b('%PDF-1.7')],
  ['image/png', b('\x89PNG\r\n')], ['image/jpeg', b([0xff, 0xd8, 0xff, 0xe0])], ['image/gif', b('GIF89a')], ['image/webp', b('RIFF', [1, 0, 0, 0], 'WEBP')], ['image/svg+xml', Buffer.from('<?xml version="1.0"?><svg xmlns="x"></svg>')],
];
test('a file is what its first bytes say', () => {
  for (const [type, data] of KINDS) { assert.equal(kindOf(data), type); assert.equal(pictureKind(data), type.startsWith('image/') ? type : '', 'only pictures are pictures'); }
  for (const no of [b('<!doctype html><script>'), b('hello'), b([0xff, 0xfe, 0x41, 0]), b([0xff, 0xf1, 0x50, 0x80]), b([0xff, 0xfb, 0xf0, 0]), b([0, 0, 0, 28], 'ftypavif'), b('RIFF', [1, 0, 0, 0], 'AVI '), b([0x1a, 0x45, 0xdf, 0xa3], 'matroska'), b(' %PDF-1.7'), Buffer.alloc(0), Buffer.from('ID')]) assert.equal(kindOf(no), '', no.toString('latin1', 0, 12));
  assert.equal(heard(200, KINDS[0]![1], true).status, 502, 'the way for pictures lets no sound through');
});

test('a range is what the rules of HTTP make of it', () => {
  const r = (h: string | undefined) => rangeOf(h, 100);
  assert.deepEqual(r('bytes=0-0'), { from: 0, to: 0 }); assert.deepEqual(r('bytes=10-'), { from: 10, to: 99 }); assert.deepEqual(r('bytes=90-500'), { from: 90, to: 99 }); assert.deepEqual(r('bytes=-5'), { from: 95, to: 99 }); assert.deepEqual(r('bytes=-500'), { from: 0, to: 99 });
  for (const no of ['bytes=100-', 'bytes=999-1000', 'bytes=-0']) assert.equal(r(no), 'no', no);
  for (const all of [undefined, '', 'bytes=', 'bytes=-', 'bytes=5-2', 'bytes=0-1,4-5', 'items=0-1', 'bytes=a-b', 'bytes=-1-5', 'bytes=0x1-5', 'bytes=1e1-', `bytes=${'9'.repeat(40)}-`]) assert.equal(r(all), null, String(all));
  assert.equal(rangeOf('bytes=0-', 0), 'no'); assert.equal(rangeOf('bytes=-5', 0), 'no');
});

const place = () => { const top = mkdtempSync(join(tmpdir(), 'media-')), root = join(top, 'space'); mkdirSync(join(root, 'in'), { recursive: true }); return { top, root, end: () => rmSync(top, { recursive: true, force: true }) }; };
const SONG = Buffer.concat([KINDS[0]![1], Buffer.from(Array.from({ length: 700000 }, (_, i) => i % 251))]);
type Said = { status: number; headers: Record<string, any>; body: Buffer; cut: boolean };
// a server with one file, and what it says to a request
async function served(give: Parameters<typeof createServer>[1], ask: (go: (headers?: Record<string, string>) => Promise<Said>, port: number) => Promise<void>) {
  const s = createServer(give); await new Promise<void>((r) => s.listen(0, '127.0.0.1', r)); const port = (s.address() as AddressInfo).port;
  const go = (headers: Record<string, string> = {}) => new Promise<Said>((done, no) => { const q = request({ host: '127.0.0.1', port, headers, agent: false }, (m) => { const l: Buffer[] = []; m.on('data', (c) => l.push(c)); m.on('error', () => { /* cut */ }); m.on('close', () => done({ status: m.statusCode!, headers: m.headers, body: Buffer.concat(l), cut: !m.complete })); }); q.on('error', no); q.end(); });
  try { await ask(go, port); } finally { s.close(); s.closeAllConnections(); }
}

test('only a plain file of a known kind inside the folders is opened', async () => {
  const x = place(), open = async (p: string, any = false) => { const m = await openMedia(p, [x.root], any); await m?.file?.close(); return m?.type ?? null; };
  try {
    writeFileSync(join(x.top, 'secret.mp3'), SONG); writeFileSync(join(x.root, 'in/a.mp3'), SONG); writeFileSync(join(x.root, 'page.mp3'), '<html>'); mkdirSync(join(x.root, 'dir.mp3')); mkdirSync(`${x.root}-other`); writeFileSync(join(`${x.root}-other`, 'b.mp3'), SONG);
    symlinkSync(join(x.top, 'secret.mp3'), join(x.root, 'out.mp3')); symlinkSync(x.top, join(x.root, 'up')); symlinkSync(join(x.root, 'in/a.mp3'), join(x.root, 'same.mp3')); execFileSync('/usr/bin/mkfifo', [join(x.root, 'pipe.mp3')]);
    assert.equal(await open(join(x.root, 'in/a.mp3')), 'audio/mpeg'); assert.equal(await open(join(x.root, 'same.mp3')), 'audio/mpeg', 'a link that stays inside is fine');
    for (const no of ['out.mp3', 'up/secret.mp3', '../secret.mp3', 'in/../../secret.mp3', '../space-other/b.mp3', 'page.mp3', 'dir.mp3', 'pipe.mp3', 'none.mp3', '', '.']) assert.equal(await open(join(x.root, no)), null, no);
    assert.equal(await open(join(x.root, 'page.mp3'), true), '', 'any: it is given with no type'); assert.equal(await open(join(x.root, 'pipe.mp3'), true), null);
    assert.equal(await openMedia(join(x.root, 'in/a.mp3'), []), null, 'no folder, no file'); assert.equal(await openMedia(join(x.root, 'in/a.mp3'), ['']), null);
  } finally { x.end(); }
});

test('it goes out whole or in part, by the disk and from memory alike, and nothing in it is believed', async () => {
  const x = place(), f = join(x.root, 'a.mp3'); writeFileSync(f, SONG);
  try {
    for (const from of ['disk', 'memory']) await served(async (q, r) => giveMedia(q, r, (from === 'disk' ? await openMedia(f, [x.root]) : bytesMedia(SONG))!, { name: 'in/a "b"\r\n.mp3', save: q.headers['x-save'] === '1' }), async (go) => {
      const all = await go(); assert.equal(all.status, 200); assert.ok(all.body.equals(SONG)); assert.equal(all.headers['content-type'], 'audio/mpeg'); assert.equal(all.headers['accept-ranges'], 'bytes'); assert.equal(all.headers['x-content-type-options'], 'nosniff'); assert.match(all.headers['content-security-policy'], /^sandbox;/); assert.equal(all.headers['content-disposition'], undefined);
      for (const [range, a, z] of [['bytes=0-1', 0, 1], ['bytes=300000-', 300000, SONG.length - 1], ['bytes=-7', SONG.length - 7, SONG.length - 1], ['bytes=5-600000', 5, 600000]] as const) { const p = await go({ Range: range }); assert.equal(p.status, 206); assert.equal(p.headers['content-range'], `bytes ${a}-${z}/${SONG.length}`); assert.equal(Number(p.headers['content-length']), z - a + 1); assert.ok(p.body.equals(SONG.subarray(a, z + 1)), range); }
      const no = await go({ Range: `bytes=${SONG.length}-` }); assert.equal(no.status, 416); assert.equal(no.headers['content-range'], `bytes */${SONG.length}`); assert.equal(no.body.length, 0);
      assert.equal((await go({ Range: 'bytes=0-1,5-6' })).status, 200); assert.equal((await go({ Range: 'bytes=0-1', 'If-Range': '"another"' })).status, 200, 'the file is another one now: whole'); assert.equal((await go({ Range: 'bytes=0-1', 'If-Range': all.headers.etag })).status, 206); assert.equal((await go({ 'If-None-Match': all.headers.etag })).status, 304);
      const save = await go({ 'X-Save': '1' }); assert.equal(save.headers['content-type'], 'application/octet-stream'); assert.equal(save.headers['content-disposition'], "attachment; filename*=UTF-8''a%20%22b%22.mp3");
    });
    await served(async (q, r) => giveMedia(q, r, bytesMedia(b('<script>'), true)!, { name: 'x.html' }), async (go) => { const p = await go(); assert.equal(p.headers['content-type'], 'application/octet-stream'); assert.match(p.headers['content-disposition'], /^attachment/); });
    await served(async (q, r) => giveMedia(q, r, bytesMedia(b('%PDF-1.4'))!, { name: 'x.pdf' }), async (go) => assert.match((await go()).headers['content-disposition'], /^attachment/, 'a pdf never opens by itself'));
  } finally { x.end(); }
});

test('a file that grows shorter is an answer cut off, and one nobody reads any more is let go', async () => {
  const x = place(), f = join(x.root, 'a.mp3'); writeFileSync(f, Buffer.concat([SONG, Buffer.alloc(3e7)]));
  let over = 0, held: any;
  try {
    await served(async (q, r) => { held = (await openMedia(f, [x.root]))!; await giveMedia(q, r, held, { name: 'a.mp3' }); over++; }, async (_go, port) => {
      const gone = await new Promise<any>((done) => { const q = request({ host: '127.0.0.1', port, agent: false }, done); q.end(); }); gone.on('error', () => { /* it is cut here */ }); gone.destroy();
      for (let i = 0; i < 100 && !over; i++) await new Promise((r) => setTimeout(r, 20));
      assert.equal(over, 1); assert.equal(held.file.fd, -1, 'the file is shut');
    });
    await served(async (q, r) => { const m = (await openMedia(f, [x.root]))!; truncateSync(f, 1000); await giveMedia(q, r, m, { name: 'a.mp3' }); }, async (go) => assert.equal((await go()).cut, true));
  } finally { x.end(); }
});

// a small pdf of so many pages, by hand
const pdf = (pages: number) => { const page = (i: number) => `${10 + i} 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]/Contents 3 0 R>>endobj\n`; return Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R/OpenAction<</S/JavaScript/JS(app.alert(1))>>>>endobj\n2 0 obj<</Type/Pages/Count ${pages}/Kids[${Array.from({ length: pages }, (_, i) => `${10 + i} 0 R`).join(' ')}]>>endobj\n3 0 obj<</Length 27>>stream\n1 0 0 rg 20 20 50 50 re f  \nendstream endobj\n${Array.from({ length: pages }, (_, i) => page(i)).join('')}trailer<</Root 1 0 R>>\n%%EOF`); };
test('a page of a pdf is a picture', { skip: process.platform !== 'darwin' }, async () => {
  const x = place(), f = join(x.root, 'a.pdf'); writeFileSync(f, pdf(2)); linkSync(f, join(x.root, 'b.pdf'));
  try {
    let page = 2, data = pdf(2), file = true;
    await served(async (_q, r) => givePage(r, (file ? await openMedia(f, [x.root]) : bytesMedia(data))!, page), async (go) => {
      const p = await go(); assert.equal(p.status, 200, p.body.toString().slice(0, 200)); assert.equal(p.headers['content-type'], 'image/png'); assert.equal(p.headers['x-pages'], '2'); assert.equal(p.body.readUInt32BE(16), 1400); assert.equal(p.body.readUInt32BE(20), 700);
      file = false; assert.equal((await go()).status, 200, 'from memory too');
      page = 3; assert.equal((await go()).status, 422, 'no such page'); page = 1; data = b('%PDF-1.7 broken'); assert.equal((await go()).status, 422);
    });
  } finally { x.end(); }
});
