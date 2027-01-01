// node --test desk/outputs.check.ts: the pages of a chat's messages, and the card of a file it handed over.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newest, outOf, pagesIn } from './outputs.ts';

const said = (text: string, timestamp = '2026-01-01T10:00:00Z', type = 'assistant_message') => ({ item: { type, text }, timestamp });
test('the html pages of the agent, and no others', () => {
  const page = '<!doctype html>\n<title>My  a/b\npage</title>\n<p>one', l = pagesIn([
    said('Here:\n\`\`\`html\n' + page + '\n\`\`\`\nand\n~~~~HTML title=x\n<p>two\n~~~\n\`\`\`\n~~~~'), said('\`\`\`html\n<p>of the owner\n\`\`\`', undefined, 'user_message'),
    said('\`\`\`js\n// html\n\`\`\`\n\`\`\`\`md\n\`\`\`html\n<p>an example\n\`\`\`\n\`\`\`\`\n\`\`\`html\n<p>not ended'), said('\`\`\`html\n' + page + '\n\`\`\`', '2026-01-02T10:00:00Z')]);
  assert.deepEqual(l.map((p) => p.source), ['<p>two\n~~~\n\`\`\`', page]); assert.deepEqual(l.map((p) => p.name), ['page.html', 'My a b page.html']); assert.equal(l[1]!.at, Date.parse('2026-01-02T10:00:00Z')); assert.match(l[0]!.id, /^page-[0-9a-f]{16}$/);
  assert.deepEqual(newest(l).map((p) => p.id), [l[1]!.id, l[0]!.id]);
});
test('a card, from what the tool said and from nothing else', () => {
  assert.deepEqual(outOf('c 1', 'out-0123456789abcdef 12 a tone.wav\nA tone'), { src: '/live/media?id=c%201&out=out-0123456789abcdef', name: 'a tone.wav', text: 'A tone', size: 12 });
  for (const no of ['', 'That file is outside this space', 'out-1 2 a', 'out-0123456789ABCDEF 1 a', 'see out-0123456789abcdef 12 a']) assert.equal(outOf('c', no), null);
});
