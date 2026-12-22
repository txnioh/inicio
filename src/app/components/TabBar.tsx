import GlassLens from '../liquid-glass/glass-lens';
import { useLight } from '../light';
import MiniPlayer from './MiniPlayer';

const tabs = [['/', 'Index'], ['/projects', 'Projects']];

/**
 * On phones: the index pages under the thumb. It stays while the pages change, so its lens travels
 * between them, and so does the record playing (on the index the records are on the page itself).
 */
export default function TabBar({ path }: { path: string }) {
  const light = useLight();
  if (!tabs.some(([href]) => href === path)) return null;
  return (
    <nav className="tab-bar">
      {path !== '/' && <MiniPlayer />}
      <div role="tablist" aria-label="Pages" data-glass-host="">
        {!light && <GlassLens value={path} />}
        {tabs.map(([href, title]) => (
          <a key={href} role="tab" href={href} aria-selected={href === path}>
            {href === path && <span data-glass-highlight="" />}
            <span>{title}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}
