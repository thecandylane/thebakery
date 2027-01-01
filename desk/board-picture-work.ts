// The worker of board-picture.ts: an SVG that this desk wrote itself becomes a PNG. It is given the bytes of what it needs and asks for nothing.
import { readFileSync } from 'node:fs';
import { parentPort, workerData } from 'node:worker_threads';
import { brotliDecompressSync } from 'node:zlib';
// @ts-ignore: plain JavaScript, as it comes in the package
import { initWasm, Resvg } from './vendor/resvg.js';

const { svg, width } = workerData as { svg: string; width: number }, read = (f: string) => readFileSync(new URL(`./vendor/${f}`, import.meta.url));
const FONTS = ['', '-bold'].flatMap((b) => [...['latin', 'latin-ext', 'greek', 'cyrillic'].map((k) => `arimo${b}-${k}`), ...['latin', 'latin-ext'].map((k) => `gelasio${b}-${k}`)]);
await initWasm(brotliDecompressSync(read('resvg.wasm.br')));
const r = new Resvg(svg, { fitTo: { mode: 'width', value: width }, font: { fontBuffers: FONTS.map((f) => new Uint8Array(read(`${f}.woff2`))), defaultFontFamily: 'Arimo', sansSerifFamily: 'Arimo' } });
parentPort!.postMessage(r.render().asPng());
