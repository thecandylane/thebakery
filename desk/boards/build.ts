// What draws the picture of a board or a slide for a chat, made once and kept in the repository: cd desk/boards && bun install --ignore-scripts --frozen-lockfile && bun build.ts
//   desk/vendor/resvg.js, resvg.wasm.br   resvg, as it comes in the package; the wasm is packed
//   desk/vendor/arimo-*, gelasio-*.woff2  the letters, plain and bold: as wide as those the windows show, Helvetica and Georgia (client/board-core.ts, FONTS)
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';

const here = import.meta.dir, out = join(here, '../vendor'), resvg = join(here, 'node_modules/@resvg/resvg-wasm'), font = (f: string) => join(here, 'node_modules/@fontsource', f);
copyFileSync(join(resvg, 'index.mjs'), join(out, 'resvg.js'));
const wasm = readFileSync(join(resvg, 'index_bg.wasm')), small = brotliCompressSync(wasm, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: wasm.length } }); writeFileSync(join(out, 'resvg.wasm.br'), small); console.log('resvg.wasm.br', small.length, 'of', wasm.length);
for (const [f, parts] of [['arimo', ['latin', 'latin-ext', 'greek', 'cyrillic']], ['gelasio', ['latin', 'latin-ext']]] as const) { for (const k of parts) for (const [w, bold] of [[400, ''], [700, '-bold']] as const) copyFileSync(join(font(f), `files/${f}-${k}-${w}-normal.woff2`), join(out, `${f}${bold}-${k}.woff2`)); copyFileSync(join(font(f), 'LICENSE'), join(out, `${f}-LICENSE.txt`)); }
