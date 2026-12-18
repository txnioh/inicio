import { useEffect, type ReactNode } from 'react';
import InkWritingLink from './components/InkWritingLink';
import LocalTime from './components/LocalTime';
import ProjectShowcase from './components/ProjectShowcase';
import RobotWardrobe from './components/RobotWardrobe';
import { VinylPlayer } from './components/VinylPlayer';

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="minimal-basic-link" href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

export default function Home() {
  useEffect(() => { document.title = 'Antonio J. Gonzalez'; }, []);
  return (
    <main className="minimal-portfolio-page" tabIndex={-1}>
      <div className="minimal-portfolio-shell">
        <div className="minimal-homepage">
          <article className="minimal-article">
            <header>
              <h1>Antonio J. Gonzalez</h1>
            </header>

            <VinylPlayer />

            <div className="minimal-home-intro">
              <p>
                I build software for the web, with a soft spot for thoughtful interfaces
                and small interactions.
              </p>

              <p>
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

              <p>
                Away from the screen, I take <a className="minimal-basic-link" href="/carrete">photographs</a>.
              </p>
              <nav className="minimal-contact-links" aria-label="Contact">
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
              <h3 id="writing-title">Writing</h3>
              <ul><li><ul>
                <li>
                  <a className="minimal-row-link" href="/writing/watercolour">
                    <h2>Painting a photo in watercolour</h2>
                    <span className="minimal-row-meta"><span>2026</span><span aria-hidden="true">/</span><span>Read</span></span>
                  </a>
                </li>
                <li><InkWritingLink /></li>
              </ul></li></ul>
            </div>
          </section>

          <footer className="minimal-footer">
            <div className="minimal-footer-row">
              <p><LocalTime /> in Madrid, Spain</p>
              <RobotWardrobe />
            </div>
          </footer>
        </div>
      </div>
    </main>
  );
}
