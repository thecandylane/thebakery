// Univer's free part (@univerjs, Apache-2.0) as two files, made once and kept in the repository: cd desk/sheets && bun install --frozen-lockfile --ignore-scripts && bun build.ts
//   client/vendor/univer/univer.js and univer.css   the editor (editor.ts), for the page
//   desk/vendor/univer-calc.js                       the formulas without a window (calc.ts), for the desk
// Nothing of @univerjs-pro may come in: that part is paid. The tables of where words may break (4.6 MB, for letters, not for sheets) stay out.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const here = import.meta.dir, root = join(here, '../..'); if (existsSync(join(here, 'node_modules/@univerjs-pro'))) throw new Error('The paid part is here');
const breaks = { name: 'no-word-breaks', setup(b: any) { b.onLoad({ filter: /engine-render\/lib\/es\/[\w-]+\.js$/ }, (a: any) => { const s = readFileSync(a.path, 'utf8'), n = /hyphenation\/patterns\//.test(s.slice(0, 200)) && /export \{ (\w+) \};?\s*$/.exec(s)?.[1]; return { loader: 'js', contents: n ? `export const ${n} = ["{}", []];` : s }; }); } };
// While a cell is open and the sheet is scrolled, it puts a label of its own on it. The field over the sheet names the cell already.
const label = { name: 'no-label', setup(b: any) { b.onLoad({ filter: /sheets-ui\/lib\/es\/index\.js$/ }, (a: any) => { const s = readFileSync(a.path, 'utf8'), was = 'if (scrollInfo) setShowEditCellAddress(true);'; if (s.split(was).length !== 2) throw new Error('The label of the open cell is made elsewhere now'); return { contents: s.replace(was, ''), loader: 'js' }; }); } };
// Apache-2.0 (4b): a changed file says so itself.
const NOTE = '/* Univer 1.7.0 (Apache-2.0), changed for The Bakery: the tables of where words may break are empty, and the label on an open cell while the sheet is scrolled is out. Made by desk/sheets/build.ts; what is inside: client/vendor/SOURCES.txt */\n';
const make = async (o: any) => { const r = await Bun.build({ minify: true, define: { 'process.env.NODE_ENV': '"production"' }, plugins: [breaks, label], ...o }); for (const x of r.outputs) { if (x.path.endsWith('.js')) writeFileSync(x.path, NOTE + readFileSync(x.path, 'utf8')); console.log(x.path.slice(root.length + 1), x.size); } };
await make({ entrypoints: [join(here, 'editor.ts')], outdir: join(root, 'client/vendor/univer'), target: 'browser', naming: 'univer.[ext]' });
await make({ entrypoints: [join(here, 'editor.css')], outdir: join(root, 'client/vendor/univer'), naming: 'univer.[ext]' });
await make({ entrypoints: [join(here, 'calc.ts')], outdir: join(root, 'desk/vendor'), target: 'node', naming: 'univer-calc.[ext]' });
