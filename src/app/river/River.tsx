import { useEffect, useRef, useState } from 'react';
import { river, type River as Scene } from './scene';
import './river.css';

/** A bend of the river at Yangshuo, modelled in 3D from one photograph. Made with scripts/river. */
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
      if (import.meta.env.DEV) Object.assign(window, { river: value });
      setReady(true);
    }).catch(reason => { if (!controller.signal.aborted) { console.error(reason); setError(true); } });
    return () => { controller.abort(); made?.dispose(); scene.current = null; };
  }, [attempt]);

  return (
    <main className="river-page" data-ready={ready}>
      <canvas key={attempt} ref={canvas} tabIndex={0} role="img"
        aria-label="A jade river among karst peaks in Yangshuo on a cloudy day, drawn like an anime game: a bamboo raft with passengers, a stone landing, tents and a red balloon, seen from a bridge through leaves. Arrow keys look around, W, A, S and D move, E and Q go up and down, Home goes back."
        onKeyDown={event => {
          const act: Record<string, (s: Scene) => void> = {
            ArrowLeft: s => s.look(.08, 0), ArrowRight: s => s.look(-.08, 0), ArrowUp: s => s.look(0, .08), ArrowDown: s => s.look(0, -.08),
            '+': s => s.go(3), '=': s => s.go(3), '-': s => s.go(-3), Home: s => s.home(),
          };
          const key = event.key.toLowerCase();
          if (!scene.current || event.metaKey || event.ctrlKey || event.altKey) return;
          if ('wasdqe'.includes(key)) scene.current.hold(key, true);
          else if (act[event.key]) act[event.key](scene.current);
          else return;
          event.preventDefault();
        }}
        onKeyUp={event => scene.current?.hold(event.key.toLowerCase(), false)} />
      {!ready && <p className="river-status" role="status">{error
        ? <>The river could not be loaded. <button type="button" onClick={() => setAttempt(n => n + 1)}>Try again</button></>
        : `${Math.round(progress * 100)}%`}</p>}
      <footer className="river-caption">
        <h1>Yangshuo, Guangxi</h1>
        <p data-off={moved || !ready}><span className="river-mouse">Drag to look around, scroll or W A S D to move</span><span className="river-touch">Drag to look around, pinch to move</span></p>
        <small>Walks adapted from <a href="https://www.ianxmason.com/100style/">100STYLE</a> by Ian Mason, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></small>
      </footer>
    </main>
  );
}
