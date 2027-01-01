// A board as a PNG, for a chat that wants to see what it made. The desk has no window to draw in, so resvg does it (vendor/resvg.js, made by boards/build.ts), in a worker that ends with the picture: 45 ms for a small board, and nothing of it stays in memory.
import { Worker } from 'node:worker_threads';

const LATE = 20_000;
export const pngOf = (svg: string, width: number): Promise<Buffer> => new Promise((done, fail) => {
  const w = new Worker(new URL('./board-picture-work.ts', import.meta.url), { workerData: { svg, width: Math.max(1, Math.round(width)) }, resourceLimits: { maxOldGenerationSizeMb: 1000 }, env: { NODE_NO_WARNINGS: '1' }, execArgv: ['--no-warnings'] });
  const no = () => { clearTimeout(t); fail(new Error('No picture could be made of it')); void w.terminate(); }, t = setTimeout(no, LATE);
  w.once('message', (b: Uint8Array) => { clearTimeout(t); done(Buffer.from(b)); void w.terminate(); }); w.once('error', no); w.once('exit', no);
});
