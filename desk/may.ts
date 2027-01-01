// Who does something, and whether they may: the one place that answers it. The desk's route, the broker of the apps (apps.ts) and the tools of the Baker and of the chats ask here before they act.
// Alone, the owner may do everything. Roles, when they come, change this function and nothing else.
export type Actor = { kind: 'user' | 'agent' | 'app' | 'system'; id: string };
export const THE_OWNER: Actor = { kind: 'user', id: 'owner' }, THE_BAKER: Actor = { kind: 'agent', id: 'baker' };
export const system = (id: string): Actor => ({ kind: 'system', id });

// What an app was granted is known by the book of apps alone. Until that one is here, no app may do anything.
let granted: (app: string, action: string, resource: string) => boolean = () => false;
export const grantsBy = (f: typeof granted): void => { granted = f; };

export function may(actor: Actor, action: string, resource = ''): boolean {
  switch (actor?.kind) {
    case 'user': case 'system': return true;
    case 'agent': return !action.startsWith('apps.');   // an agent never puts an app in, takes one out or gives it a right: that is the owner's own press. What else it may do, its fence and its cards say
    case 'app': return granted(actor.id, action, resource) === true;
    default: return false;
  }
}
