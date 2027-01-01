// What serve.ts does to every .ts file it serves must work for all of them: strip the types, and every relative import
// (static, dynamic, `new URL(..., import.meta.url)`) and every link in the pages and styles must name a file that exists.
// No browser and no bundler stand between the files and the page, so one wrong path is a blank screen.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { ROOT } from './dom.ts';

process.removeAllListeners('warning');   // stripTypeScriptTypes is still marked experimental

const files: string[] = [];
(function walk(dir: string) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (f === 'vendor') continue;
    if (statSync(p).isDirectory()) walk(p);
    else files.push(p);
  }
})(ROOT);
const rel = (p: string) => relative(ROOT, p);
const bad: string[] = [];
const need = (from: string, spec: string, why: string) => {
  if (!/^\.\.?\//.test(spec)) return;   // only relative ones are ours: a bare name or a URL is not
  if (!existsSync(resolve(dirname(from), spec.split(/[?#]/)[0]!))) bad.push(`${rel(from)}: ${why} ${spec} is not a file`);
};

let ts = 0, links = 0;
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  if (f.endsWith('.ts')) {
    ts++;
    try { stripTypeScriptTypes(src); } catch (e) { bad.push(`${rel(f)}: ${(e as Error).message.split('\n')[0]}`); continue; }
    for (const line of src.split('\n')) {
      const t = line.trim();
      if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) continue;
      for (const m of t.matchAll(/^(?:(?:import|export)\b[^'"]*?\bfrom|\}\s*from)\s*['"]([^'"]+)['"]|^import\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]|new URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url/g)) {
        const spec = m[1] ?? m[2] ?? m[3] ?? m[4]!;
        need(f, spec, 'the import');
        if (/^\.\.?\//.test(spec) && m[4] === undefined && !/\.\w+$/.test(spec)) bad.push(`${rel(f)}: ${spec} has no file extension`);
        links++;
      }
    }
  } else if (f.endsWith('.html')) {
    for (const m of src.matchAll(/<(?:script|link|img)\b[^>]*?\b(?:src|href)="([^"]+)"/g)) { need(f, m[1]!, 'the link'); links++; }
  } else if (f.endsWith('.css')) {
    for (const m of src.matchAll(/(?:url\(\s*['"]?([^'")]+)['"]?\s*\)|@import\s+['"]([^'"]+)['"])/g)) { if (!/^(data:|https?:|#)/.test(m[1] ?? m[2]!)) { need(f, m[1] ?? m[2]!, 'the style link'); links++; } }
  }
}
if (bad.length) { console.error(bad.join('\n')); console.error(`STRIP FAILED: ${bad.length}`); process.exit(1); }
console.log(`strip ok ${ts} files, ${links} links resolve`);
