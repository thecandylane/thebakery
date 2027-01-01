// Type-only: tells tsc that creature-core.ts's functions are globals in overlay.ts and widget.ts,
// because the host concatenates the files into one script. Never served.
type Creature = import('./creature-core.ts').Creature;
type CreaturePlan = import('./creature-core.ts').Plan;
type CreatureCore = typeof import('./creature-core.ts');
declare function rng(seed: number): () => number;
declare function plan(seed: number, opts?: { scale?: number }): CreaturePlan;
declare function create(p: CreaturePlan, x: number, y: number, area?: { w: number; h: number }): Creature;
declare function step(c: Creature, dt: number, target: { x: number; y: number }): number;
declare function wander(c: Creature, geo: BakeryGeo | null, rnd: () => number): { x: number; y: number; pause: number };
declare function drawCreature(pen: Parameters<CreatureCore['drawCreature']>[0], c: Creature): void;
