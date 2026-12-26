import type { ComponentType, ReactElement } from 'react';
import Home from './Home';

/** A page under the link back to the index. */
const withBack = (page: ReactElement) => <>
  <nav className="back-to-index" aria-label="Site"><a className="minimal-basic-link" href="/">Back to Index</a></nav>
  {page}
</>;
const page = (load: () => Promise<{ default: ComponentType }>) => async () => {
  const { default: Page } = await load();
  return withBack(<Page />);
};
const jumper = (props: { variant?: 'jumper' | 'skate'; initialSkin?: 'marea' | 'qinghua' }) => async () => {
  const { default: Jumper } = await import('./jumper/Jumper');
  return withBack(<Jumper {...props} />);
};

/** Every page of the site: its path, and how to load it ready to render. */
const pages: Record<string, () => Promise<ReactElement>> = {
  '/': async () => <Home />,
  '/projects': page(() => import('./ProjectsPage')),
  '/wave': page(() => import('./wave-lab/WaveLab')),
  '/writing/ink': page(() => import('./writing/InkArticle')),
  '/writing/watercolour': page(() => import('./writing/WatercolourArticle')),
  '/carrete': page(() => import('./carrete/Carrete')),
  '/jumper': jumper({}),
  '/jumper/marea': jumper({ initialSkin: 'marea' }),
  '/jumper/qinghua': jumper({ initialSkin: 'qinghua' }),
  '/jumper/skate': jumper({ variant: 'skate' }),
  '/jumper/ink': page(() => import('./jumper/ink/CrabInk')),
  '/neural': page(() => import('./neural/Neural')),
  '/acuarela': page(() => import('./acuarela/Acuarela')),
  '/critters': page(() => import('./critters/Critters')),
  '/river': page(() => import('./river/River')),
  '/robot': page(() => import('./robot/Robot')),
  '/trains': page(() => import('./trenes/Trenes')),
  '/trenes': page(() => import('./trenes/Trenes')),
};

export const pageAt = (url: string) => pages[new URL(url).pathname.replace(/(.)\/+$/, '$1')];

export const notFound = async () => withBack(<main className="minimal-portfolio-page">
  <div className="minimal-portfolio-shell">
    <article className="minimal-article">
      <header><h1>Page not found</h1></header>
      <p>This page doesn’t exist.</p>
    </article>
  </div>
</main>);
