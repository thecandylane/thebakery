// Stands where the library asks for the disk, the network, other processes or this machine's name: there is nothing, whatever is asked of it, and no call does anything. The one thing it gives is the wasm, which the library believes to read from a file.
let wasm = null; const own = { give: (b) => { wasm = b; }, readFileSync: () => wasm };
const none = new Proxy(class Nothing {}, { get: (t, k) => own[k] ?? (k === 'prototype' ? t.prototype : k === Symbol.toPrimitive ? () => 0 : k === '__esModule' || k === 'then' || typeof k === 'symbol' ? undefined : none), apply: () => none, construct: () => none });
module.exports = none;
