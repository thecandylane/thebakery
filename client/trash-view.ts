// The Trash of a project, at the foot of a space's Changes: the work of each space deleted with its changes (node/trash.ts), with its size, and the way back.
// Kept 30 days. A project on another machine has none yet: its delete refuses to drop changes, and this does not show.
import { h } from './el.ts';
import { loadSpaces } from './store.ts';
import { daysAgo, size } from './units.ts';

export interface Kept { id: string; name: string; branch: string; at: number; files: number; size: number }
type Res = { ok: boolean; data?: any; error?: string };
async function call(op: string, ...args: unknown[]): Promise<Res> {
  try {
    const g = (globalThis as any).window?.bakery?.git;
    if (typeof g?.[op] !== 'function') return { ok: false, error: '' };
    const r = await g[op](...args);
    return r && typeof r === 'object' && 'ok' in r ? r : { ok: false, error: 'no answer' };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
}
const said = (e?: string): string => String(e ?? '').split('\n').map((l) => l.trim()).find(Boolean) ?? 'It did not work';

// space: any space of the project. It is read when made, when opened, and at most every 20 s with the drawer.
export function trashBox(space: string): { el: HTMLElement; load(): Promise<void> } {
  let open = false, sure = false, busy = false, list: Kept[] = [], err = '', at = 0;
  const el = h('div', { class: 'gv-trash', hidden: '' });
  async function act(op: string, ...args: unknown[]) {
    busy = true; err = ''; draw();
    const r = await call(op, space, ...args);
    busy = false; sure = false;
    if (!r.ok) err = said(r.error);
    await load(true);
    if (r.ok && op === 'trashBack') await loadSpaces();
  }
  function draw() {
    const total = list.reduce((n, e) => n + e.size, 0);
    const head = h('button', { class: 'gv-trhd', type: 'button', 'data-k': 'gv-trash', 'aria-expanded': String(open) }, h('h4', { class: 'gv-cap' }, 'TRASH'), h('span', { class: 'gv-p' }, list.length ? `${list.length} · ${size(total)}` : 'Empty'));
    head.addEventListener('click', () => { open = !open; sure = false; draw(); if (open) void load(true); });
    const btn = (k: string, cls: string, text: string, fn: () => void) => { const b = h('button', { class: `k-btn sm ${cls}`, type: 'button', 'data-k': k }, text); if (busy) b.setAttribute('disabled', ''); b.addEventListener('click', fn); return b; };
    const rows = !open ? [] : list.map((e) => h('div', { class: 'gv-trrow', 'data-trash': e.id },
      h('span', { class: 'gv-trnm', title: e.branch }, e.name), h('span', { class: 'gv-p' }, `${e.files} ${e.files === 1 ? 'file' : 'files'} · ${size(e.size)} · ${daysAgo(e.at)}`),
      btn(`tr-back-${e.id}`, 'ghost', 'Bring back', () => { void act('trashBack', e.id); })));
    const foot = open && list.length ? [h('div', { class: 'gv-trrow' }, h('span', { class: 'gv-p' }, 'Kept 30 days'),
      sure ? btn('tr-empty-sure', 'stop', 'Empty for good', () => { void act('trashEmpty'); }) : btn('tr-empty', 'ghost', 'Empty', () => { sure = true; draw(); }))] : [];
    el.replaceChildren(head, ...rows, ...foot, ...(err ? [h('div', { class: 'gv-err' }, err)] : []));
  }
  async function load(now = false) {
    if (!now && Date.now() - at < 20000) return;
    at = Date.now();
    const r = await call('trash', space);
    el.hidden = !r.ok;   // no Trash here (another machine, an older app): nothing shows
    if (!r.ok) return;
    list = (Array.isArray(r.data) ? r.data : []).filter((e: any) => typeof e?.id === 'string').map((e: any) => ({ id: e.id, name: String(e.name), branch: String(e.branch ?? ''), at: Number(e.at) || 0, files: Number(e.files) || 0, size: Number(e.size) || 0 }));
    draw();
  }
  return { el, load: () => load() };
}
