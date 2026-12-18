import type { ReactNode } from 'react';

/** A part of an index page: its name in the left column, its rows in the right one. */
export function IndexSection({ title, className = '', children }: { title: string; className?: string; children: ReactNode }) {
  return <section className={`index-section ${className}`}><h2>{title}</h2><ul>{children}</ul></section>;
}

export function IndexRow({ title, about, meta, href, loupe, picture }: { title: string; about?: string; meta?: ReactNode; href?: string; loupe?: string; picture?: string }) {
  const row = <>{picture && <img src={picture} alt="" loading="lazy" draggable={false} />}<span><strong>{title}</strong>{about && <><span>, </span><span>{about}</span></>}</span><span>{meta}</span></>;
  return <li>{href
    ? <a className="index-row" href={href} data-loupe={loupe} {...(href.startsWith('http') && { target: '_blank', rel: 'noopener noreferrer' })}>{row}</a>
    : <div className="index-row">{row}</div>}</li>;
}
