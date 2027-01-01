// More than one of a kind, as one reads it: 3 geese, 2 dogs on a walk. A world says it itself (Realm.many) where no rule can know.
const ODD: Record<string, string> = { goose: 'geese', mouse: 'mice', child: 'children', calf: 'calves', wolf: 'wolves', ox: 'oxen', man: 'men', woman: 'women', person: 'people', 'passer-by': 'passers-by', foot: 'feet', leaf: 'leaves', thief: 'thieves' };
const SAME = /(fish|sheep|deer|krill|cod|carp|koi|char|dace|herring|capelin|plankton|salmon|trout|squid|shrimp|tuna|bison|moose|[^su]s)$/;   // one and many are the same word, or it is many already (midges)
const HEAD = /^(.+?)( (?:of|on|in|with|from|at|for|who) .+)$/;   // what comes after it stays as it is
export function many(name: string, own?: Record<string, string>): string {
  if (own?.[name]) return own[name]!;
  if (name.includes(' and ')) return name.split(' and ').map((n) => many(n)).join(' and ');
  const h = name.match(HEAD); if (h) return many(h[1]!) + h[2]!.replace(/ a wheelchair$/, ' wheelchairs');
  const [, before, last] = name.match(/^(.*?)([^ ]*)$/)!, man = last!.match(/^(.*[a-z])(wo)?man$/);
  if (ODD[last!]) return before! + ODD[last!]; if (SAME.test(last!)) return name; if (man && last !== 'human') return `${before}${man[1]}${man[2] ?? ''}men`;
  return before! + last!.replace(/([^aeiou])y$/, '$1ie').replace(/(x|ch|sh|s|z)$/, '$1e') + 's';
}
