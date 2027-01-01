// The list of documents or of sheets on the phone, with its search: phone-docs.ts and phone-sheets.ts open what is pressed in it.
import type { Row, Wire } from './docs-wire.ts';
import { h, lineUp } from './el.ts';
import type { Ui } from './phone-term.ts';
import { hhmm } from './units.ts';

export interface Part { el: HTMLElement; draw(): void; dispose(): void }
export interface Lists { title: string; search: string; none: string; add?: string; plus?: HTMLElement; row?(d: Row, when: string): { key: string; kids: Node[] }; wire: Pick<Wire, 'get' | 'call'>; found?(): Promise<boolean> }   // plus: a + of its own; row: what a row shows, when that is not a title and a time; add: what + says, where a new one can be made; found: something of before came to the Mac just now
const when = (t: number) => (new Date(t).toDateString() === new Date().toDateString() ? hhmm(t) : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));

export function paperList(ui: Ui, o: Lists): Part {
  const { get, call } = o.wire;
  const card = h('div', { class: 'ph-card', hidden: '' }), none = h('p', { class: 'ph-none', role: 'status', hidden: '' }), q = h('input', { class: 'k-find ph-in', type: 'search', placeholder: 'Search', 'aria-label': o.search, autocomplete: 'off', spellcheck: 'false' });
  const rows = new Map<string, HTMLElement>(); let gone = false, v = 0, asked = '', turn = 0, busy = false, late: ReturnType<typeof setTimeout> | undefined;
  const say = (t: string) => { none.hidden = !t; if (none.textContent !== t) none.textContent = t; };
  const plus = o.plus ?? (o.add && ui.icon('plus', o.add, () => { if (busy) return; busy = true; void call({ op: 'new' }).then((r) => { busy = false; if (gone) return; if (r.ok) ui.open(r.data.id, r.data.title); else say(r.error); }); }));
  const read = async () => {
    if (document.hidden) return; const s = q.value.trim(), n = ++turn; let r: { v: number; list: Row[] } | null;
    try { r = await get(`?${new URLSearchParams({ ...(v && s === asked ? { v: String(v) } : {}), ...(s ? { q: s } : {}) })}`); } catch (e) { if (!gone && n === turn) say((e as Error).message === 'not found' ? 'Not here' : 'No connection'); return; }
    if (gone || n !== turn) return; if (!r) { if (!card.hidden) say(''); return; } v = r.v; asked = s;
    lineUp(card, r.list.map((d) => { const sub = d.asks ? 'Change waits' : when(d.changed), own = o.row?.(d, sub), k = `${d.id} ${own?.key ?? `${sub} ${d.title}`}`; if (!rows.has(k)) rows.set(k, ui.button('ph-pj', { 'data-doc': d.id }, () => ui.open(d.id, d.title), ...(own?.kids ?? [h('b', {}, d.title), h('small', {}, `${sub} ›`)]))); return rows.get(k)!; }));
    card.hidden = !r.list.length; say(r.list.length ? '' : s ? 'Nothing found' : o.none);
  };
  q.addEventListener('input', () => { clearTimeout(late); late = setTimeout(() => void read(), 250); });
  const every = setInterval(() => void read(), 5000); void read();
  void o.found?.().then((some) => { if (some) void read(); });   // what a page that was put away did not get to the Mac
  return { el: h('div', { class: 'ph-page' }, ui.head(o.title, '', ...(plus ? [plus] : [])), h('div', { class: 'ph-body ph-form' }, q, card, none)), draw() {}, dispose() { gone = true; clearInterval(every); clearTimeout(late); } };
}
