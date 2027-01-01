// The helper of the pages that build with functions and lists of children. It stands apart from windows/window.ts, whose page has a shell around it.
export type Child = Node | string | null | undefined | false | Child[];
export type Prop = string | boolean | number | null | undefined | ((e: Event) => void);

// Props: `class`, `on<event>` functions, anything else is an attribute (booleans become "true" / "false").
// String children become text nodes; null, undefined and false children are skipped.
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Record<string, Prop> | null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null) continue;
    if (k === 'class') n.className = String(v);
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, String(v));
  }
  n.append(...(children as unknown[]).flat(Infinity).filter((c): c is Node | string => c != null && c !== false));
  return n;
}
