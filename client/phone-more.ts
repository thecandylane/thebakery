// The looks of the phone's later screens (phone.ts, late). They are read as text by the bundler (desk/phone-bundle.ts), so this file is the phone's alone; they stand where they stood among the sheets, before the kit and after the phone's own.
import data from './data.css' with { type: 'text' };
import git from './git-view.css' with { type: 'text' };
import more from './phone-more.css' with { type: 'text' };
import { h } from './el.ts';

let done = false;
export function dress(): void { if (done) return; done = true; const own = document.querySelector('link[rel="stylesheet"]'), small = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, ''); own?.before(h('style', {}, small(git), small(data))); (own ?? document.head.lastElementChild!).after(h('style', {}, small(more))); }
