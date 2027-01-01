// What chats want brought up beside them: a document (bakery_doc, bakery_sheet, bakery_data, bakery_board, bakery_slides, bakery_3d and bakery_design open), or the pictures of a new answer (pics-open.ts). A page that shows the chat takes the want and opens it, once; until then it waits here, also over a new start of the desk, and the chat wears a mark.
import { randomUUID } from 'node:crypto';
import type { Place } from '../client/paper-place.ts';

export interface Want { id: string; chat: string; doc: string; at?: Place; sheet?: true; data?: true; board?: true; slide?: true; model?: true; design?: true; pics?: true; more?: true; test?: true }   // pics: the chat's pictures, and no document; more: of an answer that asked for its pane already, so one that was closed stays closed. test: a test machine that chat opened, doc is its id
export type Where = 'screen' | 'tab' | '';   // on the screen beside its chat, open already in a tab behind, or it waits
const MOST = 10;
export function opensBook(o: { rows: unknown; save(rows: Want[]): void; near(chat: string): boolean; wait?: number }) {   // near: some page shows that chat, so an answer comes soon
  const rows: Want[] = (Array.isArray(o.rows) ? o.rows as Want[] : []).filter((w) => [w?.id, w?.chat, w?.doc].every((x) => typeof x === 'string')), waiting = new Map<string, ((w: Where) => void)[]>();
  const tabs = new Set<string>();
  return {
    list: (): Want[] => [...rows],
    async ask(chat: string, doc: string, kind: 'doc' | 'sheet' | 'data' | 'board' | 'slide' | 'model' | 'design' = 'doc', at?: Place): Promise<Where> {
      let w = rows.find((x) => x.chat === chat && x.doc === doc && !x.pics);
      if (!w) { if (rows.filter((x) => x.chat === chat && !x.pics && !x.test).length >= MOST) throw new Error(`${MOST} papers wait for the owner already`); rows.push(w = { id: randomUUID(), chat, doc, ...(kind === 'doc' ? {} : { [kind]: true }) }); o.save(rows); }
      if (JSON.stringify(w.at) !== JSON.stringify(at)) { w.at = at; o.save(rows); }   // it waits already: it opens at the place that was said last
      if (!o.near(chat)) return '';
      const { id } = w;
      return new Promise((done) => { const t = setTimeout(() => done(''), o.wait ?? 10000); waiting.set(id, [...(waiting.get(id) ?? []), (x) => { clearTimeout(t); done(x); }]); });
    },
    pictures(chat: string, more = false): void {   // nobody waits for the answer
      const w = rows.find((x) => x.chat === chat && x.pics); if (w && (more || !w.more)) return;
      if (w) delete w.more; else rows.push({ id: randomUUID(), chat, doc: '', pics: true, ...(more ? { more: true } : {}) });
      o.save(rows);
    },
    // The test machines that chats opened and that run now: each asks for its tab once. One that ended wants none.
    tests(l: readonly { id: string; chat: string }[]): void {
      const n = rows.length; for (let i = n - 1; i >= 0; i--) if (rows[i]!.test && !l.some((t) => t.id === rows[i]!.doc)) rows.splice(i, 1);
      const fresh = l.filter((t) => !tabs.has(t.id)); for (const t of fresh) { tabs.add(t.id); if (!rows.some((w) => w.doc === t.id)) rows.push({ id: randomUUID(), chat: t.chat, doc: t.id, test: true }); }
      if (fresh.length || rows.length !== n) o.save(rows);
    },
    looked(chat: string): void { const i = rows.findIndex((x) => x.chat === chat && x.pics); if (i >= 0) { rows.splice(i, 1); o.save(rows); } },   // the owner has the pictures before them
    // A page has it now. False: another one was first.
    opened(id: string, at: unknown): boolean {
      const i = rows.findIndex((w) => w.id === id); if (i < 0) return false;
      rows.splice(i, 1); o.save(rows); for (const f of waiting.get(id) ?? []) f(at === 'tab' ? 'tab' : 'screen'); waiting.delete(id); return true;
    },
  };
}
