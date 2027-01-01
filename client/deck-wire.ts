// The way of the Slides window, the speaker's view and the phone to the decks of the desk (docs-wire.ts, desk/slides.ts).
import { clean, isBlank } from './deck-core.ts';
import { picsAt } from './board-wire.ts';
import { wire } from './docs-wire.ts';
import type { Wire } from './docs-wire.ts';

export const DECKS: Wire = wire({ name: 'slides', one: 'deck', clean, any: (now) => !isBlank(now) });
export const { picHref, keepPic } = picsAt('slides');
