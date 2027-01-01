// The apps that are on, as the desk's own things: a window for each page of one, an action for each command it adds. What an app is and may do is the desk's to say (desk/apps.ts).
import { ICONS } from './icons.ts';
import type { Action } from './actions.ts';
import type { WinDef } from './registry.ts';
import type { Res } from './live-bridge.ts';

export interface AppRow {
  id: string; title: string; version: string; publisher: string; own: boolean; on: boolean; made?: true; rev?: number; warn?: string; rights: { right: string; words: string; on: boolean; fresh?: boolean; at?: string; slot?: string; held?: boolean; pick?: 'file' | 'folder'; place?: string }[];
  windows: { id: string; title?: string; icon?: string; color?: string; w: number; h: number; guard: boolean }[]; widgets?: AppRow['windows']; actions: { id: string; title: string; call: string; asks: boolean; input: { name: string; label: string; max: number }[] }[];
}
export const APPS_KEY = 'bakery.apps.v1';   // the list as it was last: the bar has its windows, and their places, before the desk has answered
const isRow = (r: any): r is AppRow => !!r && typeof r.id === 'string' && typeof r.title === 'string' && [r.rights, r.windows, r.actions].every(Array.isArray);
export const readRows = (v: unknown): AppRow[] => (Array.isArray(v) ? v.filter(isRow) : []);

// Whether an app was given something it could tell: such a one opens only where nothing gets out of its page (walled, sealed.ts). The Bakery's own are the desk's own code.
export const tells = (r: AppRow): boolean => !r.own && r.rights.some((x) => x.on && !/^((do|net):|(widgets|actions)$)/.test(x.right));
export const NO_WALL = "This browser can't lock this app in. Open it in The Bakery app.";

const COLORS = ['blue', 'green', 'cyan', 'red', 'magenta', 'brown', 'lblue', 'lgreen', 'lcyan', 'lred', 'lmagenta', 'yellow', 'black'];
// A widget is a tile with a page of the app in it, there while the owner lets it be.
const tilesOf = (r: AppRow) => (Array.isArray(r.widgets) && r.rights.some((x) => x.right === 'widgets' && x.on) ? r.widgets : []);
export const appWins = (rows: readonly AppRow[]): WinDef[] => rows.filter((r) => r.on).flatMap((r) => [...r.windows, ...tilesOf(r)].map((w): WinDef => ({
  id: `a:${r.id}:${w.id}`, app: r.id, page: w.id, title: w.title ?? r.title, color: COLORS.includes(w.color ?? '') ? w.color! : 'blue', icon: Object.hasOwn(ICONS, w.icon ?? '') ? w.icon! : 'mods', src: '', w: w.w, h: w.h, start: 'min', can: [], guard: w.guard ? () => true : false, x: 0, y: 0, ...(r.windows.includes(w) ? {} : { kind: 'tile', start: 'open' }),
}))).map((w, i) => ({ ...w, x: 540 + (i % 6) * 28, y: 210 + (i % 6) * 28 }));

// Its commands, for the ⌘K bar and the Baker. Their ids begin with the app's, which has a dot in it: none is ever one of the desk's own.
export function appActions(row: AppRow, now: () => AppRow | undefined, call: (name: string, body: Record<string, unknown>) => Promise<Res>, changed: (key: string, value: unknown) => void): Action[] {
  return row.actions.map((a) => {
    const add = a.call.startsWith('store.append:'), get = a.call.startsWith('store.get:');
    return {
      id: `${row.id}.${a.id}`, title: a.title, risk: get ? 'read' : add ? 'write' : 'run', ...(a.asks ? { ask: true } : {}), args: a.input.map((f) => ({ name: f.name, label: f.label, kind: 'text', required: true, max: f.max })),
      when: () => { const r = now(); return !!r?.on && r.actions.some((x) => x.id === a.id) && r.rights.some((x) => x.right === 'actions' && x.on); },
      async run(args, by) {
        const r = await call('bakery.action', { action: a.id, args, by: by === 'baker' ? 'baker' : 'you' }); if (!r.ok) return { ok: false, text: r.error ?? 'It did not work' };
        if (!add) return { ok: true, text: typeof r.data === 'string' ? r.data || 'empty' : JSON.stringify(r.data ?? null) };
        const { key, was, now: text } = r.data; changed(key, text);
        return { ok: true, text: 'written', undo: async () => {
          const back = await call('bakery.store', { op: 'set', key, value: was, was: text }); if (!back.ok) throw new Error(back.error); changed(key, was);
        } };
      },
    } satisfies Action;
  });
}
