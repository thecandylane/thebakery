// The code of one frame: a page of HTML with its CSS, no script and nothing from the net. A stack is a flex box, what fills is flex: 1, the names are variables, headings are headings. In a browser it stands where design-lay.ts put it: desk/e2e/design-code.mjs lays the two pictures over each other.
import { FONTS } from './board-core.ts';
import { esc } from './board-draw.ts';
import type { Href } from './board-draw.ts';
import { COLOURS, isName, nameOf, TYPES } from './design-core.ts';
import type { Type } from './design-core.ts';
import { roundOf, SHADES } from './design-draw.ts';
import { ICONS } from './design-icons.ts';
import { flows, modeOf, padOf } from './design-lay.ts';
import type { Node } from './design-lay.ts';

const n = (v: number): string => String(Math.round(v * 100) / 100), px = (v: number): string => (Math.round(v * 100) ? `${n(v)}px` : '0');
const NAME: Record<string, string> = { over: 'on-accent' }, colour = (c: string): string => (isName(c) ? `var(--${NAME[c.slice(1)] ?? c.slice(1)})` : c);
const font = (t: Type): [string, string][] => [['font-family', FONTS[t.face].replaceAll('"', "'")], ['font-size', px(t.size)], ['font-weight', t.bold ? '700' : '400'], ['line-height', n(t.lead)], ['letter-spacing', t.track ? px(t.track) : 'normal']];
const sides = (l: readonly number[]): string => { const [a, b, c, d] = l.map(px) as [string, string, string, string]; return b === d ? (a === c ? (a === b ? a : `${a} ${b}`) : `${a} ${b} ${c}`) : `${a} ${b} ${c} ${d}`; };
const slug = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[-\d]+|-+$/g, '').slice(0, 24).replace(/-+$/, '');

export function htmlOf(top: Node, href: Href, title = nameOf(top.it)): string {
  const css = new Map<string, string>(), had = new Set<string>(TYPES), used = new Set<string>(); let heads = 0;
  // Things that look the same share one class, which is called after the first of them.
  const cls = (q: Node, rules: [string, string][]): string => { if (!rules.length) return ''; const body = rules.map(([k, v]) => `  ${k}: ${v};`).join('\n'), was = css.get(body); if (was) return was; const base = slug(q.it.name) || (q.it.k === 'frame' ? (q.it.lay === 'row' ? 'row' : q.it.lay ? 'column' : 'box') : q.it.k); let c = base; for (let i = 2; had.has(c); i++) c = `${base}-${i}`; had.add(c); css.set(body, c); return c; };
  // How it is as big as it is, and where: said to its parent's flex box, or as a place of its own.
  const place = (q: Node): [string, string][] => {
    const s = q.it, out: [string, string][] = [], p = q.up, row = p?.it.lay === 'row', set = (wide: boolean) => out.push([wide ? 'width' : 'height', px(wide ? q.w : q.h)]), can = s.k === 'text' || (s.k === 'frame' && !!s.lay);
    if (!p) { set(true); if (modeOf(q, false) === 'fix') set(false); return out; }
    if (!flows(q)) { const e = p.it.edge ? p.it.line : 0; out.push(['position', 'absolute'], ['left', px(s.x - e)], ['top', px(s.y - e)]); for (const wide of [true, false]) if (modeOf(q, wide) === 'fix') set(wide); else if (wide) out.push(['width', 'max-content']); return out; }
    for (const wide of [true, false]) {
      const m = modeOf(q, wide), room = wide ? p.wide : p.high; if (m === 'fix' || (m === 'fill' && !room && !can && row === wide)) { set(wide); continue; } if (m === 'fit') { if (wide && !row && s.k === 'frame' && q.w > p.w - padOf(p.it)[1] - padOf(p.it)[3] + 0.5) out.push(['width', 'max-content']); continue; }
      if (row === wide) { if (room) out.push(['flex', '1 1 0'], [wide ? 'min-width' : 'min-height', '0']); } else if (room || can) out.push(['align-self', 'stretch']); else set(wide);
    } return out;
  };
  const look = (q: Node): [string, string][] => { const s = q.it, out: [string, string][] = [], r = roundOf(q), shade = q.up ? SHADES[s.shade] : null; if (s.fill) out.push(['background', colour(s.fill)]); if (s.edge) out.push(['border', `${px(s.line)} solid ${colour(s.edge)}`]); if (s.k === 'oval') out.push(['border-radius', '50%']); else if (r) out.push(['border-radius', px(s.round)]); if (shade && (s.fill || s.k === 'picture')) out.push(['box-shadow', `0 ${px(shade[0])} ${px(shade[1])} rgba(0, 0, 0, ${shade[2]})`]); return out; }, dim = (q: Node): [string, string][] => (q.it.dim < 100 ? [['opacity', n(q.it.dim / 100)]] : []);
  const inner = (q: Node, deep: number, held: boolean): string => {
    const s = q.it, pad = '  '.repeat(deep); if (s.hide || s.k === 'copy') return ''; const at = place(q);
    if (s.k === 'text') {
      const t = q.type!, own = q.look[s.as as 'body'], diff = font(t).filter(([k, v]) => font(own).find(([a]) => a === k)![1] !== v), fit = modeOf(q, true) === 'fit', c = cls(q, [...at, ...diff, ['color', colour(s.color)], ...(s.align ? [['text-align', s.align === 'c' ? 'center' : 'right'] as [string, string]] : []), ...(fit ? [['white-space', 'pre'] as [string, string]] : s.text.includes('\n') || /  /.test(s.text) ? [['white-space', 'pre-wrap'] as [string, string]] : []), ...dim(q)]); used.add(s.as);
      const link = s.link && !held, tag = held ? 'span' : s.as === 'title' ? (heads++ ? 'h2' : 'h1') : s.as === 'heading' ? 'h2' : 'p', words = esc(s.text); return `${pad}<${tag} class="${s.as} ${c}">${link ? `<a href="${esc(s.link)}">${words}</a>` : words}</${tag}>\n`;
    }
    if (s.k === 'icon') { const d = ICONS[s.icon] ?? ''; return `${pad}<svg class="${cls(q, [...at, ['color', colour(s.color)], ...dim(q)])}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${s.alt ? `role="img" aria-label="${esc(s.alt)}"` : 'aria-hidden="true"'}><path d="${d}"/></svg>\n`; }
    if (s.k === 'picture') { const a = s.pic ? href(s.pic) : ''; return a ? `${pad}<img class="${cls(q, [...at, ['object-fit', s.whole ? 'contain' : 'cover'], ...look(q), ...dim(q)])}" src="${esc(a)}" alt="${esc(s.alt)}">\n` : `${pad}<div class="${cls(q, [...at, ...(s.fill ? [] : [['background', 'var(--soft)'] as [string, string]]), ...look(q), ...dim(q)])}"${s.alt ? ` role="img" aria-label="${esc(s.alt)}"` : ''}></div>\n`; }
    if (s.k === 'oval') return `${pad}<div class="${cls(q, [...at, ...look(q), ...dim(q)])}"></div>\n`;
    const own: [string, string][] = [], e = s.edge ? s.line : 0; if (q.up && !flows(q)) { /* it has its place, and is one for what is in it */ } else if (q.kids.some((k) => !k.it.hide && !flows(k))) own.push(['position', 'relative']);
    if (s.lay) { own.push(['display', 'flex']); if (s.lay === 'col') own.push(['flex-direction', 'column']); own.push(['align-items', s.cross === 'center' ? 'center' : s.cross === 'end' ? 'flex-end' : 'flex-start']); if (s.main) own.push(['justify-content', s.main === 'between' ? 'space-between' : s.main === 'center' ? 'center' : 'flex-end']); if (s.gap) own.push(['gap', px(s.gap)]); const p = padOf(s).map((v) => v - e); if (p.some(Boolean)) own.push(['padding', sides(p)]); } if (s.clip || !q.up) own.push(['overflow', 'hidden']);
    const tag = held ? 'span' : s.tag === 'button' ? 'button' : s.link || s.tag === 'link' ? 'a' : s.tag === 'field' ? 'div' : s.tag || 'div', holds = held || tag === 'button' || tag === 'a', c = cls(q, [...at, ...own, ...look(q), ...dim(q)]), kids = q.kids.map((k) => inner(k, deep + 1, holds)).join('');
    return `${pad}<${tag} class="${c}"${tag === 'button' ? ' type="button"' : ''}${tag === 'a' && s.link ? ` href="${esc(s.link)}"` : ''}${s.tag === 'field' ? ' role="textbox"' : ''}>${kids ? `\n${kids}${pad}` : ''}</${tag}>\n`;
  };
  const body = inner({ ...top, it: { ...top.it, shade: 0, hide: false, dim: 100 } }, 2, false), l = top.look, names = COLOURS.map((c) => `  --${NAME[c] ?? c}: ${l[c]};`).join('\n');
  const rules = [...css].map(([b, c]) => `.${c} {\n${b}\n}`), types = TYPES.filter((t) => used.has(t)).map((t) => `.${t} {\n${font(l[t]).map(([k, v]) => `  ${k}: ${v};`).join('\n')}\n}`);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
:root {
${names}
}
* { box-sizing: border-box; flex-shrink: 0; }
body { margin: 0; color: var(--ink); font-kerning: none; -webkit-text-size-adjust: 100%; }
h1, h2, p { margin: 0; overflow-wrap: anywhere; }
button, a { font: inherit; color: inherit; text-align: inherit; text-decoration: none; }
button { padding: 0; border: 0; background: none; }
img, svg { display: block; }
${[...types, ...rules].join('\n')}
</style>
</head>
<body>
${body.replace(/^ {4}/, '  ')}</body>
</html>
`;
}
