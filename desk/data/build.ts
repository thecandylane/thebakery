// The engine of Data as two files, made once and kept in the repository: cd desk/data && bun install --frozen-lockfile --ignore-scripts && bun build.ts
//   desk/vendor/data-engine.js    DuckDB's JavaScript and the Parquet reader (engine.ts), for a worker of the desk
//   desk/vendor/duckdb.wasm.br    DuckDB itself, as it comes in the package, packed
// The wasm may take MOST bytes of memory and no more, whatever a question asks of it: the library allows 4 GB.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';

const here = import.meta.dir, out = join(here, '../vendor'), dist = join(here, 'node_modules/@duckdb/duckdb-wasm/dist'), MOST = 2_500_001_792, GONE = /^(node:)?(fs|fs\/promises|os|child_process|worker_threads|http|https|net|tls|zlib|bufferutil|utf-8-validate)$/;
const sealed = { name: 'sealed', setup(b: any) {
  b.onResolve({ filter: GONE }, () => ({ path: join(here, 'nothing.cjs') }));
  b.onLoad({ filter: /duckdb-node-blocking\.cjs$/ }, (a: any) => { const s = readFileSync(a.path, 'utf8'), n = s.split('getHeapMax=()=>4294901760').length - 1; if (n !== 2) throw new Error(`The limit of memory stands in ${n} places, not 2`); return { loader: 'js', contents: s.replaceAll('getHeapMax=()=>4294901760', `getHeapMax=()=>${MOST}`) }; });
} };
const r = await Bun.build({ entrypoints: [join(here, 'engine.ts')], outdir: out, target: 'node', format: 'esm', minify: true, naming: 'data-engine.[ext]', plugins: [sealed] });
// The one door that is left, a require by a name made up as it runs, opens to what only reckons.
const text = await r.outputs[0]!.text(), door = /var (\w+)=(\w+\(import\.meta\.url\));/, shut = text.replace(door, (_, n, make) => `var ${n}=((r)=>(n)=>{if(!/^(node:)?(path|util|stream|events|url|crypto)$/.test(n))throw Error("Not here");return r(n)})(${make});`); if (shut === text) throw new Error('The door of require is not where it was');
const left = [...new Set([...shut.matchAll(/(?:from|\bimport)\s*\(?["'](?:node:)?([a-z_/]+)["']/g)].map((m) => m[1]!))]; if (left.join() !== 'module') throw new Error(`Still asks for ${left}`); // The bundler writes the folder it ran in into the file: whose machine made it is nobody's business.
const bare = shut.replace(/var __dirname="[^"]*",__filename="[^"]*"/, 'var __dirname="/duckdb",__filename="/duckdb/engine.js"'); if (bare === shut || bare.includes(here)) throw new Error('The folder it was made in is still in it'); 
// Apache-2.0 (4b): a changed file says so itself.
const NOTE = '/* DuckDB-Wasm 1.33.1-dev57.0 (MIT), Apache Arrow 17.0.0 (Apache-2.0) and others, changed for The Bakery: the disk, the network and other processes are taken out, and the memory has a limit of its own. Made by desk/data/build.ts; what is inside: client/vendor/SOURCES.txt */\n'; writeFileSync(join(out, 'data-engine.js'), NOTE + bare);
console.log('data-engine.js', bare.length);
if (!process.argv.includes('js')) { const wasm = readFileSync(join(dist, 'duckdb-eh.wasm')), small = brotliCompressSync(wasm, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: wasm.length } }); writeFileSync(join(out, 'duckdb.wasm.br'), small); console.log('duckdb.wasm.br', small.length, 'of', wasm.length); }
