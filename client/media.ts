// Sounds, videos, pictures and pdf files in the page: the player, and the large view of each. The desk sends them (desk/media.ts), by ranges, so a player can jump. Loaded when the first one is shown (rich.ts), on a phone as a script of its own.
// Nothing plays by itself, one plays at a time in all windows, the speaker switch silences them, and one that leaves the page stops.
import { h } from './el.ts';
import { urlOf } from './rich.ts';

export type Kind = 'audio' | 'video' | 'image' | 'pdf' | 'page' | 'text' | '';   // page and text: by the name, and shown as words or in the sealed frame only
export interface Seen { kind: Kind; size: number; tag?: string; error?: string }   // tag: this very content
const kindOf = (type: string): Kind => (/^(audio|video|image)\//.exec(type)?.[1] as Kind) ?? (type.startsWith('application/pdf') ? 'pdf' : '');
const nameOf = (path: string): string => path.split('/').pop() || path;
export const time = (s: number): string => { const n = Number.isFinite(s) && s > 0 ? Math.floor(s) : 0, m = Math.floor(n / 60), two = (x: number) => String(x).padStart(2, '0'); return m >= 60 ? `${Math.floor(m / 60)}:${two(m % 60)}:${two(n % 60)}` : `${m}:${two(n % 60)}`; };
export const size = (n: number): string => (n < 1000 ? `${n} B` : n < 1e6 ? `${Math.round(n / 1000)} KB` : n < 1e9 ? `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB` : `${(n / 1e9).toFixed(1)} GB`);

const CSS = `
.mp { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; max-width: 560px; box-sizing: border-box; margin: 4px 0 8px; padding: 6px 8px; background: #05052E; border: 1px solid rgba(85, 255, 255, .35); color: #fff }
.mp[hidden], .mp [hidden] { display: none }
.mp .nm { flex: 1 1 120px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.mp .tm, .mp .mt { flex: none; color: var(--mute, #B8C9E0); font-variant-numeric: tabular-nums } .mp .mt { color: #FFFF55 }
.mp input { flex: 1 1 100%; min-width: 0; height: 16px; margin: 0; accent-color: #55FFFF; cursor: pointer }
.mp .play { flex: none; width: 34px; padding: 0; justify-content: center; text-align: center } :is(.mp, .mv-h) a.k-btn { text-decoration: none }
.mp video { flex: 1 1 100%; min-width: 0; max-height: 360px; background: #000 }
.mp .no { flex: 1 1 100%; color: #FF8A8A }
.mv { display: flex; flex-direction: column; width: 100%; height: 100%; min-height: 0; box-sizing: border-box; color: #fff; background: #05052E }
.mv-b { flex: 1; min-height: 0; overflow: auto; display: grid; place-items: center; padding: 12px; overscroll-behavior: contain; -webkit-overflow-scrolling: touch }
.mv-b > img { max-width: 100%; max-height: 100%; object-fit: contain } .mv-b > img.full { max-width: none; max-height: none; place-self: start }
.mv-b > .mp { width: 100%; max-width: 900px; margin: 0 } .mv-b > .mp video { max-height: calc(100vh - 220px) }
.mv-b.pages { display: block; background: #20204A } .mv-pg { display: block; width: 100%; max-width: 1000px; margin: 0 auto 12px; background: #fff; box-shadow: 0 1px 6px #000 } .mv-pg img { display: block; width: 100%; height: 100% }
.mv-h { flex: none; display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-bottom: 1px solid rgba(85, 255, 255, .35) } .mv-h .nm { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.mv-o { position: fixed; inset: 0; z-index: 9500; padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom); background: #05052E }
.mo { max-width: 560px; margin: 4px 0 8px } .mo > .mp { margin: 0 } .mo-t { margin: 0 0 4px; overflow-wrap: anywhere } .mo-p { display: block; padding: 0; border: 0; background: none; cursor: pointer } .mo-p img { display: block; max-width: 100%; max-height: 320px }
.mv iframe { flex: 1; min-height: 0 } .mv-b > pre { place-self: start; margin: 0; max-width: 100%; white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; -webkit-user-select: text }
.ml { padding: 8px } .ml-r { padding: 8px 0; border-bottom: 1px solid rgba(85, 255, 255, .25) } .ml-r .nm { color: #fff; overflow-wrap: anywhere } .ml-r > div { margin-bottom: 4px } .ml-m { color: var(--mute, #B8C9E0) } .ml-b { display: flex; flex-wrap: wrap; gap: 8px } .ml-b a { text-decoration: none } .ml .no { color: #FF8A8A }
.mv > .ml { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain }
.ph .mp .nm { flex-basis: 70px } .ph .ml .k-btn { min-height: 44px; min-width: 44px } .ph .mp .play { width: 48px } .ph :is(.mp, .mv-h) .k-btn { min-height: 44px; min-width: 44px } .ph .mp input { height: 32px }
`;
function look(): void { if (!document.getElementById('media-css')) { const s = h('style', { id: 'media-css' }, CSS); document.head.append(s); } }

// ---- where the bytes come from
// On a phone a file may lie behind another machine's door, which wants a key that no <audio> can send: then it is fetched whole (phone-doors.ts).
const looked = new Map<string, { at: number; v: Promise<Seen> }>();
// What a file is, from the desk's answer for its first byte.
export function look1(src: string, fresh = false): Promise<Seen> {
  const had = looked.get(src); if (!fresh && had && Date.now() - had.at < 20000) return had.v;
  const v = fetch(src, { headers: { Range: 'bytes=0-0' } }).then(async (r): Promise<Seen> => {
    if (!r.ok) return { kind: '', size: 0, error: r.status === 413 ? String((await r.json().catch(() => null))?.error ?? 'Too big') : r.status === 404 ? 'not found' : 'The desk did not answer' };
    void r.body?.cancel().catch(() => {});
    return { kind: kindOf(r.headers.get('Content-Type') ?? ''), size: Number(/\/(\d+)$/.exec(r.headers.get('Content-Range') ?? '')?.[1] ?? r.headers.get('Content-Length')) || 0, tag: r.headers.get('ETag') ?? '' };
  }).catch((): Seen => ({ kind: '', size: 0, error: 'The desk did not answer' }));
  looked.set(src, { at: Date.now(), v }); if (looked.size > 200) looked.delete(looked.keys().next().value!);
  void v.then((x) => { if (x.error) looked.delete(src); });   // it may be made a moment later
  return v;
}
export function saveButton(src: string, name: string): HTMLElement {
  const a = h('a', { class: 'k-btn ghost sm', 'data-k': 'media-save', title: 'Save', href: `${src}&save=1`, download: nameOf(name) }, 'Save');
  if ((globalThis as { phoneMedia?: unknown }).phoneMedia) a.addEventListener('click', (e) => {
    if (a.href.startsWith('blob:')) return;
    e.preventDefault(); a.textContent = '…';
    void urlOf(`${src}&save=1`).then((u) => { a.href = u; a.textContent = 'Save'; a.click(); if (!u.startsWith('blob:')) a.href = `${src}&save=1`; }, () => { a.textContent = 'Failed'; });
  }, { once: true });
  return a;
}

// What an output opens as: its bytes say it (the desk's look at them), and for what is only text its name does.
const kindBy = (name: string, k: Kind): Kind => k || (/\.html?$/i.test(name) ? 'page' : /\.(txt|md|markdown|csv|tsv|json|jsonl|ya?ml|toml|xml|log|srt|vtt|css|js|ts|tsx|py|sh|sql|tex)$/i.test(name) ? 'text' : '');
const opens = (name: string): boolean => !!kindBy(name, '') || /\.(mp3|wav|m4a|mp4|m4v|ogg|oga|ogv|opus|flac|webm|png|jpe?g|gif|webp|svg|pdf)$/i.test(name);   // before its bytes are looked at
export type Seal = (source: string) => HTMLElement;   // rich.ts: a page in its sealed frame, an origin of its own with nothing of the desk's

// ---- one at a time, and the speaker
let now: HTMLMediaElement | null = null;
const line = typeof BroadcastChannel === 'function' ? new BroadcastChannel('bakery-media') : null;
line?.addEventListener('message', () => now?.pause());
// The saved setting itself: settings.ts brings the whole registry with it, too much for a phone.
const speaker = (): boolean => { try { return JSON.parse(localStorage.getItem('bakery.settings.v1') ?? 'null')?.sound !== false; } catch { return true; } };
const heard = new Set<() => void>();   // the players that stand in the page
for (const t of ['storage', 'bakery-sound']) globalThis.addEventListener?.(t, () => { for (const f of heard) f(); });

export function player(src: string, name: string, kind: 'audio' | 'video'): HTMLElement {
  look();
  const m: HTMLMediaElement = kind === 'video' ? h('video', { playsinline: '', preload: 'metadata' }) : new Audio(); if (kind === 'audio') m.preload = 'none';
  const play = h('button', { class: 'k-btn sm play', type: 'button', 'data-k': 'media-play', 'aria-label': 'Play', title: 'Play' }, '▶'), tm = h('span', { class: 'tm' }, '0:00'), mt = h('span', { class: 'mt', title: 'The speaker is off' }, 'Muted'), no = h('span', { class: 'no', role: 'alert' });
  const bar = h('input', { type: 'range', min: '0', max: '1000', value: '0', step: '1', 'aria-label': 'Time', 'data-k': 'media-seek' }), el = h('div', { class: 'mp', 'data-media-kind': kind, role: 'group', 'aria-label': name }, ...(kind === 'video' ? [m] : []), play, h('span', { class: 'nm', title: name }, nameOf(name)), mt, tm, saveButton(src, name), bar, no);
  no.hidden = true;
  let set: Promise<void> | null = null, drag = false, been = false;
  const load = () => (set ??= urlOf(src).then((u) => { m.src = u; }));
  const wrong = (t: string) => { no.textContent = t; no.hidden = !t; };
  const draw = () => {
    const d = Number.isFinite(m.duration) ? m.duration : 0, on = !m.paused;
    play.textContent = on ? '❚❚' : '▶'; for (const a of ['aria-label', 'title']) play.setAttribute(a, on ? 'Pause' : 'Play');
    tm.textContent = d ? `${time(m.currentTime)} / ${time(d)}` : time(m.currentTime); bar.disabled = !d;
    if (!drag) bar.value = String(d ? Math.round((m.currentTime / d) * 1000) : 0); bar.setAttribute('aria-valuetext', tm.textContent);
  };
  const sound = () => { if (been && !el.isConnected) { heard.delete(sound); return; } m.muted = !speaker(); mt.hidden = !m.muted; };
  heard.add(sound); sound();
  const toggle = () => {
    wrong(''); if (!m.paused) { m.pause(); return; }
    const go = () => m.play().catch((e) => { if ((e as Error).name !== 'AbortError') wrong('Cannot play this'); });
    // in the press itself when the address is known: a phone plays for a press and for nothing later
    if (!(globalThis as { phoneMedia?: unknown }).phoneMedia) { if (!m.src) m.src = src; void go(); } else void load().then(go, () => { set = null; wrong('The file did not come'); });
  };
  play.addEventListener('click', toggle); if (kind === 'video') { m.addEventListener('click', toggle); void load().catch(() => { set = null; }); }
  bar.addEventListener('input', () => { drag = true; if (Number.isFinite(m.duration)) tm.textContent = `${time((Number(bar.value) / 1000) * m.duration)} / ${time(m.duration)}`; });
  bar.addEventListener('change', () => { drag = false; if (Number.isFinite(m.duration)) m.currentTime = (Number(bar.value) / 1000) * m.duration; draw(); });
  m.addEventListener('play', () => { if (now && now !== m) now.pause(); now = m; line?.postMessage(1); });
  let left = 0;
  m.addEventListener('timeupdate', () => { if (el.isConnected) left = 0; else if (++left > 3) m.pause(); });   // a chat that is drawn anew puts it back within a moment
  for (const t of ['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata', 'durationchange', 'seeked']) m.addEventListener(t, () => { been = true; draw(); });
  m.addEventListener('error', () => { if (m.src) wrong('Cannot play this'); });
  draw(); return el;
}

// ---- the large view: a picture, the pages of a pdf, a player
export function view(src: string, name: string, kind: Kind, seal?: Seal): HTMLElement {
  look();
  if (kind === 'text' || (kind === 'page' && seal)) {
    const box = h('div', { class: 'mv-b' }, 'Opening…'), most = kind === 'page' ? 5e6 : 1e6;
    void fetch(src, { headers: { Range: `bytes=0-${most}` } }).then(async (r) => {
      if (!r.ok) throw new Error('The file did not come'); const b = await r.arrayBuffer(), t = new TextDecoder().decode(b.slice(0, most));
      if (kind === 'text') box.replaceChildren(h('pre', {}, t + (b.byteLength > most ? '\n…' : ''))); else if (b.byteLength > most) throw new Error('Too big to show'); else box.replaceWith(seal!(t));
    }).catch((e) => box.replaceChildren(String((e as Error).message)));
    return box;
  }
  if (kind === 'audio' || kind === 'video') return h('div', { class: 'mv-b' }, player(src, name, kind));
  if (kind === 'image') {
    const img = h('img', { alt: nameOf(name) }), box = h('div', { class: 'mv-b' }, img);
    img.addEventListener('click', () => img.classList.toggle('full')); img.addEventListener('error', () => box.replaceChildren('Cannot show this'));
    void urlOf(src).then((u) => { img.src = u; }, () => box.replaceChildren('The file did not come')); return box;
  }
  if (kind !== 'pdf') return h('div', { class: 'mv-b' }, 'No view for this file');
  // Each page is a picture the desk draws, fetched when it is near and let go when it is far.
  const box = h('div', { class: 'mv-b pages', tabindex: '0', 'aria-label': nameOf(name) }, 'Opening…'), held = new Map<Element, string>();
  const get = async (n: number): Promise<{ url: string; pages: number }> => { const r = await fetch(`${src}&page=${n}`); if (!r.ok) throw new Error(String((await r.json().catch(() => null))?.error ?? 'The page did not come')); return { url: URL.createObjectURL(await r.blob()), pages: Number(r.headers.get('X-Pages')) || 1 }; };
  const put = (at: HTMLElement, url: string) => { const old = held.get(at); if (old) URL.revokeObjectURL(old); held.set(at, url); at.replaceChildren(h('img', { src: url, alt: at.getAttribute('aria-label')! })); };
  void get(1).then(async ({ url, pages }) => {
    const first = h('img', { src: url }); await first.decode().catch(() => {});
    const ratio = `${first.naturalWidth || 210} / ${first.naturalHeight || 297}`, all = Array.from({ length: Math.min(pages, 3000) }, (_, i) => h('div', { class: 'mv-pg', style: `aspect-ratio: ${ratio}`, 'aria-label': `Page ${i + 1} of ${pages}`, role: 'group' }));
    box.replaceChildren(...all); if (all[0]) put(all[0], url);
    const near = new Set<Element>(), see = new IntersectionObserver((l) => {
      for (const e of l) {
        const at = e.target as HTMLElement, n = all.indexOf(at as HTMLDivElement) + 1;
        if (!e.isIntersecting) { near.delete(at); const old = held.get(at); if (old) { URL.revokeObjectURL(old); held.delete(at); at.replaceChildren(); } continue; }
        if (near.has(at)) continue; near.add(at); if (held.has(at)) continue;
        void get(n).then((p) => { if (near.has(at)) put(at, p.url); else URL.revokeObjectURL(p.url); }, () => { near.delete(at); at.replaceChildren('This page did not come'); });
      }
    }, { root: box, rootMargin: '1200px 0px' });
    for (const at of all) see.observe(at);
  }).catch((e) => box.replaceChildren(String((e as Error).message)));
  return box;
}
// Over the whole window, with its name, Save and Close.
export function large(src: string, name: string, kind: Kind, seal?: Seal): void { over(name, view(src, name, kind, seal), saveButton(src, name)); }
function over(name: string, body: HTMLElement, ...more: HTMLElement[]): void {
  look();
  const was = document.activeElement as HTMLElement | null, x = h('button', { class: 'k-btn sm', type: 'button', 'data-k': 'media-close' }, 'Close');
  const box = h('div', { class: 'mv-o', role: 'dialog', 'aria-modal': 'true', 'aria-label': nameOf(name), tabindex: '-1' }, h('div', { class: 'mv' }, h('div', { class: 'mv-h' }, h('span', { class: 'nm', title: name }, nameOf(name)), ...more, x), body));
  const shut = () => { if (now && box.contains(now)) now.pause(); box.querySelector('video')?.pause(); box.remove(); was?.focus?.({ preventScroll: true }); };
  x.addEventListener('click', shut); box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } });
  document.body.append(box); box.focus({ preventScroll: true });
}

// ---- what a chat handed over (desk/outputs.ts)
interface Out { id: string; at: number; name: string; text: string; size: number }
const btn = (k: string, label: string, run: (b: HTMLButtonElement) => void): HTMLButtonElement => { const b = h('button', { class: 'k-btn sm', type: 'button', 'data-k': k }, label); b.addEventListener('click', () => run(b)); return b; };
const ending = (name: string): string => /\.([a-z0-9]{1,8})$/i.exec(name)?.[1]!.toUpperCase() ?? 'File';
// A Word file or Markdown opens as a document in Docs, an Excel file or a CSV as a sheet in Sheets, a file of rows as a look in Data, an Excalidraw file as a board in Whiteboard, a PowerPoint file as a deck in Slides, a .stl, .obj or .glb as a model in 3D, an .svg as a design in Design; a CSV may go to both (doc-pane.ts hears this); a phone has neither.
const toDocs = (chat: string, src: string, name: string): HTMLElement[] => {
  const kinds = [[/\.(docx|md|markdown)$/i, 'doc', 'out-docs', 'Open in Docs'], [/\.(xlsx|csv)$/i, 'sheet', 'out-sheets', 'Open in Sheets'], [/\.(csv|tsv|json|ndjson|jsonl|parquet|sqlite|sqlite3|db)$/i, 'data', 'out-data', 'Open in Data'], [/\.excalidraw$/i, 'board', 'out-boards', 'Open in Whiteboard'], [/\.pptx$/i, 'slide', 'out-slides', 'Open in Slides'], [/\.(stl|obj|glb)$/i, 'model', 'out-models', 'Open in 3D'], [/\.svg$/i, 'design', 'out-designs', 'Open in Design']] as const;
  return (globalThis as { phoneMedia?: unknown }).phoneMedia ? [] : kinds.filter(([is]) => is.test(name)).map(([, kind, k, label]) => btn(k, label, (b) => { dispatchEvent(new CustomEvent('bakery:doc', { detail: { chat, src, name, kind, bad: (why: string) => { b.textContent = why; } } })); }));
};
// In the chat: the line of text, and the player, the picture or a row that opens.
const cards = new Map<string, HTMLElement>();   // as stood: a chat that is drawn anew gets back the one that plays
export async function card(at: HTMLElement, o: { src: string; name: string; text: string; size: number }, seal: Seal): Promise<void> {
  const had = cards.get(o.src); if (had && !had.isConnected) { at.replaceChildren(had); return; }
  look(); const s = await look1(o.src), kind = kindBy(o.name, s.kind);
  const row = (...kids: HTMLElement[]) => h('div', { class: 'mp', role: 'group', 'aria-label': o.name }, h('span', { class: 'nm', title: o.name }, o.name), h('span', { class: 'tm' }, `${ending(o.name)} ${size(o.size)}`), ...kids);
  const open = () => large(o.src, o.name, kind, seal); let body: HTMLElement;
  if (s.error) body = h('span', { class: 'mlost' }, `${o.name}: ${s.error === 'not found' ? 'gone' : s.error}`);
  else if (kind === 'audio' || kind === 'video') body = player(o.src, o.name, kind);
  else if (kind === 'image') { const img = h('img', { alt: o.text }), b = h('button', { class: 'mo-p', type: 'button', 'data-k': 'out-open', title: o.name }, img); b.addEventListener('click', () => { if (b.dispatchEvent(new CustomEvent('desk-pic', { bubbles: true, cancelable: true, detail: { src: o.src, name: o.name } }))) open(); }); void urlOf(o.src).then((u) => { img.src = u; }, () => {}); body = b; }
  else body = row(...(kind ? [btn('out-open', 'Open', open)] : []), ...toDocs(new URLSearchParams(o.src.split('?')[1]).get('id') ?? '', o.src, o.name), saveButton(o.src, o.name));
  const el = h('div', { class: 'mo', 'data-out': kind || 'file' }, h('div', { class: 'mo-t' }, o.text), body);
  if (!s.error) { cards.set(o.src, el); if (cards.size > 60) cards.delete(cards.keys().next().value!); }
  at.replaceChildren(el);
}
// All of a chat, newest first. It keeps itself current while it is on the screen. reveal: shows one in Finder, on the Mac that has it.
export function list(chat: string, seal: Seal, reveal?: (out: string) => Promise<string>): HTMLElement {
  look();
  const box = h('div', { class: 'ml', 'data-outputs': chat, tabindex: '-1' }, 'Opening…'), say = (e: string) => h('div', { class: 'no', role: 'alert' }, e); let drawn = '', been = false;
  const row = (o: Out, here: boolean): HTMLElement => {
    const src = `/live/media?id=${encodeURIComponent(chat)}&out=${o.id}`, d = new Date(o.at), day = d.toDateString() === new Date().toDateString();
    const el = h('div', { class: 'ml-r', role: 'listitem', 'data-id': o.id }, h('div', { class: 'nm' }, o.name), ...(o.text ? [h('div', {}, o.text)] : []),
      h('div', { class: 'ml-m' }, [ending(o.name), size(o.size), ...(o.at ? [day ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }) : d.toLocaleDateString([], { day: 'numeric', month: 'short' })] : [])].join(' · ')),
      h('div', { class: 'ml-b' }, ...(!opens(o.name) ? [] : [btn('out-open', 'Open', () => { el.querySelector('.no')?.remove(); void look1(src).then((s) => { if (s.error) el.append(say(s.error === 'not found' ? 'It is gone' : s.error)); else if (kindBy(o.name, s.kind) !== 'image' || el.dispatchEvent(new CustomEvent('desk-pic', { bubbles: true, cancelable: true, detail: { src, name: o.name } }))) large(src, o.name, kindBy(o.name, s.kind), seal); }); })]), ...toDocs(chat, src, o.name), saveButton(src, o.name),
        ...(reveal && here && o.id.startsWith('out-') ? [btn('out-reveal', 'Reveal', () => { el.querySelector('.no')?.remove(); void reveal(o.id).then((e) => { if (e) el.append(say(e)); }); })] : [])));
    return el;
  };
  const read = () => fetch(`/live/outputs?id=${encodeURIComponent(chat)}`).then(async (r) => {
    if (!r.ok) throw new Error('The desk did not answer'); const d = await r.json() as { list: Out[]; here: boolean; error?: string }, sig = JSON.stringify(d); if (sig === drawn) return; if (!Array.isArray(d.list)) throw new Error('The desk did not answer'); drawn = sig;
    const k = box.contains(document.activeElement) ? [document.activeElement!.closest<HTMLElement>('.ml-r')?.dataset.id, (document.activeElement as HTMLElement).dataset.k] : null;
    box.setAttribute('role', 'list'); box.replaceChildren(...(d.error ? [say(d.error)] : []), ...(d.list.length ? d.list.map((o) => row(o, d.here)) : d.error ? [] : ['No outputs yet']));
    if (k) box.querySelector<HTMLElement>(`[data-id="${k[0]}"] [data-k="${k[1]}"]`)?.focus({ preventScroll: true });
  }).catch((e) => { drawn = ''; if (globalThis.document && !box.querySelector('.ml-r')) box.replaceChildren(say(String((e as Error).message))); });
  const t = setInterval(() => { if (box.isConnected) been = true; else if (been) { clearInterval(t); return; } if (box.isConnected && !document.hidden && box.offsetParent) void read(); }, 5000);
  void read(); return box;
}
export const sheet = (chat: string, seal: Seal): void => over('Outputs', list(chat, seal));

// ---- in a message
const stood = new Map<string, HTMLElement>();   // the last player of each file: a message that is drawn anew gets it back as it was, playing or not
// Fills the place that rich.ts keeps for a file. must: the agent named it as a file, so that it is missing is said; else (a path in code) the place goes. open: opens it in a pane; false when the page has none for it.
export async function fill(at: HTMLElement, src: string, name: string, must: boolean, open?: () => boolean): Promise<void> {
  const s = await look1(src);
  if (!s.kind || s.kind === 'image') { if (must) at.replaceChildren(h('span', { class: 'mlost' }, `${nameOf(name)}: ${s.error ?? 'cannot be shown'}`)); else at.remove(); return; }
  const key = `${name} ${src}`; let el = stood.get(key);
  if (!el || el.isConnected) {
    look();
    if (s.kind === 'pdf') { const b = h('button', { class: 'k-btn sm', type: 'button', 'data-k': 'media-open' }, 'Open'); b.addEventListener('click', () => { if (!open?.()) large(src, name, 'pdf'); }); el = h('div', { class: 'mp', 'data-media-kind': 'pdf', role: 'group', 'aria-label': name }, h('span', { class: 'nm', title: name }, nameOf(name)), h('span', { class: 'tm' }, `PDF ${size(s.size)}`), b, saveButton(src, name)); }
    else el = player(src, name, s.kind);
    stood.set(key, el); if (stood.size > 60) stood.delete(stood.keys().next().value!);
  }
  at.replaceChildren(el);
}
