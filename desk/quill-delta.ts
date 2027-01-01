// Quill's own Delta, out of the file that the page loads: how a change of a document is put together, for Accept without a window. That file asks for a page while it is read; anything will do. It is read when it is first needed.
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import type { DeltaKind } from '../client/docs-sync.ts';

let got: DeltaKind | null = null;
export function quillDelta(): DeltaKind {
  if (got) return got;
  const any: any = new Proxy(function () { /* stands for all */ }, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === 'prototype' ? {} : any), apply: () => any, construct: () => any });
  const box: any = createContext({ document: any, navigator: { userAgent: '', platform: '' }, Node: class {}, HTMLElement: class {}, Text: class {}, setTimeout, clearTimeout, console }); box.window = box.self = box.globalThis = box;
  runInContext(readFileSync(new URL('../client/vendor/quill/quill.js', import.meta.url), 'utf8'), box); return got = box.Quill.import('delta') as DeltaKind;
}
