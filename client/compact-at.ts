// The list behind the "Compact at" row of a chat's menu: the numbers that chat may compact at (desk/engine/server/compact.ts). Loaded when the row is pressed.
import { h } from './el.ts';
import { post } from './live-bridge.ts';
import type { Menu, Part } from './menu.ts';

interface Choices { list: { level: number; name: string; at: number }[]; level: number; runs: number; later: boolean; error?: string }
const say = (n: number) => n.toLocaleString('en-US');

export function compactAtList(menu: Menu | null, id: string): void {
  const line = (text: string): Part => ({ body: h('div', { class: 'k-hd' }, text) });
  const show = (c: Choices, no = '') => menu?.set([
    line(c.later ? `Now ${say(c.runs)}. New number from the next start` : 'From the next start of this chat'),
    ...c.list.map((x): Part => ({ id: `at-${x.level}`, label: x.name, note: say(x.at), on: x.level === c.level, run: () => { void post('set', { id, compactAt: x.at }).then((r) => (r.ok ? load() : void show(c, r.error ?? 'failed'))); return false; } })),
    ...(c.list.length === 1 ? [line('Nothing higher fits this model')] : []),
    ...(no ? [line(no)] : []),
  ]);
  const load = (): void => {
    void fetch(`/live/compactat?id=${encodeURIComponent(id)}`).then((r) => r.json()).then((c: Choices) => { if (c.error) menu?.set([line(c.error)]); else show(c); }).catch(() => { menu?.set([line('Not read')]); });
  };
  load();
}
