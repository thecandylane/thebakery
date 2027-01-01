// Paseo's copies of the pictures an agent saw: only those files of its home are shown, and each picture once in a chat. node --test desk/attachments.check.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { attachmentHere, isAttachmentHere, isAttachmentThere, sawPictures } from './attachments.ts';
import { chatView } from './paseo-link.ts';

const HEX = 'a'.repeat(64), HEX2 = 'b'.repeat(64);

test('of this Mac: one file directly in paseo-attachments, named by its hash, and no link that leads out', async () => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'desk-att-'))), dir = join(home, 'paseo-attachments'), was = process.env.PASEO_HOME;
  process.env.PASEO_HOME = home;
  try {
    mkdirSync(join(dir, 'sub'), { recursive: true });
    writeFileSync(join(home, 'config.json'), '{}'); writeFileSync(join(home, 'key.png'), 'x'); writeFileSync(join(dir, `${HEX}.png`), 'x');
    writeFileSync(join(dir, 'shot.png'), 'x'); writeFileSync(join(dir, 'sub', `${HEX}.png`), 'x'); writeFileSync(join(dir, `${HEX}.txt`), 'x');
    symlinkSync(join(home, 'key.png'), join(dir, `${HEX2}.png`));
    assert.equal(await attachmentHere(join(dir, `${HEX}.png`)), join(dir, `${HEX}.png`), 'a real attachment');
    for (const f of [join(home, 'config.json'), join(dir, '..', 'config.json'), join(dir, '..', 'key.png'), join(dir, `${HEX2}.png`), join(dir, 'shot.png'), join(dir, 'sub', `${HEX}.png`), join(dir, `${HEX}.txt`), `${HEX}.png`, join(home, 'none', `${HEX}.png`)])
      assert.equal(await attachmentHere(f), '', `refused: ${f.slice(home.length)}`);
    assert.equal(isAttachmentHere(join(dir, `${HEX}.jpg`)), true); assert.equal(isAttachmentHere(join(dir, `${HEX.toUpperCase()}.png`)), false);
  } finally { if (was === undefined) delete process.env.PASEO_HOME; else process.env.PASEO_HOME = was; rmSync(home, { recursive: true, force: true }); }
});

test('of another machine: its own home\'s paseo-attachments, by name, nothing else of it', () => {
  for (const f of [`/Users/me/.paseo/paseo-attachments/${HEX}.png`, `/home/me/.paseo/paseo-attachments/${HEX}.jpeg`, `/home/me/.paseo/paseo-attachments/./${HEX}.webp`]) assert.equal(isAttachmentThere(f), true, f);
  for (const f of ['/Users/me/.paseo/config.json', '/Users/me/.paseo/paseo-attachments/../config.json', `/Users/me/.paseo/paseo-attachments/../${HEX}.png`, `/Users/me/x/.paseo/paseo-attachments/${HEX}.png`,
    `/root/.paseo/paseo-attachments/${HEX}.png`, '/Users/me/.paseo/paseo-attachments/shot.png', `/Users/me/.paseo/paseo-attachments/${HEX}.svg`, `.paseo/paseo-attachments/${HEX}.png`, `/tmp/far/paseo-attachments/${HEX}.png`])
    assert.equal(isAttachmentThere(f), false, f);
});

// A chat as Paseo gives it: entries with their turn, a Read of a picture, then the line of what it saw.
const att = (h: string) => `/Users/me/.paseo/paseo-attachments/${h}.png`;
const read = (turnId: string, callId: string, file: string, status = 'completed') => ({ turnId, seqStart: 0, item: { type: 'tool_call', callId, name: 'Read', status, error: null, detail: { type: 'read', filePath: file, content: '[image]' } } });
const line = (turnId: string, h: string) => ({ turnId, seqStart: 0, item: { type: 'assistant_message', messageId: 'm', text: `![Image](file://${att(h)})` } });
const you = (turnId: string) => ({ turnId, seqStart: 0, item: { type: 'user_message', text: 'look' } });
const say = (turnId: string, text: string) => ({ turnId, seqStart: 0, item: { type: 'assistant_message', messageId: 'm', text } });

test('each picture once: a Read shows what it saw, and its line goes', () => {
  const two = [you('t1'), read('t1', 'c1', '/w/a.png'), read('t1', 'c2', '/w/b.png', 'running'), line('t1', HEX), line('t1', HEX2), say('t1', 'Done.')];
  const r = sawPictures(two, false);
  assert.deepEqual(r.keep.map((e) => e.item.type), ['user_message', 'tool_call', 'tool_call', 'assistant_message']);
  assert.deepEqual([r.saw.get(two[1]!.item), r.saw.get(two[2]!.item)], [att(HEX), att(HEX2)], 'in the order of the Reads, one that still runs too');
  // a line of another turn, or with no Read before it, shows as it came; so do words that only hold a picture line among others
  const other = [you('t1'), read('t1', 'c1', '/w/a.png'), you('t2'), line('t2', HEX), say('t2', `See ![Image](file://${att(HEX2)})`)];
  assert.equal(sawPictures(other, false).keep.length, 5);
  assert.equal(sawPictures([read('t1', 'c1', '/w/a.txt'), line('t1', HEX)], false).keep.length, 2, 'a Read of a text file has no picture');
  assert.equal(sawPictures([read('t1', 'c1', '/w/a.png', 'failed'), line('t1', HEX)], false).keep.length, 2, 'nor one that failed');
  // the entries begin inside a turn: its Reads may lie before them, so its lines are matched to none and go; the next turn is whole
  const cut = [read('t0', 'c0', '/w/z.png'), line('t0', HEX), line('t0', HEX2), you('t1'), read('t1', 'c1', '/w/a.png'), line('t1', HEX)];
  const c = sawPictures(cut, true);
  assert.deepEqual(c.keep.map((e) => e.item.type), ['tool_call', 'user_message', 'tool_call']);
  assert.equal(c.saw.get(cut[0]!.item), undefined, 'a Read of that turn keeps its own file'); assert.equal(c.saw.get(cut[4]!.item), att(HEX));
});

test('the chat the page gets: one picture, of what the agent saw', () => {
  const v = chatView({ agent: { id: 'ag1', cwd: '/w' }, hasOlder: false, entries: [you('t1'), read('t1', 'c1', '/w/shot.png'), line('t1', HEX)] } as any);
  assert.equal(v.entries.length, 2, 'the line is gone');
  const pics = v.entries[1]!.item.pics;
  assert.equal(pics.length, 1); assert.equal(pics[0].src, `/live/pic?id=ag1&path=${encodeURIComponent(att(HEX))}`); assert.equal(pics[0].name, 'shot.png');
  const old = chatView({ agent: { id: 'ag1', cwd: '/w' }, hasOlder: true, entries: [read('t1', 'c1', '/w/shot.png'), line('t1', HEX)] } as any);
  assert.deepEqual([old.entries.length, old.entries[0]!.item.pics[0].src], [1, `/live/pic?id=ag1&path=${encodeURIComponent('/w/shot.png')}`]);
});
