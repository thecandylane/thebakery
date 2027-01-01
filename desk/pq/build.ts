// ML-KEM-1024 and ML-DSA-87 for a browser that has none of its own, made once and kept in the repository: cd desk/pq && bun install --ignore-scripts --frozen-lockfile && bun build.ts
//   client/vendor/noble/post-quantum.js   joined out of three packages, not shortened, so that it can be read beside them
import { copyFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const here = import.meta.dir, out = join(here, '../../client/vendor/noble'), from = join(here, 'from.mjs');
writeFileSync(from, "export { ml_kem1024 } from '@noble/post-quantum/ml-kem.js';\nexport { ml_dsa87 } from '@noble/post-quantum/ml-dsa.js';\n");
const made = await Bun.build({ entrypoints: [from], target: 'browser', format: 'esm' }); rmSync(from); if (!made.success) throw new Error(made.logs.join('\n'));
writeFileSync(join(out, 'post-quantum.js'), await made.outputs[0]!.text()); copyFileSync(join(here, 'node_modules/@noble/post-quantum/LICENSE'), join(out, 'LICENSE.txt'));
