// The controls of a picture on the desk: the buttons beside its name in the pictures pane, and the menu of a right click on it, large, small, in a chat or among the outputs.
// What they do is loaded with the first one that is needed (pic-tools.ts). A phone has none of this, and loads none of it.
import { h } from './el.ts';
import { bake } from './bake-icons.ts';
import { closeMenus } from './menu.ts';

export interface Shown { src: string; name: string; chat: string }   // src: its address on the desk; chat: whose it is
const tools = () => import('./pic-tools.ts');

// The pictures pane with its buttons. They are put on from here, so that the phone, which has the same pane, carries nothing of them.
export function withBar<P extends { el: HTMLElement; head?: Node[] }>(chat: string, pane: P): P {
  pane.el.dataset.chat = chat;
  return { ...pane, head: [...(pane.head ?? []), picBar(() => picAt(pane.el.querySelector('.pp-big')!))] };
}
// now: the picture that is large, or null when there is none.
function picBar(now: () => Shown | null): HTMLElement {
  const no = h('span', { class: 'pp-err', role: 'alert' }); let clear: ReturnType<typeof setTimeout> | undefined;
  const say = (why: string) => { no.textContent = why; no.title = why; clearTimeout(clear); if (why) clear = setTimeout(() => say(''), 5000); };
  const btn = (k: string, label: string, icon: string, run: (p: Shown, b: HTMLElement) => Promise<unknown>) => {
    const b = h('button', { class: 'cb-i sm', type: 'button', 'data-k': k, 'aria-label': label, title: label }, icon ? bake(icon) : '...'); let busy = false;
    b.addEventListener('click', () => {
      if (b.getAttribute('aria-expanded') === 'true') { closeMenus(); return; }
      const p = now(); if (busy) return; say(''); if (!p) { say('Picture is gone'); return; }
      busy = true;
      void run(p, b).then(() => { if (icon) { b.replaceChildren('✓'); setTimeout(() => b.replaceChildren(bake(icon)), 1000); } }, (e) => say((e as Error).message)).finally(() => { busy = false; });
    });
    return b;
  };
  const more = btn('pic-more', 'More', '', async (p, b) => (await tools()).picMenu(p, b));
  more.setAttribute('aria-haspopup', 'menu'); more.setAttribute('aria-expanded', 'false');
  return h('span', { class: 'pp-tools' }, no, btn('pic-copy', 'Copy image', 'image', async (p) => (await tools()).copyImage(p)), btn('pic-path', 'Copy path', 'copy', async (p) => (await tools()).copyPath(p)), btn('pic-save', 'Save', 'save', async (p) => (await tools()).save(p)), more);
}

// The picture under a press, or null: what is no picture keeps its own menu.
export function picAt(t: Element): (Shown & { el: HTMLElement }) | null {
  const small = t.closest<HTMLElement>('.pp-s'), row = t.closest<HTMLElement>('.ml-r'), big = t.closest<HTMLElement>('.pp-big'), el = small ?? row ?? big ?? t.closest<HTMLElement>('.pic, .mo-p'); if (!el) return null;
  let src = '', name = '';
  if (small) { src = small.dataset.src ?? ''; name = small.title; }
  else if (row) {
    const chat = row.closest<HTMLElement>('[data-outputs]')?.dataset.outputs, id = row.dataset.id ?? ''; name = row.querySelector('.nm')?.textContent ?? '';
    if (chat && id.startsWith('out-') && /\.(png|jpe?g|gif|webp|svg)$/i.test(name)) src = `/live/media?id=${encodeURIComponent(chat)}&out=${id}`;
  } else {
    const img = el.querySelector('img');
    if (img && !img.hasAttribute('hidden')) { src = img.getAttribute('src') ?? ''; name = (big ? el.getAttribute('aria-label') : el.title) || img.getAttribute('alt') || ''; }
  }
  if (!/^(\/live\/(pic|show|media)\?|data:image\/|blob:)/.test(src)) return null;   // one from the web stays the web's
  const own = src.startsWith('/live/') ? new URLSearchParams(src.slice(src.indexOf('?') + 1)).get('id') : '';
  return { el, src, name: name || 'Picture', chat: own || t.closest<HTMLElement>('.pp')?.dataset.chat || t.closest<HTMLElement>('.apane')?.dataset.thread || '' };
}
// One ear for the whole page, before the panes' own: a right click on a picture is the picture's.
let hears = false;
export function picMenus(): void {
  if (hears) return; hears = true;
  document.addEventListener('contextmenu', (e) => {
    const p = (e.target as Element | null)?.closest ? picAt(e.target as Element) : null; if (!p) return;
    e.preventDefault(); e.stopPropagation();
    const r = p.el.getBoundingClientRect(), at = e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : { x: r.left + 8, y: r.top + 8 };
    void tools().then((m) => m.picMenu(p, p.el, at)).catch(() => { /* not loaded: the next press asks again */ });
  }, true);
}
