import { useEffect } from 'react';
import EdgeGlass from './components/EdgeGlass';
import { IndexRow, IndexSection } from './components/IndexSection';
import Loupe, { loadPictures } from './components/Loupe';
import { useLight } from './light';
import { projects } from './projects';

const picture = (name: string) => `/projects/${name}.webp`;

// With the page's code, which is loaded ahead of the page. (Phones have cards in place of the loupe.)
if (matchMedia('(hover: hover)').matches) loadPictures(projects.flatMap(({ items }) => items.map(item => picture(item.picture))));

export default function ProjectsPage() {
  const light = useLight();
  useEffect(() => { document.title = 'Projects · Antonio J. Gonzalez'; }, []);
  return (
    <main className="minimal-portfolio-page index-page projects-page" tabIndex={-1}>
      <header><h1>Projects</h1></header>
      <Loupe beside>
        {projects.map(({ group, items }) => (
          <IndexSection key={group} title={group}>
            {items.map(({ title, about, year, href, picture: name }) => (
              <IndexRow key={title} title={title} about={about} meta={year} href={href} loupe={picture(name)} picture={picture(`${name}-tall`)} />
            ))}
          </IndexSection>
        ))}
      </Loupe>
      {!light && <EdgeGlass />}
    </main>
  );
}
