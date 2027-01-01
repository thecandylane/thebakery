// The workflow of each project, saved by the owner. Ship is the default when a project has none.
// Called from desk/server.ts (save, restore, start) and desk/flows.ts flows() so the page can show it.
// No other file keeps a project's step list. DATA/recipes.json is { [projectId]: RecipeStep[] }.
// '*' is the workflow of every project without its own: a preset sets it (presets.ts), and going back takes it out.
// RecipeStep is { id, kind, name, who?, words?, command? } from flows/types.ts.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA } from './host-link.ts';
import { clean, whyNot } from '../flows/recipe.ts';
import type { RecipeStep } from '../flows/types.ts';

const FILE = join(DATA, 'recipes.json');
let all: Record<string, RecipeStep[]> = {};
try { const j = JSON.parse(readFileSync(FILE, 'utf8')); if (j && typeof j === 'object' && !Array.isArray(j)) all = j; } catch { /* none yet */ }

const keep = () => {
  mkdirSync(DATA, { recursive: true, mode: 0o700 });
  writeFileSync(`${FILE}.new`, JSON.stringify(all), { mode: 0o600 });
  renameSync(`${FILE}.new`, FILE);
};

export const recipes = (): Record<string, RecipeStep[]> => all;
export const recipeOfProject = (project: string): RecipeStep[] | undefined => all[project] ?? all['*'];

export function saveRecipe(project: string, list: unknown): RecipeStep[] {
  const kept = clean(list); if (typeof kept === 'string') throw new Error(kept);
  const bad = whyNot(kept); if (bad) throw new Error(bad);
  all[project] = kept; keep(); return kept;
}

export function dropRecipe(project: string): void {
  if (!all[project]) return;
  delete all[project]; keep();
}

export const hasRecipes = (): boolean => existsSync(FILE);
