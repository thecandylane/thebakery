// The two helpers that build the page. They stand apart from tiles.ts, which brings the sea's world with it: a phone loads these and not that.
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) node.setAttribute(k, v);
  node.append(...kids);
  return node;
}

// The page shows the phone's screens (head.js said so as the page was read).
export const onPhone = (): boolean => (globalThis as { onPhone?: boolean }).onPhone === true;

// Makes these the children of a box, in this order, and touches only what changed: a long chat that gets one line more is not laid out anew.
export function lineUp(box: HTMLElement, want: HTMLElement[]): void {
  const stay = new Set<Element>(want);
  for (const c of [...box.children]) if (!stay.has(c)) c.remove();
  let at = box.firstElementChild;
  for (const el of want) { if (el === at) at = at.nextElementSibling; else box.insertBefore(el, at); }
}
// What stands in the place of something whose code is loaded when it is needed, and did not come.
export const noLoad = (what: string): HTMLElement => h('div', { class: 'cerr', role: 'alert' }, `${what} did not load`);
