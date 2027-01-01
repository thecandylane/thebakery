// Where the file of a picture of a chat lies. The page knows a picture by its address alone, on purpose: a path is told only when the owner asks for it (server.ts, /live/reveal),
// and only of a picture that stands in that chat, by what the chat itself named. Bytes that a tool gave back have no file.
import { sawPictures } from './attachments.ts';
import { withPics } from './paseo-link.ts';
import { written } from './pics-open.ts';

export type Named = { path: string; by: 'person' | 'chat' | 'shown' } | { out: string };   // person: sent by the owner, a copy of Paseo's. shown: the engine looked at it when the chat showed it
// Which picture an address means: the page adds words of its own to one (turn, width), and they change nothing.
function keyOf(src: string, chat: string): string {
  let u: URL; try { u = new URL(src, 'http://desk'); } catch { return ''; }
  const q = u.searchParams; if (u.origin !== 'http://desk') return '';
  if (u.pathname === '/live/pic' && q.get('key')) return `key ${q.get('key')}`;
  if (q.get('id') !== chat) return '';
  return u.pathname === '/live/pic' && q.get('path') ? `path ${q.get('path')}` : u.pathname === '/live/show' && q.get('k') ? `show ${q.get('k')}` : u.pathname === '/live/media' && /^out-[0-9a-f]{16}$/.test(q.get('out') ?? '') ? `out ${q.get('out')}` : '';
}
// What the chat named for this address, or null: it is not in this chat, or it is bytes with no file. An output is told by its id: the book of what the chat handed over says the rest.
export function namedIn(chat: string, entries: readonly any[], older: boolean, src: string): Named | null {
  const want = keyOf(src, chat); if (!want) return null;
  if (want.startsWith('out ')) return { out: want.slice(4) };
  const { keep, saw } = sawPictures(entries, older), is = (s: string) => keyOf(s, chat) === want;
  for (const { item } of keep) {
    if (item?.type === 'assistant_message') { if (written(chat, String(item.text ?? '')).some((x) => is(x.src))) return { path: want.slice(5), by: 'chat' }; continue; }
    const got = withPics(item, chat, saw.get(item) ?? '');
    const n = (got?.images ?? []).findIndex((x: { src?: string }) => !!x.src && is(x.src));
    if (n >= 0) { const path = item.images[n].path; return typeof path === 'string' && path ? { path, by: 'person' } : null; }
    if (!(got?.pics ?? []).some((x: { src: string }) => is(x.src))) continue;
    if (want.startsWith('path ')) return { path: want.slice(5), by: 'chat' };
    const given = item.detail?.input?.picture; return want.startsWith('show ') && typeof given === 'string' && given ? { path: given, by: 'shown' } : null;
  }
  return null;
}
