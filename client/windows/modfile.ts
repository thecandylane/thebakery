// Pure: turns a picked file into the fields of a mod.add message, or null when it does not qualify.
import { MAX_SOURCE, MAX_TITLE } from '../types.ts';

export function parseModFile(name: string, text: string): { title: string; kind: 'overlay' | 'widget'; source: string } | null {
  if (!text || text.length > MAX_SOURCE) return null;
  let title = name.replace(/\.[^.]*$/, '').trim().slice(0, MAX_TITLE);
  let kind: 'overlay' | 'widget' = 'overlay';
  const m = /^\/\/\s*@bakery\s+(\{.*\})\s*$/.exec(text.split('\n', 1)[0]!);
  if (m) {
    try {
      const h: unknown = JSON.parse(m[1]!);
      if (typeof h === 'object' && h !== null) {
        const o = h as Record<string, unknown>;
        if (typeof o.title === 'string' && o.title.trim() && o.title.length <= MAX_TITLE) title = o.title.trim();
        if (o.kind === 'overlay' || o.kind === 'widget') kind = o.kind;
      }
    } catch { /* a bad header is ignored */ }
  }
  return title ? { title, kind, source: text } : null;
}
