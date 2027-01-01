// The slots of own keys, who makes each one's model and which program uses it: the one file the engine reads too (engine/server/key-makers.json). A maker marked proposed has words the owner has not approved yet.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const MAKERS = JSON.parse(readFileSync(join(import.meta.dirname, 'engine', 'server', 'key-makers.json'), 'utf8'));
export const SLOTS = Object.keys(MAKERS);
