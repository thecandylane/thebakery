// The way of the Design window and the phone to the designs of the desk (docs-wire.ts, desk/designs.ts).
import { picsAt } from './board-wire.ts';
import { clean, thinOf } from './design-core.ts';
import { wire } from './docs-wire.ts';
import type { Wire } from './docs-wire.ts';

export const DESIGNS: Wire = wire({ name: 'designs', one: 'design', clean, any: (now) => thinOf(now).length > 0 });
export const { picHref, keepPic } = picsAt('designs');
