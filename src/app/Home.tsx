import { useEffect } from 'react';
import { IndexRow, IndexSection } from './components/IndexSection';
import FooterRobotMark from './components/FooterRobotMark';
import InkWritingLink from './components/InkWritingLink';
import LocalTime from './components/LocalTime';
import Loupe from './components/Loupe';
import RecordShelf from './components/RecordShelf';
import { VinylPlayer } from './components/VinylPlayer';
import { projects } from './projects';

/** The contact sheet: frames of Carrete, left to right. */
const frames = ['DYcOiLDgj1H-01', 'C-m0owIt5PF-02', 'DYcOiLDgj1H-12', 'BnZuS4HnMW7-01', 'DYcOiLDgj1H-05', 'CDHH-ijHGdi-02', 'Bs3SsFCnHVC-01', 'DTV2Pz_gr_y-02', 'BxA4IlLHUk8-02', 'C-m0owIt5PF-04', 'CHIz71pnDfE-02']
  .map(id => `/carrete/instagram/${id}-lite.webp`);

export default function Home() {
  useEffect(() => { document.title = 'Antonio J. Gonzalez'; }, []);
  return (
    <main className="minimal-portfolio-page index-page" tabIndex={-1}>
      <header>
        <h1>Antonio J. Gonzalez</h1>
        <p>I build software for the web, with a soft spot for thoughtful interfaces and small interactions.</p>
      </header>

      <IndexSection title="Work">
        <IndexRow title="Omada" about="fullstack" />
        <IndexRow title="NTT DATA" about="fullstack" />
        <IndexRow title="Cemosa" about="fullstack" />
      </IndexSection>

      <IndexSection title="Projects" className="index-section-projects">
        <IndexRow title="All projects" about="apps and experiments" meta={projects.flatMap(({ items }) => items).length} href="/projects" />
      </IndexSection>

      <IndexSection title="Writing">
        <IndexRow title="Painting a photo in watercolour" meta="Sep 2026" href="/writing/watercolour" />
        <InkWritingLink />
      </IndexSection>

      <IndexSection title="Photos" className="index-section-photos">
        <li>
          <Loupe>
            <a className="contact-sheet" href="/carrete" aria-label="Carrete, photographs">
              {frames.map(src => <img key={src} src={src} data-loupe={src} alt="" draggable={false} decoding="async" fetchPriority="low" />)}
            </a>
          </Loupe>
        </li>
      </IndexSection>

      <IndexSection title="Elsewhere" className="index-section-elsewhere">
        <IndexRow title="GitHub" about="@txnioh" href="https://github.com/txnioh" />
        <IndexRow title="LinkedIn" about="in/txnio" href="https://www.linkedin.com/in/txnio/" />
        <IndexRow title="Email" about="txniodev@gmail.com" href="mailto:txniodev@gmail.com" />
      </IndexSection>

      <IndexSection title="Playing" className="index-section-playing">
        <li><VinylPlayer /></li>
        <li><RecordShelf /></li>
      </IndexSection>

      <footer className="minimal-footer">
        <div className="minimal-footer-row"><p><LocalTime /> in Madrid, Spain</p><FooterRobotMark /></div>
      </footer>
    </main>
  );
}
