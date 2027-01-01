// What a chat has cost, from the engine's lastUsage.totalCostUsd. No price of our own.
// A program's own sub-agents stay out of the sum: Claude's total_cost_usd is the session total (sub-agents included),
// and omp's get_session_stats.cost is that session's own. omp's children that are chats of their own (a lead label) are not in that total.

export interface UsageIn {
  inputTokens?: number;
  outputTokens?: number;
  totalCostUsd?: number;
  contextWindowUsedTokens?: number;
  contextWindowMaxTokens?: number;
}

export interface UsageOut {
  in: number;
  out: number;
  ctx?: number;
  max?: number;
  cost?: number;
}

const kept = new Map<string, number>();

// The last value above zero. A crash sends zero; that is not a new price. Absent stays absent until one was told.
export function remember(id: string, raw: unknown): number | undefined {
  const n = typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 ? raw : undefined;
  if (n !== undefined && n > 0) { kept.set(id, n); return n; }
  const had = kept.get(id);
  if (n === 0 && had !== undefined && had > 0) return had;
  return n ?? had;
}

export function toldCost(id: string, raw: unknown): boolean {
  return (typeof raw === 'number' && Number.isFinite(raw)) || kept.has(id);
}

// Pass the cost on, also when the window is unknown. null only when neither is known.
export function usageOf(id: string, u: UsageIn | null | undefined): UsageOut | null {
  const raw = u ?? {}, cost = remember(id, raw.totalCostUsd), told = toldCost(id, raw.totalCostUsd);
  const window = typeof raw.contextWindowUsedTokens === 'number' && (raw.contextWindowMaxTokens ?? 0) > 0;
  if (!window && !told) return null;
  return {
    in: raw.inputTokens ?? 0, out: raw.outputTokens ?? 0,
    ...(window ? { ctx: raw.contextWindowUsedTokens, max: raw.contextWindowMaxTokens } : {}),
    ...(typeof cost === 'number' ? { cost } : {}),
  };
}

// $1.20. Below one cent: nothing. Never $0.00.
export function money(n: number): string | null {
  if (!(n >= 0.01)) return null;
  return `$${n.toFixed(2)}`;
}

// A named plan that is not API billing. Empty, or a pay-as-you-go label: the plan does not pay.
export function planPays(label: unknown): boolean {
  const s = typeof label === 'string' ? label.trim() : '';
  return !!s && !/^(api|pay[- ]as[- ]you[- ]go|none|usage[- ]based)$/i.test(s);
}

export interface HelperCost { id: string; cost?: number; told: boolean }

export interface Price { line: string; tip: string }

// A helper that was closed still counts: the last cost we had. One that is gone and was never told makes the sum "over".
const seenHelpers = new Map<string, Map<string, { cost?: number; told: boolean }>>();
export type HelperMem = Record<string, Record<string, { cost?: number; told: boolean }>>;
export const helpersSnapshot = (): HelperMem => Object.fromEntries([...seenHelpers].filter(([, mem]) => mem.size).map(([lead, mem]) => [lead, Object.fromEntries(mem)]));
export function restoreHelpers(mem: HelperMem): void {
  seenHelpers.clear();
  for (const [lead, rows] of Object.entries(mem)) seenHelpers.set(lead, new Map(Object.entries(rows)));
}
export function clearHelpers(): void { seenHelpers.clear(); }

export function heldHelpers(lead: string, now: HelperCost[], moved: string[] = []): HelperCost[] {
  const mem = seenHelpers.get(lead) ?? new Map();
  seenHelpers.set(lead, mem);
  for (const id of moved) mem.delete(id);
  for (const h of now) {
    if (!h.id) continue;
    const prev = mem.get(h.id);
    if (h.told && typeof h.cost === 'number' && h.cost > 0) mem.set(h.id, { cost: h.cost, told: true });
    else if (prev?.told) mem.set(h.id, { cost: prev.cost, told: true });
    else mem.set(h.id, { told: false });
  }
  return [...mem.entries()].map(([id, v]) => ({ id, cost: v.cost, told: v.told }));
}

// The line is this chat's own cost. The tip has the plan, and the sum with helpers. A helper counted once.
export function priceOf(own: { cost?: number; told: boolean }, helpers: HelperCost[], plan: boolean): Price {
  const seen = new Set<string>();
  let extra = 0, gap = false;
  for (const h of helpers) {
    if (!h.id || seen.has(h.id)) continue;
    seen.add(h.id);
    if (!h.told) { gap = true; continue; }
    extra += h.cost ?? 0;
  }
  const line = own.told ? money(own.cost ?? 0) ?? '' : '';
  const sum = money((own.told ? own.cost ?? 0 : 0) + extra);
  const tip: string[] = [];
  if (!own.told) tip.push('no price');
  if (plan && own.told) tip.push('at list price, your plan pays');
  if (seen.size && sum) tip.push(gap || !own.told ? `with helpers over ${sum}` : `with helpers ${sum}`);
  return { line, tip: tip.join(' · ') };
}
