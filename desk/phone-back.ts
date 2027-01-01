// The back of the phone on the mini: the desk's server with no screen and no work of its own (server.ts, HEADLESS), started by engine/dev.bakery.phone-back.plist.
// A file of its own, so that a checkout from before the two halves does not start at all. Its server.ts would be a second full desk there: it knows neither the key nor the list, and it goes on with chats.
process.env.BAKERY_HEADLESS = '1';
const { openDesk } = await import('./server.ts'); openDesk();
export {};
