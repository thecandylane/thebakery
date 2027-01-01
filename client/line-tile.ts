// The website in the control center (desk/line.ts): connect this computer to it, the one switch, let a browser in by the number it shows, and the browsers that are in, each with Remove.
import { h } from './tiles.ts';
import { post } from './live-bridge.ts';
import { ago } from './units.ts';
import type { LineView } from '../desk/line.ts';

export function lineTile(): HTMLElement {
  const el = h('div', { class: 'cc-mod cc-phone', 'data-mod': 'line' });
  let s: LineView | null = null, busy = '', wrong = '', asked = '', sig = '', until = 0;
  const field = h('input', { class: 'k-find sm', 'data-k': 'ln-n', 'aria-label': 'Number', placeholder: '000 000', maxlength: '9', inputmode: 'numeric', autocomplete: 'off', spellcheck: 'false' }) as HTMLInputElement;
  const left = () => Math.max(0, Math.ceil((until - Date.now()) / 1000)), clock = () => `${Math.floor(left() / 60)}:${String(left() % 60).padStart(2, '0')}`;
  const ask = async (op: string, more: object = {}) => {
    if (busy && busy !== 'list') return; busy = op; if (op !== 'list') { wrong = ''; asked = ''; paint(); }
    const r = await post('line', { op, ...more }); if (busy === op) busy = '';
    if (r.ok) { s = r.data as LineView; until = s.until ?? 0; if (!s.asks) field.value = ''; } else if (op !== 'list') { wrong = r.error ?? 'It did not work'; if (op === 'number') field.value = ''; void ask('list'); }
    paint();
  };
  const off = (): Record<string, string> => (busy && busy !== 'list' ? { disabled: '' } : {});
  const btn = (k: string, text: string, look: string, f: () => void, name = text) => { const b = h('button', { class: `k-btn sm ${look}`, type: 'button', 'data-k': k, 'aria-label': name, ...off() }, text); b.addEventListener('click', f); return b; };
  const twice = (k: string, text: string, f: () => void, name = text) => (asked === k ? btn(k, `${text}?`, 'stop', f, `${name}?`) : btn(k, text, 'ghost', () => { asked = k; paint(); setTimeout(() => { if (asked === k) { asked = ''; paint(); } }, 5000); }, name));
  const row = (look: string, ...l: Node[]) => h('div', { class: `ph-row${look}` }, ...l), says = (t: string) => row('', h('span', { class: 'n' }, t));
  const letIn = () => { if (field.value.trim()) void ask('number', { number: field.value }); };
  field.addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter') letIn(); });
  function paint() {
    const now = JSON.stringify([s, busy === 'list' ? '' : busy, wrong, asked, s?.browsers.map((b) => ago(b.seen))]), t = el.querySelector('.ph-left'); if (t) t.textContent = clock();
    if (now === sig) return; sig = now;
    const at = document.activeElement as HTMLElement | null, had = el.contains(at) ? at!.dataset.k : '';
    const sw = h('button', { class: 'k-sw', type: 'button', role: 'switch', 'data-k': 'ln-on', 'aria-checked': String(!!s?.on), 'aria-label': 'Website', ...off() }); sw.addEventListener('click', () => void ask(s?.on ? 'off' : 'on'));
    const rows: Node[] = [row('', h('span', { class: 'cc-l' }, 'Website'), h('span', { class: 'ph-act' }, ...(!s ? [] : s.joined ? [sw] : s.code ? [] : [btn('ln-join', 'Connect', 'go', () => void ask('join'))])))];
    const bad = wrong || s?.error; if (bad) rows.push(h('div', { class: 'ph-row bad', role: 'alert' }, bad));
    if (s?.code) rows.push(says('Type this code on the website'), row('', h('b', { class: 'ph-code', 'data-k': 'ln-code' }, s.code), h('span', { class: 'ph-left' }, clock()), btn('ln-shut', 'Cancel', 'ghost', () => void ask('shut'))));
    else if (s?.on && s.state === 'calling') rows.push(says('Connecting'));
    else if (s?.on && s.state === 'here') {
      if (s.asks) rows.push(says(`${s.asks.name}. Type the number it shows`), row('', field, btn('ln-in', 'Let in', 'go', letIn), btn('ln-shut', 'Cancel', 'ghost', () => void ask('shut'))));
      else if (s.until) rows.push(says('Now open this computer on the website'), row('', h('span', { class: 'ph-left n' }, clock()), btn('ln-shut', 'Cancel', 'ghost', () => void ask('shut'))));
      else rows.push(row('', h('span', { class: 'n' }, s.browsers.length ? 'Browsers' : 'No browser is let in'), btn('ln-open', 'Let a browser in', 'go', () => void ask('open'))));
    }
    for (const b of s?.browsers ?? []) rows.push(row('', h('span', { class: 'n' }, b.name), h('span', { class: 'mut' }, b.here ? 'here' : ago(b.seen)), twice(`ln-x-${b.id}`, 'Remove', () => void ask('remove', { id: b.id }), `Remove ${b.name}`)));
    if (s?.joined && !s.on) rows.push(row('', h('span', { class: 'n' }, ''), twice('ln-forget', 'Disconnect', () => void ask('forget'))));
    el.replaceChildren(...rows);
    if (had) ([...el.querySelectorAll('[data-k]')] as HTMLElement[]).find((e) => e.dataset.k === had)?.focus({ preventScroll: true });
  }
  // Asked only while it is on the screen: every two seconds while a code or a browser is waited for, else every ten.
  let last = 0;
  setInterval(() => {
    if (!el.isConnected || document.hidden || !(el.checkVisibility?.() ?? true)) { last = 0; return; }
    if (until) paint();
    if (Date.now() - last >= (until || s?.state === 'calling' ? 2000 : 10000)) { last = Date.now(); void ask('list'); }
  }, 500);
  paint();
  return el;
}
