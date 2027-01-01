// The picture of a board on its way to a chat: a file only the chat's space holds, and every other answer as it was. Run: node --test desk/engine/sent.check.ts
import assert from 'node:assert/strict';
import { lstatSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { pictureIn } from './server/sent.ts';

test('a picture becomes a file and its path', async () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'sent-check-'))), to = join(dir, 'a', 't'), bytes = Buffer.from('a picture of bread');
  try {
    const text = await pictureIn(`data:image/png;base64,${bytes.toString('base64')}\nTitle: From dough to shop`, to), [path, rest] = text.split('\n') as [string, string];
    assert.equal(dirname(path), to); assert.match(path, /board-[0-9a-f]{16}\.png$/); assert.equal(rest, 'Title: From dough to shop'); assert.deepEqual(readFileSync(path), bytes); assert.equal(lstatSync(path).mode & 0o777, 0o600);
    await pictureIn(`data:image/png;base64,${bytes.toString('base64')}`, to); assert.equal(readdirSync(to).length, 2, 'never over another one');
    for (const other of ['This board is empty', 'Title: x\ndata:image/png;base64,AAAA', 'data:image/svg+xml;base64,AAAA', 'data:image/png;base64,AA<b>']) assert.equal(await pictureIn(other, to), other);
    assert.equal(readdirSync(to).length, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
