// Terminals on the phone: a space's list, and one terminal over the whole screen. The shells run on the Mac this page came from; desk/phone-door.ts says what may be asked, and only with the Mac's switch on.
//   termsScreen(ui, space, name)            the terminals of a space by name, + for a new one
//   termScreen(ui, space, name, id, title)  one of them: xterm, one row of keys the phone's keyboard lacks, Close (pressed twice)
// The phone's size counts while a terminal is open here; the Mac's comes back when it is closed or the phone is put away (desk/host-link.ts, hold).
// What was typed while the line broke is not sent again: nobody knows whether it arrived.
import { h, lineUp } from './el.ts';
import { doorTerm } from './phone-doors.ts';
import { isReply, THEME } from './term-core.ts';

export interface Ui { head(title: string, sub: string, ...right: HTMLElement[]): HTMLElement; button(cls: string, props: Record<string, string>, act: () => void, ...kids: (Node | string)[]): HTMLElement; icon(name: string, label: string, act: () => void): HTMLElement; open(id: string, title: string): void; back(): void }
interface Part { el: HTMLElement; draw(): void; dispose(): void }
const OFF = 'Turn on at the Mac';
const line = (cls: string, role: string) => { const el = h('div', { class: cls, role, hidden: '' }); return { el, say: (t: string) => { el.hidden = !t; if (el.textContent !== t) el.textContent = t; } }; };

export function termsScreen(ui: Ui, space: string, name: string): Part {
  const card = h('div', { class: 'ph-card' }), none = h('p', { class: 'ph-none', hidden: '' }, 'No terminals'), err = line('ph-terr', 'alert'), rows = new Map<string, HTMLElement>();
  let busy = false, gone = false;
  const plus = ui.icon('plus', 'New terminal', () => {
    if (busy) return; busy = true; plus.setAttribute('disabled', ''); err.say('');
    void doorTerm({ op: 'new', space }).then((r) => { busy = false; plus.removeAttribute('disabled'); if (gone) return; if (r.ok) ui.open(r.data.id, r.data.name); else err.say(r.error ?? 'It did not start'); });
  });
  const read = async () => {
    if (document.hidden) return;
    const r = await doorTerm({ op: 'list', space }); if (gone || busy) return;
    const list = r.ok ? r.data as { id: string; name: string }[] : []; err.say(r.ok ? '' : r.status ? r.error ?? '' : 'No connection'); if (!r.ok && !r.status) return;
    lineUp(card, list.map((t) => { const k = `${t.id} ${t.name}`; if (!rows.has(k)) rows.set(k, ui.button('ph-pj', { 'data-term': t.id }, () => ui.open(t.id, t.name), h('b', {}, t.name), h('small', {}, '›'))); return rows.get(k)!; }));
    card.hidden = !list.length; none.hidden = !!list.length || !r.ok;
  };
  const every = setInterval(() => { void read(); }, 5000); void read(); card.hidden = true;
  return { el: h('div', { class: 'ph-page' }, ui.head('Terminals', name, plus), h('div', { class: 'ph-body' }, err.el, card, none)), draw() {}, dispose() { gone = true; clearInterval(every); } };
}

const load = () => Promise.all([import('./vendor/xterm/xterm.js' as string), import('./vendor/xterm/addon-fit.js' as string), import('./vendor/xterm/addon-unicode11.js' as string)]);
const bytes = (d: string) => Uint8Array.from(atob(d), (c) => c.charCodeAt(0));
const PIECE = 16000, ARROWS: Record<string, string> = { '←': 'D', '↑': 'A', '↓': 'B', '→': 'C' }, SAID: Record<string, string> = { '←': 'Left', '↑': 'Up', '↓': 'Down', '→': 'Right' };

export function termScreen(ui: Ui, space: string, name: string, id: string, title: string): Part {
  const box = h('div', { class: 'ph-tx' }), note = line('ph-tn', 'status');
  let term: any = null, es: EventSource | null = null, gone = false, over = false, live = false, tries = 0, again: ReturnType<typeof setTimeout> | undefined, old = 0, ctrl = false, out = '', sending = false;

  // ---- what goes out: one call at a time, in order. What is typed meanwhile goes with the next.
  const lost = () => { out = ''; live = false; es?.close(); es = null; clearTimeout(again); if (gone || over || document.hidden) return; note.say(tries ? 'No connection' : 'Connecting'); again = setTimeout(() => { void check(); }, Math.min(10000, 500 * 2 ** tries++)); };
  const flush = async () => {
    if (sending) return; sending = true;
    while (out && live) {
      let n = Math.min(PIECE, out.length); if (n < out.length && /[\ud800-\udbff]/.test(out[n - 1]!)) n--;   // never half of one character
      const d = out.slice(0, n), r = await doorTerm({ op: 'in', id, d });
      if (r.status === 429) { await new Promise((w) => setTimeout(w, 1000)); continue; }
      if (!r.ok) { lost(); break; }
      out = out.slice(n);
    }
    sending = false;
  };
  const type = (d: string) => { if (!live) return; if (ctrl) { sticky(false); const c = d.length === 1 ? d.toUpperCase().charCodeAt(0) : 0; if (c >= 64 && c < 96) d = String.fromCharCode(c & 31); else if (d === ' ') d = '\0'; else if (/^\x1b[[O][A-D]$/.test(d)) d = `\x1b[1;5${d[2]}`; } out += d; void flush(); };
  const size = () => { if (live && term) void doorTerm({ op: 'size', id, cols: term.cols, rows: term.rows }).then((r) => { if (!r.ok && r.status !== 429 && live) lost(); }); };

  // ---- the line. It comes back by itself, with what was printed meanwhile.
  const end = (why: string) => { over = true; live = false; es?.close(); es = null; clearTimeout(again); note.say(why); };
  const check = async () => {
    const r = await doorTerm({ op: 'list', space }); if (gone || over || es) return;
    if (r.ok) { if (r.data.some((t: { id: string }) => t.id === id)) open(); else end('Ended'); }
    else if (r.error === OFF) end(OFF); else { tries ||= 1; lost(); }
  };
  const open = () => {
    if (es || gone || over || !term || document.hidden) return;
    const s = es = new EventSource(`/live/term?space=${encodeURIComponent(space)}&id=${encodeURIComponent(id)}`);
    s.onopen = () => { live = true; size(); };
    s.onerror = () => { if (es === s) lost(); };
    s.onmessage = (e) => {
      if (es !== s) return; const m = JSON.parse(e.data);
      if (m.code !== undefined) { if (m.code < 0) lost(); else end('Ended'); return; }
      if (m.replay === undefined) { term.write(bytes(m.d)); return; }
      note.say(''); tries = 0; old++; term.reset(); term.write(bytes(m.replay), () => { old--; });   // what old output asked is not answered again: the answer would be typed into the prompt
    };
  };
  const seen = () => { if (document.hidden) { es?.close(); es = null; live = false; out = ''; clearTimeout(again); } else if (!es && !over) { clearTimeout(again); tries = 0; void check(); } };
  document.addEventListener('visibilitychange', seen); addEventListener('online', seen);
  const beat = setInterval(size, 20000);   // the door ends a stream whose page says nothing for a minute

  // ---- the keys
  const key = (label: string, text: string, act: () => void) => { const b = ui.button('cb-i ph-tk', { 'aria-label': label, 'data-key': label }, act, text); b.addEventListener('mousedown', (e) => e.preventDefault()); return b; };   // the keyboard stays as it is
  const press = (d: string) => { term?.scrollToBottom(); type(d); };
  const ctl = key('Ctrl', 'Ctrl', () => sticky(!ctrl)), sticky = (on: boolean) => { ctrl = on; ctl.setAttribute('aria-pressed', String(on)); };
  const arrow = (to: string) => `\x1b${term?.modes.applicationCursorKeysMode ? 'O' : '['}${to}`;
  const paste = async () => { let t = ''; try { t = await navigator.clipboard.readText(); } catch { note.say('Paste is not allowed'); setTimeout(() => { if (live) note.say(''); }, 3000); } if (t) term?.paste(t); };
  const keys = h('div', { class: 'ph-tks', role: 'toolbar', 'aria-label': 'Keys' }, key('Esc', 'Esc', () => press('\x1b')), key('Tab', 'Tab', () => press('\t')), ctl, ...Object.entries(ARROWS).map(([c, to]) => key(SAID[c]!, c, () => press(arrow(to)))), ...['|', '/', '-'].map((c) => key(c, c, () => press(c))), key('Paste', 'Paste', () => { void paste(); }), key('Copy', 'Copy', () => copy()));
  sticky(false);

  // ---- copy: the text as text, so the phone's own selection works on it
  function copy() {
    if (!term) return; const b = term.buffer.active; let text = '';
    for (let i = Math.max(0, b.length - 2000); i < b.length; i++) { const l = b.getLine(i); text += `${l.isWrapped || !text ? '' : '\n'}${l.translateToString(!b.getLine(i + 1)?.isWrapped)}`; }
    const pre = h('pre', { tabindex: '0' }, text.trimEnd()), all = ui.button('k-btn', { 'data-k': 'copy-all' }, () => { void navigator.clipboard.writeText(pre.textContent!).then(() => { all.textContent = 'Copied'; }, () => { getSelection()?.selectAllChildren(pre); }); }, 'Copy all');
    const over_ = h('div', { class: 'ph-tc' }, pre, h('div', { class: 'ph-tcb' }, all, ui.button('k-btn go', { 'data-k': 'copy-done' }, () => over_.remove(), 'Done')));
    el.append(over_); pre.scrollTop = pre.scrollHeight;
  }

  // ---- a finger scrolls back; in a program that takes the whole screen it presses the arrows. ponytail: it stops with the finger, no glide
  let y = 0, moved = false;
  box.addEventListener('touchstart', (e) => { y = e.touches[0]!.clientY; moved = false; }, { passive: true });
  box.addEventListener('touchmove', (e) => {
    if (!term) return; const tall = box.clientHeight / term.rows, n = Math.trunc((e.touches[0]!.clientY - y) / tall); if (!n) return;
    e.preventDefault(); moved = true; y += n * tall;
    if (term.buffer.active.type === 'alternate') type(arrow(n > 0 ? 'A' : 'B').repeat(Math.abs(n))); else term.scrollLines(-n);
  }, { passive: false });
  box.addEventListener('click', () => { if (!moved) term?.focus(); });

  let sure = false;
  const shut = ui.button('k-btn ph-tq', { 'aria-label': 'Close', 'data-k': 'close' }, () => {
    if (over) { ui.back(); return; }
    if (!sure) { sure = true; shut.textContent = 'Close?'; setTimeout(() => { sure = false; shut.textContent = '✕'; }, 5000); return; }
    void doorTerm({ op: 'close', id }).then((r) => { if (gone) return; if (r.ok) ui.back(); else note.say(r.error ?? 'No connection'); });
  }, '✕');
  const el = h('div', { class: 'ph-page deep ph-term' }, h('link', { rel: 'stylesheet', href: '/vendor/xterm/xterm.css' }), ui.head(title, name, shut), note.el, box, keys);
  note.say('Connecting');
  let ro: ResizeObserver | null = null, told: ReturnType<typeof setTimeout> | undefined;
  void Promise.all([load(), new Promise((r) => { const l = el.querySelector('link')!; l.onload = l.onerror = r; })]).then(([[x, f, u]]) => {
    if (gone) return;
    term = new x.Terminal({ fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace", fontSize: 13, lineHeight: 1.2, cursorBlink: false, allowProposedApi: true, scrollback: 5000, theme: THEME });
    const fit = new f.FitAddon(); term.loadAddon(fit); term.loadAddon(new u.Unicode11Addon()); term.unicode.activeVersion = '11'; term.open(box);
    // A shell the Mac's page has open is answered there; two answers would be one too many. One made here is answered here.
    term.onData((d: string) => { if (isReply(d) ? !old && id.startsWith('phone/') : true) type(d); });
    term.onResize(() => { clearTimeout(told); told = setTimeout(size, 150); });
    ro = new ResizeObserver(() => { try { fit.fit(); } catch { /* not laid out */ } }); ro.observe(box); fit.fit(); open();
  }, () => { if (!gone) end('It did not load'); });
  return { el, draw() {}, dispose() { gone = true; es?.close(); es = null; live = false; clearTimeout(again); clearTimeout(told); clearInterval(beat); ro?.disconnect(); document.removeEventListener('visibilitychange', seen); removeEventListener('online', seen); term?.dispose(); } };
}
