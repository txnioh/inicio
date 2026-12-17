import { Suspense, type ReactNode } from 'react';
import InkWritingLink from './components/InkWritingLink';
import LocalTime from './components/LocalTime';
import PageEnter from './components/PageEnter';
import BackToIndex from './components/BackToIndex';
import ProjectShowcase from './components/ProjectShowcase';
import RobotWardrobe from './components/RobotWardrobe';
import { VinylPlayer } from './components/VinylPlayer';
import { pageView } from './routes';
import usePageNavigation from './usePageNavigation';

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="minimal-basic-link" href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

// (data-route-loading: the arrival waits for the page itself before the wave uncovers it.)
const loading = (label: string) => <main className="minimal-portfolio-page" aria-label={label} data-route-loading="" />;
const loadingArticle = <main className="minimal-portfolio-page" data-route-loading=""><div className="minimal-portfolio-shell" role="status">Loading article…</div></main>;

export default function App() {
  const { path, arrived } = usePageNavigation();
  if (path === '/') return <Home arrived={arrived} />;
  return <><BackToIndex />{renderPage(path)}</>;
}

function renderPage(path: string) {
  if (path === '/jumper/ink') { const CrabInk = pageView('crabInk'); return <Suspense fallback={loading('Cargando el taller de tinta')}><CrabInk /></Suspense>; }
  if (path === '/jumper' || path === '/jumper/marea' || path === '/jumper/qinghua' || path === '/jumper/skate') { const Jumper = pageView('jumper'); return <Suspense fallback={loading('Loading Jumper')}><Jumper key={path} variant={path === '/jumper/skate' ? 'skate' : 'jumper'} initialSkin={path === '/jumper/marea' ? 'marea' : path === '/jumper/qinghua' ? 'qinghua' : undefined} /></Suspense>; }
  if (path === '/neural') { const Neural = pageView('neural'); return <Suspense fallback={<main style={{ position: 'fixed', inset: 0, background: '#000' }} aria-label="Cargando la red neuronal" data-route-loading="" />}><Neural /></Suspense>; }
  if (path === '/acuarela') { const Acuarela = pageView('acuarela'); return <Suspense fallback={loading('Loading Acuarela')}><Acuarela /></Suspense>; }
  if (path === '/critters') { const Critters = pageView('critters'); return <Suspense fallback={loading('Loading critters')}><Critters /></Suspense>; }
  if (path === '/robot') { const Robot = pageView('robot'); return <Suspense fallback={loading('Cargando el robot')}><Robot /></Suspense>; }
  if (path === '/trains' || path === '/trenes') { const Trenes = pageView('trenes'); return <Suspense fallback={loading('Loading the station')}><Trenes /></Suspense>; }
  if (path === '/carrete') { const Carrete = pageView('carrete'); return <Suspense fallback={loading('Loading camera roll')}><Carrete /></Suspense>; }
  if (path === '/writing/watercolour') { const Article = pageView('watercolourArticle'); return <Suspense fallback={loadingArticle}><Article /></Suspense>; }
  if (path === '/writing/ink') { const Article = pageView('inkArticle'); return <Suspense fallback={loadingArticle}><Article /></Suspense>; }
  return <main className="minimal-portfolio-page"><div className="minimal-portfolio-shell minimal-article">
    <header><h1>Page not found</h1></header><p>This page doesn’t exist.</p>
  </div></main>;
}

export function Home({ arrived }: { arrived: boolean }) {
  return (
    <main className="minimal-portfolio-page" tabIndex={-1}>
      <PageEnter className="minimal-portfolio-shell" skipAnimation={arrived}>
        <div className="minimal-homepage">
          <article className="minimal-article">
            <header>
              <h1 className="minimal-reveal-line">Antonio J. Gonzalez</h1>
            </header>

            <VinylPlayer />

            <div className="minimal-home-intro">
              <p className="minimal-reveal-line">
                I build software for the web, with a soft spot for thoughtful interfaces
                and small interactions.
              </p>

              <p className="minimal-reveal-line">
                Previously, fullstack at{' '}
                <span className="minimal-inline-label minimal-company-label">
                  <img className="minimal-ntt-logo" src="/logos/ntt-data-48.webp" width="16" height="16" alt="" />
                  ntt data
                </span> and{' '}
                <span className="minimal-inline-label minimal-company-label">
                  <img src="/logos/cemosa-48.webp" width="16" height="16" alt="" />
                  cemosa
                </span>.
              </p>

              <p className="minimal-reveal-line">
                Away from the screen, I take <a className="minimal-basic-link" href="/carrete">photographs</a>.
              </p>
              <nav className="minimal-contact-links minimal-reveal-line" aria-label="Contact">
                <a className="minimal-basic-link" href="mailto:txniodev@gmail.com">Email</a>
                <ExternalLink href="https://github.com/txnioh">GitHub</ExternalLink>
                <ExternalLink href="https://www.linkedin.com/in/txnio/">LinkedIn</ExternalLink>
              </nav>
            </div>
          </article>

          <section className="minimal-section" aria-labelledby="projects-title">
            <ProjectShowcase />
          </section>

          <section className="minimal-section" aria-labelledby="writing-title">
            <div className="minimal-project-list">
              <h3 id="writing-title" className="minimal-reveal-line">Writing</h3>
              <ul><li><ul>
                <li>
                  <a className="minimal-row-link minimal-reveal-line" href="/writing/watercolour">
                    <h2>Painting a photo in watercolour</h2>
                    <span className="minimal-row-meta"><span>2026</span><span aria-hidden="true">/</span><span>Read</span></span>
                  </a>
                </li>
                <li><InkWritingLink /></li>
              </ul></li></ul>
            </div>
          </section>

          <footer className="minimal-footer">
            <div className="minimal-footer-row minimal-reveal-line">
              <p><LocalTime /> in Madrid, Spain</p>
              <RobotWardrobe />
            </div>
          </footer>
        </div>
      </PageEnter>
    </main>
  );
}
