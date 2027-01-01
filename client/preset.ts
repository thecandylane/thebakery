// The page's half of a preset (preset-core.ts): windows, the task bar, the sea and the look, and whether the Baker stands at the edge.
// What was there before is kept under the mark the desk gave this use, so one press brings it back. The desk's half (apps, workflow, prompts) is desk/presets.ts.
import { SCENES, frameOn, placeOn } from './preset-core.ts';
import type { Area, Look, PlaceOf, Preset } from './preset-core.ts';
import { sceneFromText } from './world/core.ts';
import type { Settings } from './settings.ts';
import type { WinDef } from './registry.ts';
import type { Rect } from './types.ts';
import type { WinFrame } from './wm-core.ts';

const KEY = 'bakery.preset.v1', LOOK = ['win', 'time', 'scene', 'made', 'marks', 'ground', 'text', 'calm', 'fish', 'pins'] as const;
interface Kept { mark: string; places: PlaceOf[]; all: PlaceOf[]; apps: string[]; before: { wins: Record<string, WinFrame>; order: string[]; look: Partial<Settings>; baker: Baker } }   // places: of windows whose app is not in yet. apps: while their cards come, a window of one that has no place stays shut
interface Baker { place: string; open: boolean }
export interface Desk {
  area(): Area; defs(): WinDef[]; wins(): Record<string, WinFrame>; order(): string[]; shown(id: string): Rect;
  put(id: string, f: Rect): void; shut(id: string): void; low(id: string): void;   // put: open there, in front. shut: closed. low: only in the task bar
  settings(): Settings; set(p: Partial<Settings>): void; baker(): Baker; setBaker(b: Baker): void;
}
const here = (id: string) => (id.includes(':') ? `a:${id}` : id), there = (id: string) => id.replace(/^a:/, '');   // an app's window has an a: before it on the desk
const free = (d: WinDef) => !d.mod && !d.id.startsWith('w:') && !/^(space|baker)$/.test(d.id) && (!!d.app || !d.id.includes(':'));   // windows a preset may name: no note, no widget of the owner's, no chat

export const lookOf = (l: Look, now: Settings): Partial<Settings> => {
  const { sea, scene, pins, ...rest } = l;
  return { ...rest, ...(scene ? { scene } : {}), ...(sea ? { made: [...now.made.filter((m) => m.toLowerCase() !== sea.toLowerCase()), sea], scene: sceneFromText(sea).id } : {}), ...(pins ? { pins: pins.map(here) } : {}) };
};

export function createPreset(d: Desk, store: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) {
  const read = (): Kept | null => { try { const k = JSON.parse(store.getItem(KEY) ?? 'null'); return k?.mark && Array.isArray(k.places) && k.before?.wins ? k : null; } catch { return null; } };
  const keep = (k: Kept) => { try { store.setItem(KEY, JSON.stringify(k)); } catch { /* no room: then there is no way back for the windows */ } };
  return {
    use(mark: string, p: Preset, stay: string): void {   // stay: the window with the cards of its apps, which goes on over the others
      const now = d.settings(), before = { wins: structuredClone(d.wins()), order: [...d.order()], look: Object.fromEntries(LOOK.map((k) => [k, now[k]])) as Partial<Settings>, baker: d.baker() };
      keep({ mark, before, places: p.windows, all: p.windows, apps: p.apps });
      if (p.baker) d.setBaker({ place: p.baker === 'dock' ? 'dock' : before.baker.place, open: p.baker === 'dock' });
      d.set(lookOf(p.look, now));
      if (p.windows.length) for (const w of d.defs()) if (w.id !== stay && (free(w) || w.id === 'space') && d.wins()[w.id]?.state !== 'closed' && !p.windows.some((x) => here(x.id) === w.id)) d.shut(w.id);
      for (const w of d.defs()) this.arrived(w);
      const s = d.wins()[stay]; if (s?.state === 'open') d.put(stay, d.shown(stay));   // in front again
    },
    // A window that is there now, maybe since a moment ago: it stands where the preset has it, once. Whether it had a place.
    arrived(w: WinDef): boolean {
      const k = read(), p = k?.places.find((x) => here(x.id) === w.id); if (!k) return false; if (!p) { if (k.apps?.includes(w.app ?? '') && d.wins()[w.id]?.state === 'open') d.shut(w.id); return false; }
      keep({ ...k, places: k.places.filter((x) => x !== p) }); d.put(w.id, frameOn(p, w, d.area())); return true;
    },
    // The last card was answered. The task bar may have grown a row with the apps, so each window is set once more on the desk as it is now.
    over(): void { const k = read(); if (!k) return; keep({ ...k, apps: [], all: [] }); for (const w of d.defs()) { const p = k.all?.find((x) => here(x.id) === w.id); if (p && d.wins()[w.id]?.state === 'open') d.put(w.id, frameOn(p, w, d.area())); } },
    back(mark: string, stay: string): boolean {   // stay: the window it is pressed in. It stands as it stands now, or stays closed where it was closed meanwhile
      const k = read(); if (!k || k.mark !== mark) return false; store.removeItem(KEY);
      d.set(k.before.look); d.setBaker(k.before.baker);
      const was = k.before.wins, its = (id: string) => id !== 'baker' && id !== stay;
      for (const w of d.defs()) if (its(w.id) && was[w.id]?.state !== 'open' && d.wins()[w.id]?.state === 'open') d.shut(w.id);
      for (const w of d.defs()) if (its(w.id) && was[w.id]?.state === 'min' && d.wins()[w.id]?.state !== 'min') d.low(w.id);
      for (const id of k.before.order) if (its(id) && was[id]?.state === 'open' && d.defs().some((w) => w.id === id)) d.put(id, was[id]!);
      if (d.wins()[stay]?.state === 'open') d.put(stay, d.shown(stay));
      return true;
    },
    // How the desk stands now, for a file of one's own. The desk's server reads it again and leaves out what may not go.
    mine() {
      const s = d.settings(), a = d.area(), wins = d.defs().filter((w) => free(w) && w.id !== 'mods' && d.wins()[w.id]?.state === 'open'), sea = SCENES.includes(s.scene) ? '' : s.made.find((m) => sceneFromText(m).id === s.scene) ?? '', b = d.baker();
      const pins = s.pins.filter((id) => id === 'baker' || d.defs().some((w) => w.id === id && free(w))).slice(0, 12).map(there);
      return { windows: wins.slice(0, 24).map((w) => placeOn(there(w.id), d.shown(w.id), a, w.kind !== 'tile')), baker: b.open && b.place === 'dock' ? 'dock' : 'away',
        look: { ...(sea ? /^[a-z0-9 -]{3,60}$/i.test(sea) ? { sea } : {} : SCENES.includes(s.scene) ? { scene: s.scene } : {}), time: s.time, win: s.win, ground: s.ground, text: s.text, marks: s.marks, calm: s.calm, fish: s.fish, pins } };
    },
  };
}
