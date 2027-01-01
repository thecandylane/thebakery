// The sea behind the guide while the engine is missing or still starts: there is no desk yet (first-boot.ts), and nobody should meet the Bakery on an empty page. It goes when the desk comes with a sea of its own.
import { defaults } from './settings.ts';
import { createView, type ViewDeps } from './world-view.ts';

export function firstSea(): () => void {
  const settings = defaults(), state = { demo: false, projects: [], spaces: [], threads: [], approvals: [], machines: [], phones: [], flows: { runs: [] }, scope: {} }, none = () => {};
  const view = createView(document.getElementById('desk')!, {
    settings: () => settings, state: () => state, rects: () => [], phone: () => false, audio: () => null, bare: () => false,
    nav: none, open: none, chose: none, working: none, world: none, knock: none, frame: none, shove: none, jolt: none,
  } as unknown as ViewDeps);
  return () => view.dispose();
}
