import { useEffect, useRef, useState } from 'react';
import { river, type River as Scene } from './scene';
import './river.css';

/** One photograph of Yangshuo, rebuilt as a place. Made with scripts/river. */
export default function River() {
  const canvas = useRef<HTMLCanvasElement>(null), scene = useRef<Scene | null>(null);
  const [progress, setProgress] = useState(0), [ready, setReady] = useState(false), [moved, setMoved] = useState(false);
  const [error, setError] = useState(false), [attempt, setAttempt] = useState(0);

  useEffect(() => {
    document.title = 'River · Antonio J. Gonzalez';
    const controller = new AbortController();
    let made: Scene | undefined;
    setError(false); setReady(false); setProgress(0);
    river(canvas.current!, matchMedia('(prefers-reduced-motion: reduce)').matches, controller.signal, setProgress, () => setMoved(true)).then(value => {
      if (controller.signal.aborted) return value.dispose();
      made = scene.current = value;
      setReady(true);
    }).catch(reason => { if (!controller.signal.aborted) { console.error(reason); setError(true); } });
    return () => { controller.abort(); made?.dispose(); scene.current = null; };
  }, [attempt]);

  return (
    <main className="river-page" data-ready={ready}>
      <canvas key={attempt} ref={canvas} tabIndex={0} role="img"
        aria-label="A green river between karst hills in Yangshuo, seen from a bridge through leaves, with a bamboo raft. Arrow keys look around, plus and minus move along the river, Home goes back."
        onKeyDown={event => {
          const act: Record<string, (s: Scene) => void> = {
            ArrowLeft: s => s.look(.08, 0), ArrowRight: s => s.look(-.08, 0), ArrowUp: s => s.look(0, .08), ArrowDown: s => s.look(0, -.08),
            '+': s => s.walk(.12), '=': s => s.walk(.12), '-': s => s.walk(-.12), Home: s => s.home(),
          };
          if (!act[event.key] || !scene.current || event.metaKey || event.ctrlKey || event.altKey) return;
          event.preventDefault();
          act[event.key](scene.current);
        }} />
      {!ready && <p className="river-status" role="status">{error
        ? <>The river could not be loaded. <button type="button" onClick={() => setAttempt(n => n + 1)}>Try again</button></>
        : `${Math.round(progress * 100)}%`}</p>}
      <footer className="river-caption">
        <h1>Yangshuo, Guangxi</h1>
        <p data-off={moved || !ready}><span className="river-mouse">Drag to look around, scroll to go down to the river</span><span className="river-touch">Drag to look around, pinch to go down to the river</span></p>
      </footer>
    </main>
  );
}
