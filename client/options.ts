// The options of an agent (those of a project: project-options.ts): one list, the same wherever it stands (a row of the sidebar, a tab, a pane's ⋯). A right click (two fingers) opens it.
import { goRow, mayCompact } from './go-on.ts';
import { rulesRow } from './rules-menu.ts';
import { bake } from './bake-icons.ts';
import { ruleCounts } from './live.ts';
import { openMenu, unloaded } from './menu.ts';
import { setsAt } from './compact.ts';
import type { Menu, Part } from './menu.ts';
import { deleteSession, getState } from './store.ts';
import { h } from './el.ts';
import { HOME } from './types.ts';
import type { NavKind } from './types.ts';

export type Reply = { ok: boolean; data?: any; error?: string };
export const bridge = () => (globalThis as any).window?.bakery;
// What only the shell of the window can do; the desk and the project window each say how.
export interface Shell { moves?: typeof import('./move-menu.ts').moveRows; nav(kind: NavKind, id: string): void; beside?(agent: string): void; open(project: string, what: string): void; act?(id: string, preset: Record<string, string>): void; popout?(project: string): void }
let shell: Shell | null = null;
export const connect = (s: Shell): void => { shell = s; }, shellNow = (): Shell | null => shell;

// A file an agent names in its chat (rich.ts), opened in the editor of the space that holds it, on the machine the agent is on. project: only its own spaces, in a project's window.
export function openFiles(open: (space: string, file: string) => void, project = ''): void {
  document.addEventListener('desk-file', (e) => {
    const { path, machine = HOME } = (e as CustomEvent<{ path: string; machine?: string }>).detail, sp = getState().spaces.filter((x) => x.path && x.machine === machine && path.startsWith(`${x.path}/`) && (!project || x.project === project)).sort((a, b) => b.path!.length - a.path!.length)[0];
    if (sp) { e.preventDefault(); open(sp.id, path.slice(sp.path!.length + 1)); }   // so who asked knows it has a pane
  });
}

export function openOptions(from: HTMLElement, label: string, parts: (menu: () => Menu | null) => Part[], at?: { x: number; y: number }): void {
  let m: Menu | null = null;
  m = openMenu(from, label, parts(() => m), undefined, at);
}
export function optionsOn(el: HTMLElement, label: string, parts: (menu: () => Menu | null) => Part[]): void {
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); openOptions(el, label, parts, e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : undefined); });
}
export const wrong = (row: HTMLElement, r: Reply) => { row.removeAttribute('disabled'); const l = row.querySelector('.k-lb'); if (l) l.textContent = r.error ?? 'failed'; };
export const copy = (text: string) => (row: HTMLElement) => { void navigator.clipboard.writeText(text).catch(() => wrong(row, { ok: false, error: 'Could not copy' })); };

// A name, typed in the menu itself. `save` gives what went wrong, or nothing.
export function rename(m: Menu | null, now: string, save: (name: string) => Promise<string | void> | string | void): false {
  const field = h('input', { class: 'k-find', type: 'text', 'aria-label': 'Name', 'data-k': 'rn-name', maxlength: '200', spellcheck: 'false', autocomplete: 'off' }), err = h('div', { class: 'cerr', role: 'alert', hidden: '' });
  const form = h('form', { class: 'pf-form rn' }, field, err);
  field.value = now;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = field.value.trim();
    if (!name || name === now) { m?.close(true); return; }
    void Promise.resolve(save(name)).then((no) => { if (no) { err.hidden = false; err.textContent = no; } else m?.close(true); });
  });
  field.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); form.dispatchEvent(new Event('submit', { cancelable: true })); } });
  m?.set([{ body: form }]); field.select?.();
  return false;
}

// here: it already stands in front, so there is nothing to open.
export function agentOptions(id: string, menu: () => Menu | null, here = false): Part[] {
  const t = getState().threads.find((x) => x.id === id), busy = t?.status === 'working' || t?.status === 'needs';
  if (!t) return [];
  let sure = false;
  const go = goRow(id, !!busy, (to) => shell?.nav('thread', to), t.run);
  const rules = rulesRow(id, ruleCounts.get(id) ?? 0, menu);
  return [
    ...(here || !shell ? [] : [{ id: 'open', label: 'Open', icon: bake('agent'), run: () => shell!.nav('thread', id) }, ...(shell.beside ? [{ id: 'beside', label: 'Open beside', icon: bake('beside'), run: () => shell!.beside!(id) }] : []), '-'] as Part[]),
    { id: 'rename', label: 'Rename', icon: bake('edit'), run: () => rename(menu(), t.title, async (name) => { const r: Reply = await bridge().agents.rename(id, name); return r.ok ? undefined : r.error ?? 'failed'; }) },
    { id: 'copy-id', label: 'Copy ID', icon: bake('copy'), run: copy(id) }, '-',
    ...(busy ? [{ id: 'stop', label: 'Stop', icon: bake('halt'), run: (row: HTMLElement) => { void bridge().agents.stop(id).then((r: Reply) => { if (r.ok) menu()?.close(true); else wrong(row, r); }); return false; } }] : []),
    ...(mayCompact(id, t.real?.runtime ?? t.runtime, t.run) ? [{ id: 'compact', label: 'Compact', icon: bake('compact'), run: (row: HTMLElement) => { row.setAttribute('disabled', ''); void bridge().agents.compact(id).then((r: Reply) => { if (r.ok && !r.data?.said) menu()?.close(true); else wrong(row, r.ok ? { ok: false, error: r.data.said } : r); }); return false; } }] : []),
    ...(t.real && setsAt(t.real.runtime) ? [{ id: 'compact-at', label: 'Compact at', icon: bake('compact'), more: true, run: (row: HTMLElement) => { void import('./compact-at.ts').then((x) => x.compactAtList(menu(), id), () => unloaded(row)); return false; } }] : []),
    ...(go ? [go] : []),
    ...(shell?.moves?.(id, !!busy, menu, (to) => shell?.nav('thread', to)) ?? []),
    ...(rules ? [rules] : []),
    // it can come back from Archived agents, so only one that works asks again: its turn ends
    { id: 'archive', label: 'Archive', icon: bake('archive'), run: (row) => { if (busy && !sure) { sure = true; row.querySelector('.k-lb')!.textContent = 'Stop and archive?'; return false; } deleteSession(id); } },
  ];
}

// The small ⋯ of a row, for who does not know the right click.
export function dots(label: string, k: string, parts: (menu: () => Menu | null) => Part[]): HTMLElement {
  const b = h('button', { class: 'dots', type: 'button', 'data-k': k, 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': label, title: label }, '⋯');
  b.addEventListener('click', () => openOptions(b, label, parts));
  return b;
}
