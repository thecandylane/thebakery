// The phones in the control center (desk/phone-door.ts): which may come in, which may have this Mac's terminals, Remove, Add phone with its code and its QR code, and whether Tailscale serves the door.
// What cannot be taken back is pressed twice: turning it on writes this Mac's name into the public list of certificates, for good.
import { h } from './tiles.ts';
import { post } from './live-bridge.ts';
import { qrEl } from './qr.ts';
import { ago } from './units.ts';

interface Phones { phones: { id: string; name: string; made: number; seen: number; term?: boolean }[]; serve: 'on' | 'off' | 'taken' | ''; error?: string; url?: string; until?: number; code?: string }

export function phoneTile(): HTMLElement {
  const el = h('div', { class: 'cc-mod cc-phone', 'data-mod': 'phone' });
  let s: Phones | null = null, code = '', until = 0, busy = '', wrong = '', asked = '', sig = '';
  const left = () => Math.max(0, Math.ceil((until - Date.now()) / 1000));
  const ask = async (op: string, more: object = {}) => {
    if (busy) return; busy = op; if (op !== 'list') { wrong = ''; asked = ''; paint(); }
    const r = await post('phone', { op, ...more }); busy = '';
    if (r.ok) { s = r.data as Phones; if (s.code) code = s.code; until = s.until ?? 0; if (!until) code = ''; } else if (op !== 'list') wrong = r.error ?? 'It did not work';
    paint();
  };
  const btn = (k: string, text: string, look: string, f: () => void, name = text) => { const b = h('button', { class: `k-btn sm ${look}`, type: 'button', 'data-k': k, 'aria-label': name, ...(busy && busy !== 'list' ? { disabled: '' } : {}) }, text); b.addEventListener('click', f); return b; };
  const twice = (k: string, text: string, sure: string, f: () => void, name?: string) => (asked === k ? btn(k, sure, 'stop', f, sure) : btn(k, text, 'ghost', () => { asked = k; paint(); setTimeout(() => { if (asked === k) { asked = ''; paint(); } }, 5000); }, name));
  function paint() {
    const now = JSON.stringify([s, code, busy === 'list' ? '' : busy, wrong, asked, s?.phones.map((p) => ago(p.seen))]);
    const t = el.querySelector('.ph-left'); if (t) t.textContent = `${Math.floor(left() / 60)}:${String(left() % 60).padStart(2, '0')}`;
    if (now === sig) return; sig = now;
    const at = document.activeElement as HTMLElement | null, had = el.contains(at) ? at!.dataset.k : '';
    const rows: Node[] = [h('div', { class: 'ph-row' }, h('span', { class: 'cc-l' }, 'Phone'), h('span', { class: 'ph-act' }, ...(!s ? [] : s.serve === 'on' ? [...(code ? [] : [btn('ph-add', 'Add phone', 'go', () => void ask('add'))]), twice('ph-off', 'Turn off', 'Turn off?', () => void ask('off'))] : s.serve === 'off' && asked !== 'ph-on' ? [btn('ph-on', busy === 'on' ? 'Turning on' : 'Turn on', 'ghost', () => { asked = 'ph-on'; paint(); })] : [])))];
    if (asked === 'ph-on') rows.push(h('div', { class: 'ph-row warn' }, h('span', { class: 'n' }, "Puts this Mac's name on a public list, for good"), h('span', { class: 'ph-act' }, btn('ph-yes', 'Turn on', 'warn', () => void ask('on')), btn('ph-no', 'Cancel', 'ghost', () => { asked = ''; paint(); }))));
    const bad = wrong || s?.error || (s?.serve === 'taken' ? 'Tailscale serves something else there' : ''); if (bad) rows.push(h('div', { class: 'ph-row bad', role: 'alert' }, bad));
    if (code && s?.url) rows.push(h('div', { class: 'ph-in' }, qrEl(s.url, `Address ${s.url}`), h('div', {}, h('b', { class: 'ph-code', 'data-k': 'ph-code' }, `${code.slice(0, 4)}-${code.slice(4)}`), h('span', { class: 'ph-left' }, ''), btn('ph-shut', 'Cancel', 'ghost', () => void ask('shut')))));
    // Terminals: off until it is turned on here, for one phone. A phone that has the page of another machine has no such line.
    const terms = (p: Phones['phones'][number]) => { const b = h('button', { class: 'k-sw', type: 'button', role: 'switch', 'data-k': `ph-t-${p.id}`, 'aria-checked': String(p.term), 'aria-label': `Terminals on ${p.name}`, ...(busy && busy !== 'list' ? { disabled: '' } : {}) }); b.addEventListener('click', () => void ask('term', { id: p.id, on: !p.term })); return h('div', { class: 'ph-row ph-t' }, h('span', { class: 'n' }, 'Terminals'), b); };
    for (const p of s?.phones ?? []) rows.push(h('div', { class: 'ph-row' }, h('span', { class: 'n' }, p.name), h('span', { class: 'mut' }, ago(p.seen)), twice(`ph-x-${p.id}`, 'Remove', 'Remove?', () => void ask('remove', { id: p.id }), `Remove ${p.name}`)), ...(p.term === undefined ? [] : [terms(p)]));
    el.replaceChildren(...rows);
    const l = el.querySelector('.ph-left'); if (l) l.textContent = `${Math.floor(left() / 60)}:${String(left() % 60).padStart(2, '0')}`;
    if (had) ([...el.querySelectorAll('[data-k]')] as HTMLElement[]).find((e) => e.dataset.k === (had === 'ph-on' ? 'ph-yes' : had))?.focus({ preventScroll: true });
  }
  // Asked only while it is on the screen: at once when it comes there, every two seconds while a code is out, else every ten.
  let last = 0;
  setInterval(() => {
    if (!el.isConnected || document.hidden || !(el.checkVisibility?.() ?? true)) { last = 0; return; }
    if (code) paint();
    if (Date.now() - last >= (code ? 2000 : 10000)) { last = Date.now(); void ask('list'); }
  }, 500);
  paint();
  return el;
}
