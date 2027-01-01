export const PHONE_FILE = 500e6;   // the largest file the phone's door takes (desk/phone-door.ts). The Mac's page has no such limit
// A phone keeps its last version. Send only changed rows, with the same row order.
type Row = { id: string };
type Board = Record<string, any>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export interface BoardPatch { set: Board; unset: string[]; rows: Record<string, { changed: Row[]; order: string[] }> }
export function boardPatch(before: Board, after: Board): BoardPatch {
  const set: Board = {}, unset = Object.keys(before).filter((k) => !Object.hasOwn(after, k)), rows: BoardPatch['rows'] = {};
  for (const [key, value] of Object.entries(after)) {
    if (same(value, before[key])) continue;
    if (!['agents', 'projects', 'machines'].includes(key)) { set[key] = value; continue; }
    const old = new Map<string, Row>((before[key] ?? []).map((r: Row) => [r.id, r]));
    rows[key] = { changed: value.filter((r: Row) => !same(old.get(r.id), r)), order: value.map((r: Row) => r.id) };
  }
  return { set, unset, rows };
}
// The other half, on the phone: the change laid over what it has.
export function boardApply(before: Board, p: BoardPatch): Board {
  const next: Board = { ...before, ...p.set };
  for (const key of p.unset) delete next[key];
  for (const [key, change] of Object.entries(p.rows)) {
    const rows = new Map<string, Row>([...(before[key] ?? []), ...change.changed].map((r: Row) => [r.id, r]));
    next[key] = change.order.map((id) => rows.get(id)).filter(Boolean);
  }
  return next;
}
