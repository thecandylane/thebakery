// Made-up samples of every kind of secret, assembled from pieces so no token-shaped string sits in a file, against the rules in redact.ts.
import { redact } from './redact.ts';
const j = await Bun.file(new URL('./redact-samples.json', import.meta.url)).json();
const asm = (x: any): string => typeof x === 'string' ? x.replace(/\{\{(\w+)\}\}/g, (_, n) => { if (!(n in j.values)) throw new Error('unknown value ' + n); return asm(j.values[n]); })
  : Array.isArray(x) ? x.map(asm).join('') : x.rep.repeat(x.n).slice(0, x.cut ?? x.rep.length * x.n);
const esc1 = (x: string) => JSON.stringify({ c: `x\n${x}` }), esc2 = (x: string) => esc1(esc1(x));
const core = (c: any) => c.of ? asm(c.of).slice(c.from) : asm(c);
const fails: string[] = []; let n = 0;
for (const k of j.kinds) {
  for (const p of k.pos) {
    const t = asm(p.t), cores = p.c.map(core);
    for (const v of [t, esc1(t), esc2(t)]) { n++; const o = redact(v); for (const c of cores) if (o.includes(c)) fails.push(`${k.kind}: secret kept: ${JSON.stringify(v).slice(0, 80)}`); }
  }
  for (const x of k.neg) { const t = asm(x); for (const v of [t, esc1(t), esc2(t)]) { n++; if (redact(v) !== v) fails.push(`${k.kind}: harmless changed: ${JSON.stringify(v).slice(0, 80)}`); } }
}
const wrap: Record<string, (x: string) => string> = { '': (x) => x, esc1, json: (x) => JSON.stringify({ c: x }) };
for (const e of j.exact) { n++; const w = wrap[e.wrap ?? '']!; const o = redact(w(asm(e.in))); if (o !== w(asm(e.out))) fails.push(`exact: ${JSON.stringify(o).slice(0, 80)}`); }
for (const g of j.general) { n++; const t = asm(g); if (redact(t) !== t) fails.push(`general changed: ${t.slice(0, 80)}`); }
if (fails.length) { console.error(fails.length + ' of ' + n + ' failed\n' + fails.slice(0, 20).join('\n')); process.exit(1); }
console.log(`REDACT OK (${n} samples)`);
