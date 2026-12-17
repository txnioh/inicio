import { lazy, type ComponentType } from 'react';

// Every page of the site, so links between them turn in place behind the glass wave
// instead of reloading. A page's code is loaded before the wave turns it (`preloadRoute`),
// and from then on it renders at once: the turn never shows a loading screen.

type Page = ComponentType<any>;
type Loader = () => Promise<{ default: Page }>;

const loaders = {
  inkArticle: () => import('./writing/InkArticle'),
  watercolourArticle: () => import('./writing/WatercolourArticle'),
  carrete: () => import('./carrete/Carrete'),
  jumper: () => import('./jumper/Jumper'),
  crabInk: () => import('./jumper/ink/CrabInk'),
  neural: () => import('./neural/Neural'),
  acuarela: () => import('./acuarela/Acuarela'),
  critters: () => import('./critters/Critters'),
  robot: () => import('./robot/Robot'),
  trenes: () => import('./trenes/Trenes'),
} satisfies Record<string, Loader>;
export type PageName = keyof typeof loaders;

const paths: Record<string, PageName | 'home'> = {
  '/': 'home',
  '/writing/ink': 'inkArticle',
  '/writing/watercolour': 'watercolourArticle',
  '/carrete': 'carrete',
  '/jumper': 'jumper',
  '/jumper/marea': 'jumper',
  '/jumper/qinghua': 'jumper',
  '/jumper/skate': 'jumper',
  '/jumper/ink': 'crabInk',
  '/neural': 'neural',
  '/acuarela': 'acuarela',
  '/critters': 'critters',
  '/robot': 'robot',
  '/trains': 'trenes',
  '/trenes': 'trenes',
};

/** The page a path shows, or undefined when it is not one of the site's own (the browser loads it). */
export const routeOf = (path: string) => paths[path];

const loaded = new Map<PageName, Page>();
const lazies = new Map<PageName, Page>();

/** Loads a page's code. Resolves once the page can render without suspending. */
export async function preloadRoute(path: string) {
  const name = routeOf(path);
  if (!name || name === 'home' || loaded.has(name)) return;
  loaded.set(name, (await loaders[name]()).default);
}

/**
 * The component of a page: the loaded one once `preloadRoute` has run, a lazy one before. A page
 * first shown through its lazy one keeps it (it renders at once once loaded): changing the
 * component would mount the page a second time.
 */
export function pageView(name: PageName): Page {
  let view = lazies.get(name);
  if (view) return view;
  const ready = loaded.get(name);
  if (ready) return ready;
  if (!view) lazies.set(name, (view = lazy(loaders[name])));
  return view;
}
