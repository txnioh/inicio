import { useState } from 'react';
import { projects } from '../projects';

export default function ProjectShowcase() {
  const [filter, setFilter] = useState('all');
  return (
    <section className="minimal-project-list page-index">
      <div className="project-list-heading minimal-reveal-line">
        <h3 id="projects-title">Projects</h3>
        <div className="project-filters" role="group" aria-label="Filter projects">
          {['all', 'apps', 'lab'].map(group => <button key={group} type="button"
            aria-pressed={filter === group} onClick={() => setFilter(group)}>
            {group === 'all' ? 'All' : group === 'apps' ? 'Apps' : 'Lab'}
          </button>)}
        </div>
      </div>
      <ul>
        <li>
          <ul>
            {projects.filter(project => filter === 'all' || project.group === filter).map((project) => (
              <li key={project.title}>
                <a
                  className="minimal-row-link minimal-reveal-line"
                  href={project.href}
                  target={project.href.startsWith('/') ? undefined : '_blank'}
                  rel="noopener noreferrer"
                >
                  <div className="project-name"><h2>{project.title}</h2>
                  </div>
                  <span className="minimal-row-meta" aria-label={`${project.group} project, ${project.date}`}>
                    {project.date.slice(-4)}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </li>
      </ul>
    </section>
  );
}
