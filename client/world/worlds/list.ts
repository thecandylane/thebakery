// The worlds beside the sea, by the names the owner reads. Nothing of a world is loaded before it is chosen: this list is all that the first load knows of them.
export interface World { id: string; name: string; water: string[]; load(): Promise<any> }   // water: four colours from top to bottom, for its row in Scenes and until it is there
export const WORLDS: World[] = [
  { id: 'orbit', name: 'Orbit', water: ['#0A0A1E', '#1B1D45', '#3E6FB0', '#E9C58A'], load: () => import('./orbit.ts') },
  { id: 'volcano', name: 'Volcano', water: ['#17131F', '#3A2233', '#8F3820', '#FF8A3D'], load: () => import('./volcano.ts') },
  { id: 'neon', name: 'Neon rain', water: ['#0E0B24', '#2A1B52', '#B03A8C', '#3FD0E0'], load: () => import('./neon.ts') },
  { id: 'north', name: 'Frozen north', water: ['#0B1B3A', '#1F6F78', '#8FD6E8', '#F2FAFF'], load: () => import('./north.ts') },
  { id: 'islands', name: 'Sky islands', water: ['#5B7FD0', '#F2A98A', '#FFE0B0', '#5FA35A'], load: () => import('./islands.ts') },
  { id: 'forest', name: 'Glow forest', water: ['#0B1428', '#14403F', '#2F8A6A', '#9CF0C0'], load: () => import('./forest.ts') },
];
export const worldNamed = <T extends { id: string; name: string }>(words: string, all: T[]): T | undefined => { const s = words.trim().toLowerCase().replace(/^the /, ''); return all.find((w) => w.id === s || w.name.toLowerCase() === s); };

// What core.ts takes (use).
export async function openWorld(d: World): Promise<any> {
  const [{ land }, m] = await Promise.all([import('../land.ts'), d.load()]);
  return land(m.realm);
}
