// The programs a new workflow starts on, the same ones the run form picks: a builder that writes, a reviewer that reads.
export function choiceOf(kinds: { runtime: string }[]): { build: string; review: string } {
  const has = (k: string) => kinds.find((x) => x.runtime === k)?.runtime;
  return { build: has('codex') ?? has('grok') ?? kinds[0]?.runtime ?? '', review: has('claude') ?? kinds[0]?.runtime ?? '' };
}
