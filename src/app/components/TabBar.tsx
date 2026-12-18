import GlassLens from '../liquid-glass/glass-lens';

const tabs = [['/', 'Index'], ['/projects', 'Projects']];

/** On phones: the index pages under the thumb. It stays while the pages change, so its lens travels between them. */
export default function TabBar({ path }: { path: string }) {
  if (!tabs.some(([href]) => href === path)) return null;
  return (
    <nav className="tab-bar">
      <div role="tablist" aria-label="Pages" data-glass-host="">
        <GlassLens value={path} />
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
