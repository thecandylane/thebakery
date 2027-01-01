// The pictures a chat gave the owner, on the phone: the same as in the desk's pane (pics-pane.ts). A swipe goes to the next one, a tap shows it at its size in this copy and a drag moves it.
import { h } from './el.ts';
import type { Part } from './phone-papers.ts';
import type { Ui } from './phone-term.ts';
import { picsPane } from './pics-pane.ts';
import { getState, setOpens } from './store.ts';

export function picsScreen(ui: Ui, chat: string, one?: { src: string; name: string }): Part {
  const piece = picsPane(chat), top = ui.head('Pictures', ''); top.querySelector('small')!.replaceChildren(...piece.head!);
  if (one) piece.pick(one.src, one.name);
  setOpens(getState().opens?.filter((w) => !(w.pics && w.chat === chat)));   // its mark goes now; the desk hears it with the first look
  return { el: h('div', { class: 'ph-page deep ph-pics' }, top, piece.el), draw() {}, dispose: () => piece.dispose() };
}
