// What a chat made: the files it handed over (engine/server/outputs.ts keeps the copies) and the html pages in its messages, in one list, newest first.
import { createHash } from 'node:crypto';

export interface Out { id: string; at: number; name: string; text: string; size: number; from?: string }
export interface Page extends Out { source: string }
const OUT = /^(out-[0-9a-f]{16}) (\d{1,15}) ([^\n]{1,200})(?:\n([^\n]*))?/;
// The card of one hand-over, from what the tool said.
export function outOf(chat: string, said: string): { src: string; name: string; text: string; size: number } | null {
  const m = OUT.exec(said.trim()); return m && { src: `/live/media?id=${encodeURIComponent(chat)}&out=${m[1]}`, name: m[3]!, text: m[4] ?? '', size: Number(m[2]) };
}
const titleOf = (s: string) => /<title[^>]{0,200}>([^<]{1,300})/i.exec(s.slice(0, 20000))?.[1]?.replace(/[\s/\\]+/g, ' ').trim().slice(0, 80) || 'page';
// The ```html blocks of the agent's words, as the chat shows them. The same page said twice stands once, at its last place.
export function pagesIn(entries: { item?: { type?: string; text?: string }; timestamp?: string }[]): Page[] {
  const got = new Map<string, Page>();
  for (const e of entries) {
    if (e.item?.type !== 'assistant_message' || !e.item.text?.includes('html')) continue;
    let open = '', page: string[] | null = null;
    for (const line of e.item.text.split('\n')) {
      const f = /^ {0,3}(`{3,}|~{3,})[ \t]*([^\s,{`]*)/.exec(line);
      if (!open) { if (f) { open = f[1]!; page = /^html?$/i.test(f[2]!) ? [] : null; } continue; }
      if (!f || f[1]![0] !== open[0] || f[1]!.length < open.length || line.trim() !== f[1]) { page?.push(line); continue; }
      open = ''; if (!page) continue;
      const source = page.join('\n'), id = `page-${createHash('sha256').update(source).digest('hex').slice(0, 16)}`; page = null; if (!source.trim()) continue;
      got.delete(id); got.set(id, { id, at: Date.parse(e.timestamp ?? '') || 0, name: `${titleOf(source)}.html`, text: '', size: Buffer.byteLength(source), source });
    }
  }
  return [...got.values()];
}
export const newest = (...l: Out[][]): Out[] => l.flat().sort((a, b) => b.at - a.at);
