// A paper that is a flat list of things: the shapes of a board or a deck (board-core.ts), the parts of a model (solid-core.ts). A thing is kept with only what is other than usual (usual), and stands where its number (rank) puts it.
// A change of it names for each thing the fields that are other now. Two changes of one field: the one that has the word stays. A thing one side took away is gone, whatever the other did to it.
export interface Thing { id: string; k: string }
export type ThinOf<S extends Thing> = Pick<S, 'id' | 'k'> & Partial<S>;
type Any = Record<string, any>;
export const same = (a: unknown, b: unknown) => a === b || (typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b));

// What stands while something is still being pulled: as it was before that. A save in the middle takes this, for with Escape all of it goes back.
export const resting = <S>(now: ReadonlyMap<string, S>, before?: ReadonlyMap<string, S | undefined>): S[] => { if (!before?.size) return [...now.values()]; const m = new Map(now); for (const [id, s] of before) if (s) m.set(id, s); else m.delete(id); return [...m.values()]; };
export function listOf<S extends Thing>(key: string, rank: string, usual: Omit<S, 'id' | 'k'>) {
  type Thin = ThinOf<S>; type Patch = Partial<S>; type Sets = Map<string, Patch | null>; type Op = { [k: string]: any };
  const U = usual as Any, KEYS = Object.keys(U) as (keyof Omit<S, 'id' | 'k'> & string)[];
  const full = (t: Thin): S => ({ ...U, ...t }) as unknown as S, thin = (s: S): Thin => { const t: Any = { id: s.id, k: s.k }; for (const k of KEYS) if (!same((s as Any)[k], U[k])) t[k] = (s as Any)[k]; return t as Thin; };
  const order = (a: Thin | S, b: Thin | S) => ((a as Any)[rank] ?? 0) - ((b as Any)[rank] ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const thinOf = (p: readonly unknown[]): Thin[] => (p[0] as Any | undefined)?.[key] ?? [];
  const between = (a: S, b: S): Patch | null => { const d: Any = {}; for (const k of KEYS) if (!same((a as Any)[k], (b as Any)[k])) d[k] = (b as Any)[k]; return Object.keys(d).length ? d as Patch : null; };
  const whole = (p: Patch | null | undefined): boolean => !!p && 'k' in p, patched = (s: S, p: Patch): S => (whole(p) ? full(p as Thin) : { ...s, ...p });
  // What others did to a thing that is being pulled was done to it as it was before, too.
  const others = (before: Map<string, S | undefined> | undefined, sets: readonly (readonly [string, Patch | null])[]): void => { if (before) for (const [id, p] of sets) if (before.has(id)) { const s = before.get(id); before.set(id, p === null ? undefined : whole(p) ? full(p as Thin) : s && patched(s, p)); } };
  class List {
    ops: Op[];
    constructor(ops?: unknown[]) { this.ops = (ops ?? []) as Op[]; }
    private get sets(): Sets { return this.ops.reduce<Sets>((a, o) => ('set' in o ? List.join(a, new Map(o.set)) : a), new Map()); }
    private static of(m: Sets): List { const l = [...m].filter(([, p]) => p === null || Object.keys(p).length); return new List(l.length ? [{ set: l }] : []); }
    private static join(a: Sets, b: Sets): Sets {
      const out = new Map(a);
      for (const [id, p] of b) { const was = out.get(id); if (was === undefined || p === null || whole(p)) out.set(id, p); else if (was) out.set(id, whole(was) ? thin(patched(full(was as Thin), p)) as Patch : { ...was, ...p }); }
      return out;
    }
    compose(c: { ops: unknown[] }): List {
      const sets = new List(c.ops).sets, w = this.ops[0]; if (!w || !(key in w)) return List.of(List.join(this.sets, sets));
      const by = new Map((w[key] as Thin[]).map((s) => [s.id, s])); let moved = false;
      for (const [id, p] of sets) { const s = by.get(id); if (p === null) by.delete(id); else if (whole(p)) { by.set(id, p as Thin); moved = true; } else if (s) { by.set(id, thin(patched(full(s), p))); if (rank in p) moved = true; } }
      return new List([{ [key]: moved ? [...by.values()].sort(order) : [...by.values()] }]);
    }
    diff(c: { ops: unknown[] }): List {
      const a = new Map(thinOf(this.ops).map((s) => [s.id, s])), out: Sets = new Map();
      for (const t of thinOf(c.ops)) { const s = a.get(t.id); a.delete(t.id); if (!s || s.k !== t.k) { out.set(t.id, t as Patch); continue; } if (s !== t) { const d = between(full(s), full(t)); if (d) out.set(t.id, d); } }
      for (const id of a.keys()) out.set(id, null);
      return List.of(out);
    }
    transform(c: { ops: unknown[] }, first = false): List {
      const mine = this.sets, out: Sets = new Map();
      for (const [id, p] of new List(c.ops).sets) {
        const m = mine.get(id); if (m === undefined) { out.set(id, p); continue; }
        const plain = m !== null && !whole(m);
        if (p === null || whole(p)) { if (plain || (!first && !(m === null && p === null))) out.set(id, p); } else if (plain) out.set(id, Object.fromEntries(Object.entries(p).filter(([k]) => !first || !(k in m!))) as Patch);
      }
      return List.of(out);
    }
    slice(): List { throw new Error('not of a list'); }
  }
  return { KEYS, full, thin, order, thinOf, between, patched, others, List };
}
