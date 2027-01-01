import { goLive } from './live.ts';
import { openDoors } from './phone-doors.ts';

Object.assign(globalThis, { onPhone: true });
openDoors();
await goLive();
await import('./phone.ts');
