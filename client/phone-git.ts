// Changes on the phone: the desk's drawer, and the diff of one file, to read.
import { h } from './el.ts';
import { gitDiff, gitDrawer } from './git-view.ts';
import type { State } from './types.ts';

export function gitScreen(ui: { head(title: string, sub: string): HTMLElement; open(file: string): void }, space: string, file?: string) {
  const box = h('div', { class: 'ph-box ph-git' }), el = h('div', { class: 'ph-page deep' }, box);
  let piece: { el: HTMLElement; dispose(): void } | null = null;
  function draw(s: State) {
    const sp = s.spaces.find((x) => x.id === space && x.path);
    if (!sp || piece) return;
    const p = s.projects.find((x) => x.id === sp.project), name = `${p?.title ?? sp.project} · ${sp.title}`;
    piece = file ? gitDiff(sp, file, true) : gitDrawer(sp, { look: true, open: ui.open });   // a phone only looks (desk/phone-door.ts lets no git write through)
    el.prepend(ui.head(file ? file.slice(file.lastIndexOf('/') + 1) : 'Changes', file ?? name));
    box.append(piece.el);
  }
  return { el, draw, dispose: () => piece?.dispose() };
}
