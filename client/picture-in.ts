// A picture that comes from outside, for a board, a deck or a design: read, measured, and an SVG made a PNG. Drawn as a picture an SVG runs nothing and asks for nothing.
const MOST = 2e7;
export async function pictureIn(f: Blob): Promise<{ blob: Blob; w: number; h: number }> {
  if (f.size > MOST) throw new Error('A picture is 20 MB at the most'); const url = URL.createObjectURL(f), img = new Image();
  try {
    img.src = url; await img.decode().catch(() => { throw new Error('Only PNG, JPEG, GIF, WebP and SVG pictures'); }); const w = img.naturalWidth || 300, h = img.naturalHeight || 200; if (!f.type.includes('svg')) return { blob: f, w, h };
    const c = document.createElement('canvas'), k = Math.min(3, 3000 / w, 3000 / h); c.width = Math.max(1, w * k); c.height = Math.max(1, h * k); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return { w, h, blob: await new Promise<Blob>((ok, no) => { c.toBlob((b) => { if (b) ok(b); else no(new Error('This picture could not be read')); }, 'image/png'); }) };
  } finally { URL.revokeObjectURL(url); }
}
// An SVG of the desk as a PNG, drawn by the window, so its letters are those of this Mac. fine: how many points for one, as long as that is not too big for a canvas.
const BIG = 8000;
export async function pngOf(address: string, fine = 2): Promise<Blob> {
  const r = await fetch(address); if (!r.ok || /json/.test(r.headers.get('Content-Type') ?? '')) throw new Error((await r.json().catch(() => null))?.error ?? 'The desk does not answer');
  const url = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'image/svg+xml' })), img = new Image(); try { img.src = url; await img.decode(); const w = img.naturalWidth, h = img.naturalHeight, k = Math.min(fine, BIG / w, BIG / h), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); return await new Promise((ok, no) => { c.toBlob((b) => { if (b) ok(b); else no(new Error('No picture could be made of it')); }, 'image/png'); }); } catch { throw new Error('No picture could be made of it'); } finally { URL.revokeObjectURL(url); }
}
