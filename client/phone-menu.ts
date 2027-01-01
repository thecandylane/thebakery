// The phone's menu, over whatever is open: the Baker, what needs the owner, what works, the chats of all machines by last use, and every other place.
import { bake } from './bake-icons.ts';
import { h, lineUp } from './el.ts';
import { bakerId, born } from './live.ts';
import { markEl, WORDS } from './marks.ts';
import { papersHere } from './phone-doors.ts';
import { chats, inbox } from './phone-order.ts';
import type { Chat } from './phone-order.ts';
import { button, icon, parts } from './phone-parts.ts';
import { getState } from './store.ts';
import type { State } from './types.ts';
import { ago } from './units.ts';

const FIRST = 5, RECENT = 8, FOUND = 40;   // rows of Needs You and of Working, of Recents, and of what was searched for
const PAPERS = [['notes', 'note', 'Notes'], ['docs', 'doc', 'Docs'], ['sheets', 'sheet', 'Sheets'], ['data', 'data', 'Data'], ['boards', 'board', 'Whiteboard'], ['slides', 'slide', 'Slides'], ['solids', 'model', '3D'], ['designs', 'design', 'Design']] as const;
// pick: a place was chosen; home: the Baker was; on: that chat is the one under the menu
export function menuOf(way: { pick(to: object): void; home(): void; back(): void; on(id: string): boolean }) {
  const keep = parts(), body = h('div', { class: 'in' }), name = h('h1', {}, 'The Bakery');
  const field = h('input', { class: 'k-find ph-find', type: 'search', 'aria-label': 'Search', placeholder: 'Search', enterkeyhint: 'search', autocomplete: 'off', hidden: '' }) as HTMLInputElement;
  const search = (on: boolean) => { field.hidden = !on; name.hidden = on; field.value = ''; find.setAttribute('aria-expanded', String(on)); };
  const find = icon('find', 'Search', () => { search(field.hidden); draw(getState()); if (!field.hidden) field.focus(); });
  field.addEventListener('input', () => { draw(getState()); body.scrollTop = 0; });
  const veil = button('ph-veil', { 'aria-label': 'Close the menu', 'data-k': 'veil' }, way.back);
  const el = h('nav', { class: 'ph-menu', 'aria-label': 'Menu' }, h('header', {}, name, field, find), body,
    h('footer', {}, icon('cog', 'Settings', () => way.pick({ list: 'settings' })), button('k-btn go', { 'data-k': 'new' }, () => way.pick({ make: '' }), '+ New chat')));
  let open = false; veil.hidden = el.hidden = true;
  const row = (c: Chat, now: number, aged: boolean) => {
    const age = aged && c.at ? ago(c.at, now) : '', cur = way.on(c.id);
    return keep.of(`r:${c.id}`, JSON.stringify([c.title, c.mark, c.project, c.color, age, c.pics, cur]), () => button('ph-mr', { 'data-chat': c.id, 'aria-label': [c.title, WORDS[c.mark], c.project, age].filter(Boolean).join(', '), ...(cur ? { 'aria-current': 'page' } : {}) }, () => way.pick({ chat: c.id }),
      h('span', { class: 'm' }, ...(c.mark === 'idle' ? [] : [markEl(c.mark)])), h('b', {}, c.title), h('small', { style: `--pc:var(--${c.color})` }, ...(c.project ? [h('i', { 'aria-hidden': 'true' }), h('span', {}, c.project)] : []), ...(age ? [age] : []))));
  };
  const title = (key: string, text: string, to?: object) => keep.of(`h:${key}`, '', () => (to ? button(`ph-mr hd ${key}`, { 'data-go': key }, () => way.pick(to), h('b', {}, text), h('small', { 'aria-hidden': 'true' }, '›')) : h('h2', { class: 'ph-mr hd' }, text)));
  const tile = (key: string, text: string, to: object, pic = key, n = 0) => keep.of(`t:${key}`, String(n), () => button('ph-tile', { 'data-k': key, 'aria-label': n ? `${text}, ${n}` : text }, () => way.pick(to), bake(pic, 2.4), text, ...(n ? [h('span', { class: 'bd', 'aria-hidden': 'true' }, String(n))] : [])));
  const line = (list: string, text: string) => keep.of(list, '', () => button('ph-mr', { 'data-go': list }, () => way.pick({ list }), h('span', { class: 'm' }), h('b', {}, text), h('small', { 'aria-hidden': 'true' }, '›')));
  function draw(s: State) {
    if (!open) return;
    const now = Date.now(), all = chats(s, born, bakerId()), words = field.value.trim();
    if (words) {
      const l = Object.values(inbox(all, words)).flat().sort((a, b) => b.at - a.at).slice(0, FOUND);
      lineUp(body, l.length ? l.map((c) => row(c, now, true)) : [keep.of('none', '', () => h('p', { class: 'ph-none' }, 'Nothing found'))]); keep.end(); return;
    }
    const got = inbox(all), asks = got.needs.length + Number(s.threads.some((t) => t.id === bakerId() && t.status === 'needs'));
    lineUp(body, [
      keep.of('baker', String(asks), () => button('ph-mr bk', { 'data-k': 'baker' }, way.home, h('span', { class: 'm' }, bake('agent', 2)), h('b', {}, 'Baker'), h('small', {}, asks ? `${asks} waiting` : ''))),
      ...(got.needs.length ? [title('needs', 'Needs You', { list: 'needs' }), ...got.needs.slice(0, FIRST).map((c) => row(c, now, false))] : []),
      ...(got.working.length ? [title('working', 'Working', { list: 'working' }), ...got.working.slice(0, FIRST).map((c) => row(c, now, false))] : []), line('agents', 'Agents'),
      title('recents', 'Recents'), ...[...got.done, ...got.idle].sort((a, b) => b.at - a.at).slice(0, RECENT).map((c) => row(c, now, true)),
      line('all', 'All chats'),
      title('more', 'More'),
      (() => {
        const tiles = keep.of('tiles', '', () => h('div', { class: 'ph-tiles' })), waits = all.filter((c) => c.pics).length;
        lineUp(tiles, [tile('projects', 'Projects', { list: 'projects' }, 'folder'), ...PAPERS.filter(([k]) => papersHere(k)).map(([k, at, text]) => tile(k, text, { [at]: '' })),
          tile('pictures', 'Pictures', { list: 'pics' }, 'image', waits), tile('jobs', 'Jobs', { jobs: true }, 'issue')]);
        return tiles;
      })(),
    ]);
    keep.end();
  }
  return { els: [veil, el], draw, show(on: boolean) { if (on === open) return; open = on; veil.hidden = el.hidden = !on; search(false); body.scrollTop = 0; if (!on) body.replaceChildren(); } };
}
