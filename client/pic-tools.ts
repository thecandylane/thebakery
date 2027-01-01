// What the controls of a picture do (pic-bar.ts): copied as a PNG, its path, saved as it is or as another kind, shown in Finder. The browser's own canvas converts; nothing leaves this machine.
// The page does not know where the file of a picture lies: the desk says it at the moment of the press (desk/pic-path.ts).
import { bake } from './bake-icons.ts';
import { post } from './live-bridge.ts';
import type { Part } from './menu.ts';
import { openOptions, wrong } from './options.ts';
import type { Shown } from './pic-bar.ts';

type Kind = 'png' | 'jpeg' | 'webp' | 'gif' | 'svg+xml' | '';
type To = 'png' | 'jpeg' | 'webp';
const END: Record<string, string> = { png: 'png', jpeg: 'jpg', webp: 'webp', gif: 'gif', 'svg+xml': 'svg' }, ENDING = /\.(png|jpe?g|gif|webp|svg)$/i, NONE = 'The desk did not answer';
const kindOf = (b: Blob): Kind => (/^image\/(png|jpeg|webp|gif|svg\+xml)/.exec(b.type)?.[1] ?? '') as Kind;
// The name of the saved file: its own, or with the ending of what it was turned into.
export function fileName(name: string, kind: string, to?: string): string {
  const n = name.replace(/[\u0000-\u001f\u007f]/g, '').replace(/[/\\:]/g, '-').trim().slice(0, 150) || 'Picture';
  return to ? `${n.replace(ENDING, '')}.${END[to]}` : ENDING.test(n) || !END[kind] ? n : `${n}.${END[kind]}`;
}
// The size of a drawing that does not say one itself: that of its box. null: it says one.
export function svgBox(w: string | null, t: string | null, box: string | null): { w: number; h: number } | null {
  const own = (v: string | null) => (v && /^\s*\+?[\d.]+\s*(px|pt|pc|mm|cm|in|q)?\s*$/i.test(v) ? parseFloat(v) : 0), a = own(w), b = own(t); if (a && b) return null;
  const [, , W = 0, H = 0] = (box ?? '').trim().split(/[\s,]+/).map(Number); if (!(W > 0 && H > 0)) return { w: a || 300, h: b || 150 };
  return a ? { w: a, h: (a * H) / W } : b ? { w: (b * W) / H, h: b } : { w: W, h: H };
}

async function bytes(src: string): Promise<Blob> {
  const r = await fetch(src, { cache: 'no-cache' }).catch(() => null); if (!r) throw new Error(NONE);   // a file that was written anew keeps its address
  if (!r.ok) throw new Error('Picture is gone'); return r.blob();
}
async function sized(b: Blob): Promise<Blob> {
  const d = new DOMParser().parseFromString(await b.text(), 'image/svg+xml'), e = d.documentElement; if (e.localName !== 'svg') return b;
  const s = svgBox(e.getAttribute('width'), e.getAttribute('height'), e.getAttribute('viewBox')); if (!s) return b;
  e.setAttribute('width', String(s.w)); e.setAttribute('height', String(s.h)); return new Blob([new XMLSerializer().serializeToString(d)], { type: 'image/svg+xml' });
}
// At its true size in pixels; a drawing has none, so it gets twice its own and stays sharp. Of one that moves, the first picture.
async function drawn(b: Blob, to: To): Promise<Blob> {
  const svg = kindOf(b) === 'svg+xml', url = URL.createObjectURL(svg ? await sized(b) : b), img = new Image(), bad = () => new Error('Could not convert');
  try {
    await new Promise<void>((ok, no) => { img.onload = () => ok(); img.onerror = () => no(bad()); img.src = url; });
    const by = svg ? Math.max(2, Math.ceil(globalThis.devicePixelRatio || 1)) : 1, c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = Math.round(img.naturalWidth * by); c.height = Math.round(img.naturalHeight * by); if (!x || !c.width || !c.height) throw bad();
    if (to === 'jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }   // it knows no see-through
    x.drawImage(img, 0, 0, c.width, c.height);
    const out = await new Promise<Blob | null>((ok) => c.toBlob(ok, `image/${to}`, 0.92)); if (!out || kindOf(out) !== to) throw bad();
    return out;
  } finally { URL.revokeObjectURL(url); }
}

export async function copyImage(p: Shown): Promise<void> {
  let why: Error | undefined;
  const png = bytes(p.src).then((b) => (kindOf(b) === 'png' ? b : drawn(b, 'png'))); png.catch((e) => { why = e as Error; });
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]); } catch { throw why ?? new Error('Could not copy'); }
}
// null: it has no file, such as one that only stands in the chat.
async function fileOf(p: Shown): Promise<{ path: string; here: boolean } | null> {
  if (!p.chat || !p.src.startsWith('/live/')) return null;
  const r = await post('reveal', { id: p.chat, pic: p.src, say: true }); if (r.ok && typeof r.data?.path === 'string') return r.data;
  if (r.error === 'No file') return null; throw new Error(r.error || NONE);
}
export async function copyPath(p: Shown): Promise<void> {
  const f = await fileOf(p); if (!f) throw new Error('No file');
  await navigator.clipboard.writeText(f.path).catch(() => { throw new Error('Could not copy'); });
}
export async function save(p: Shown, to?: To): Promise<void> {
  const b = await bytes(p.src), named = p.src.startsWith('/live/pic?') ? new URLSearchParams(p.src.slice(10)).get('path') : null;
  const path = named ?? (ENDING.test(p.name) ? '' : (await fileOf(p).catch(() => null))?.path), url = URL.createObjectURL(to ? await drawn(b, to) : b), a = document.createElement('a');
  a.href = url; a.download = fileName(path?.split('/').pop() || p.name, kindOf(b), to);
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}

let asked = 0;
// Its kind and its file are looked at first, so that only rows that work are in it; what does not come soon is asked for again by its row.
export async function picMenu(p: Shown, from: HTMLElement, at?: { x: number; y: number }): Promise<void> {
  const mine = ++asked, soon = <T>(v: Promise<T>): Promise<T | undefined> => Promise.race([v.catch(() => undefined), new Promise<undefined>((r) => setTimeout(r, 1200))]);
  const [kind, file] = await Promise.all([soon(bytes(p.src).then(kindOf)), soon(fileOf(p))]); if (mine !== asked || !from.isConnected) return;
  openOptions(from, 'Picture', (menu) => {
    const row = (id: string, label: string, icon: string, work: () => Promise<void>): Part => ({ id, label, icon: bake(icon), run: (el) => {
      el.setAttribute('disabled', ''); const m = menu();
      void work().then(() => { el.querySelector('.k-ic')?.replaceChildren('✓'); setTimeout(() => m?.close(true), 700); }, (e) => wrong(el, { ok: false, error: (e as Error).message })); return false;
    } });
    return [
      row('pic-copy', 'Copy image', 'image', () => copyImage(p)), ...(file === null ? [] : [row('pic-path', 'Copy path', 'copy', () => copyPath(p))]), row('pic-save', 'Save', 'save', () => save(p)), '-',
      ...([['png', 'PNG'], ['jpeg', 'JPEG'], ['webp', 'WebP']] as const).filter(([k]) => k !== kind).map(([k, word]) => row(`pic-${k}`, `Save as ${word}`, 'save', () => save(p, k))),
      ...(file?.here ? ['-' as const, row('pic-finder', 'Show in Finder', 'folder', async () => { const r = await post('reveal', { id: p.chat, pic: p.src }); if (!r.ok) throw new Error(r.error || NONE); })] : []),
    ];
  }, at);
}
