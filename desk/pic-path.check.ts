// Where the file of a picture lies is told only for one that stands in that chat, and never to a phone: node --test desk/pic-path.check.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GETS, POSTS } from './phone-door.ts';
import { namedIn } from './pic-path.ts';
import { chatView } from './paseo-link.ts';

const SHOW = `show-${'a'.repeat(16)}`, OUT = `out-${'b'.repeat(16)}`, HEX = 'c'.repeat(64), BYTES = Buffer.from('not much').toString('base64');
const tool = (name: string, detail: object) => ({ type: 'tool_call', callId: name, name, status: 'completed', error: null, detail });
const items: any[] = [
  { type: 'user_message', messageId: 'u', text: 'see', images: [{ id: 'i1', fileName: 'x.png', mimeType: 'image/png', path: '/home/me/sent/x.png' }] },
  { type: 'assistant_message', messageId: 'm', text: 'Here: ![The shed](made/the%20shed.png) and ![far](https://example.com/no.png)' },
  tool('mcp__paseo__bakery_show', { type: 'unknown', input: { picture: '/tmp/x/desk.png' }, output: SHOW }),
  tool('mcp__paseo__bakery_output', { type: 'unknown', input: { file: 'made/attic.png', text: 'The attic' }, output: `${OUT} 300 attic.png\nThe attic` }),
  tool('Read', { type: 'read', filePath: '/w/plot.png', content: '[image]' }),
  { type: 'assistant_message', messageId: 'l', text: `![Image](file:///Users/me/.paseo/paseo-attachments/${HEX}.png)` },
  tool('Shot', { type: 'unknown', output: [{ type: 'image', data: BYTES, mimeType: 'image/png' }] }),
];
const entries = items.map((item, i) => ({ turnId: 't', seqStart: i, seqEnd: i, item })), at = (src: string, chat = 'c1') => namedIn(chat, entries, false, src);

test('each way a picture comes into a chat, by the address the page has', () => {
  const view = chatView({ agent: { id: 'c1' }, entries, epoch: 'e' }).entries.map((e: any) => e.item), pics = view.flatMap((x: any) => [...(x.images ?? []), ...(x.pics ?? [])]).map((p: any) => p.src as string);
  assert.ok(!JSON.stringify(view.map((x: any) => x.images)).includes('/home/me/sent'), 'the chat itself still holds no path');
  assert.deepEqual(pics.map((p) => at(p)), [{ path: '/home/me/sent/x.png', by: 'person' }, { path: '/tmp/x/desk.png', by: 'shown' }, { path: `/Users/me/.paseo/paseo-attachments/${HEX}.png`, by: 'chat' }, null], 'the last one is only bytes');
  assert.deepEqual(at('/live/pic?id=c1&path=made%2Fthe%20shed.png'), { path: 'made/the shed.png', by: 'chat' });
  assert.deepEqual(at('/live/pic?id=c1&path=made%2Fthe%20shed.png&turn=t9'), { path: 'made/the shed.png', by: 'chat' }, 'what the page adds changes nothing');
  assert.deepEqual(at(`/live/media?id=c1&out=${OUT}`), { out: OUT });
});

test('anything else has no answer', () => {
  for (const no of ['/live/pic?id=c1&path=%2Fetc%2Fhosts', '/live/pic?id=c1&path=made%2Fother.png', '/live/pic?id=c2&path=made%2Fthe%20shed.png', `/live/show?id=c1&k=show-${'f'.repeat(16)}`, `/live/show?id=c2&k=${SHOW}`, '/live/pic?key=c2.i1', `/live/media?id=c2&out=${OUT}`,
    '/live/media?id=c1&path=made%2Fthe%20shed.png', '/live/media?id=c1&out=../x', 'https://example.com/live/pic?id=c1&path=made%2Fthe%20shed.png', '//x/live/pic?id=c1&path=made%2Fthe%20shed.png', 'https://example.com/no.png', 'data:image/png;base64,AA==', '', 'http://[']) assert.equal(at(no), null, no);
});

test('no phone asks it: the call is on none of the door\'s lists, which are also all that the server without a screen answers', () => {
  assert.ok(!Object.hasOwn(GETS, 'reveal') && !Object.hasOwn(POSTS, 'reveal'));
});
