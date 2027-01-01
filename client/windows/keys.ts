// Keys: the owner's own keys, how each is, and which projects of this Mac use it. The makers in use come first, the rest behind a search. The key is never here: it is entered in a window
// of the app (desk/key-app.mjs), which this page asks through the shell (keys.app), and the app answers with slot, state, kept and works.
// Which projects use it is no secret: the desk's server reads and sets it (/live/keys). In a browser there is no app to enter a key in.
import { inApp } from '../web-pane.ts';
import { connect, el, on, send } from './window.ts';
import { listOf, only, onKey, PROPOSED, runs, SAYS, stateOf } from './keys-core.ts';
import type { Listed, Slot, Told } from './keys-core.ts';

const app = document.getElementById('app');
if (app) {
  const own = inApp();
  // what the app said of each slot, by its name; the slots and their makers as the engine names them, Anthropic until it answers
  const told: Record<string, Told> = {}; let listed: Listed = {}, wrong = '', busy = '';
  const slots = (): Slot[] => listed.slots?.length ? listed.slots : [{ slot: 'anthropic', held: false, projects: [], maker: 'Anthropic', name: 'Claude Code' }];
  const read = async () => { listed = await fetch('/live/keys').then((r) => r.json()).catch(() => ({ error: 'The desk did not answer' })); wrong = listed.error ?? ''; paint(); };
  const put = async (slot: string, ids: Set<string>) => {
    busy = slot; paint();
    const r = await fetch('/live/keys', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slot, projects: [...ids] }) }).then((x) => x.json()).catch(() => ({ ok: false, error: 'The desk did not answer' }));
    busy = ''; wrong = r?.ok ? '' : String(r?.error || 'It did not work'); await read();
  };
  const part = (s: Slot, brief = false) => {
    const k = told[s.slot] ?? {}, maker = s.maker ?? s.slot, [word, how] = stateOf(k, maker), set = k.state === 'here', ids = onKey(listed, s.slot);
    const buttons = own ? [el('button', { class: 'k-btn sm go', type: 'button', onclick: () => send({ t: 'keys.app', go: 'key', slot: s.slot }) }, set ? SAYS.replace : SAYS.enter),
      set ? el('button', { class: 'k-btn sm ghost', type: 'button', onclick: () => send({ t: 'keys.app', go: 'remove', slot: s.slot }) }, SAYS.remove) : null] : [];
    const models = s.runs?.length ? el('p', { class: 'ky-say' }, runs(s.runs)) : null;
    return [
      el('section', { class: 'ky-slot', 'aria-label': maker },
        el('div', { class: 'ky-row' }, el('span', { class: 'ky-nm' }, maker), own && word ? el('span', { class: `ky-st ${how}` }, word) : null, el('span', { class: 'ky-bt' }, ...buttons)),
        own ? null : el('p', { class: 'ky-say' }, SAYS.browser), models),
      brief ? null : el('section', { class: 'ky-pr', 'aria-label': `${SAYS.projects}: ${maker}` },
        el('h2', {}, SAYS.projects), el('p', { class: 'ky-say' }, only(s.name ?? s.slot)),
        el('ul', {}, (listed.projects ?? []).map((p) => el('li', {}, el('label', {},
          el('input', { type: 'checkbox', checked: ids.has(p.id) || null, disabled: busy ? true : null, onchange: (e: Event) => { const n = new Set(ids); if ((e.target as HTMLInputElement).checked) n.add(p.id); else n.delete(p.id); void put(s.slot, n); } }),
          el('span', {}, p.title ?? p.id))))))].filter((x) => x !== null);
  };
// the search stays in the page while the rest is painted anew, so it keeps its text and the cursor. What is typed goes nowhere and is not said back: a key may be pasted here by mistake
  const above = el('div', {}), below = el('div', { role: 'status' }), find = el('input', { class: 'k-find ky-find', type: 'search', placeholder: PROPOSED.find, 'aria-label': PROPOSED.find, autocomplete: 'off', spellcheck: 'false', oninput: () => paint() }) as HTMLInputElement;
  app.replaceChildren(above, find, below);
  function paint() {
    const { list, more, found } = listOf(slots(), told, find.value);
    above.replaceChildren(...(wrong ? [el('p', { class: 'ky-say bad ky-wrong', role: 'alert' }, wrong)] : []), ...list.flatMap((s) => part(s)));
    find.hidden = !more; below.replaceChildren(...(found.length ? found.flatMap((s) => part(s, true)) : more && find.value.trim() ? [el('p', { class: 'ky-say ky-wrong' }, PROPOSED.none)] : []));
  }
  on('keys', (m) => { const k = m.k as Told | null; if (k && typeof k.slot === 'string') { told[k.slot] = k; paint(); void read(); } });
  connect();
  if (own) send({ t: 'keys.app', go: 'keys' });
  paint(); void read();
}
