export default function PlayerIcon({ name }: { name: 'next' | 'play' | 'pause' | 'close' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {name === 'next' && <><path d="m4.5 3.5 6 4.5-6 4.5Z" fill="currentColor" stroke="none" /><path d="M12 4v8" /></>}
      {name === 'play' && <path d="M5.4 3.7v8.6L12.2 8Z" fill="currentColor" strokeWidth="1.8" />}
      {name === 'pause' && <><path d="M5.5 4v8M10.5 4v8" strokeWidth="2.5" /></>}
      {name === 'close' && <path d="m4.5 4.5 7 7m0-7-7 7" />}
    </svg>
  );
}
