import { useEffect, useState, type MouseEvent } from 'react';
import { defaultStyle } from '../liquid-glass/glass-wave-model';
import { look, wave } from '../wave';
import './waveLab.css';

type Key = Exclude<keyof typeof look.wave, undefined>;
type Look = typeof look;

/** Each number: its name, and the least, the most and the step of its slider. */
const groups: [string, [Key, string, number, number, number][]][] = [
  ['Movimiento', [
    ['travel', 'Duración', .8, 7, .1],
    ['anticipation', 'Espera al salir', 0, 1, .05],
    ['pull', 'Atracción al punto', 0, 60, 1],
  ]],
  ['Cristal', [
    ['amplitude', 'Deformación', 0, 90, 1],
    ['lensWidth', 'Ancho de la lente', 20, 300, 5],
    ['swell', 'Irregularidad', 0, 60, 1],
    ['aberration', 'Separación de color', 0, 2, .05],
    ['blur', 'Desenfoque', 0, 40, 1],
    ['blurBehind', 'Desenfoque detrás', 0, 400, 5],
  ]],
  ['Color', [
    ['strength', 'Intensidad', 0, 1.6, .05],
    ['lead', 'Halo delante', 0, 250, 5],
    ['tail', 'Estela', 0, 500, 5],
  ]],
  ['Bordes', [
    ['rimStrength', 'Brillo', 0, 1.6, .05],
    ['rimSoftness', 'Alcance', 0, 400, 5],
    ['rimFade', 'Tiempo hasta apagarse', .2, 6, .1],
    ['hairlineOpacity', 'Línea fina', 0, 1.6, .05],
  ]],
  ['Partículas', [
    ['particleCount', 'Cantidad', 0, 250, 1],
    ['particleSize', 'Tamaño', .5, 6, .1],
    ['particleReach', 'Alcance', 0, 300, 5],
    ['particleLife', 'Vida', .5, 6, .1],
  ]],
];

const own = defaultStyle('center') as unknown as Record<Key, number>;
const sample = ['#1f3fd6', '#2f8bff', '#7fd4ff', '#e6f6ff'];
const colourNames = ['Estela', 'Vivo', 'Claro', 'Frente'];
const photos = ['C-m0owIt5PF-02', 'BnZuS4HnMW7-01', 'DYcOiLDgj1H-12', 'CHIz71pnDfE-02'];
const SAVED = 'wave-look';

/** The site's own wave, which a reset goes back to. */
const site: Look = { ...look };

// What was tried last time, in this browser only.
try { Object.assign(look, JSON.parse(localStorage.getItem(SAVED) ?? '{}')); } catch { /* Nothing saved. */ }

export default function WaveLab() {
  const [current, setCurrent] = useState<Look>({ ...look });
  const [copied, setCopied] = useState(false);
  useEffect(() => { document.title = 'Wave'; }, []);

  const change = (next: Look) => {
    Object.assign(look, next);
    localStorage.setItem(SAVED, JSON.stringify(next));
    setCurrent(next);
    setCopied(false);
  };
  const play = ({ clientX, clientY }: MouseEvent) => void wave({ x: clientX, y: clientY }, Promise.resolve(), () => {});
  const copy = () => navigator.clipboard.writeText(JSON.stringify(current, null, 2)).then(() => setCopied(true));

  return (
    <main className="minimal-portfolio-page wave-lab" tabIndex={-1}>
      <div className="wave-lab-stage" onClick={play}>
        <h1>Toca en cualquier sitio</h1>
        <p>La onda sale de donde tocas, con los valores del panel.</p>
        <div>{photos.map(id => <img key={id} src={`/carrete/instagram/${id}-lite.webp`} alt="" draggable={false} />)}</div>
      </div>
      <form className="wave-lab-panel" onSubmit={event => event.preventDefault()}>
        {groups.map(([title, numbers]) => (
          <fieldset key={title}>
            <legend>{title}</legend>
            {numbers.map(([key, name, min, max, step]) => {
              const value = current.wave[key] ?? own[key];
              return (
                <label key={key}>
                  <span>{name}</span>
                  <output>{+value.toFixed(2)}</output>
                  {/* Drawn with elements: the wave's picture of the page has no native sliders. */}
                  <i><b style={{ width: `${(value - min) / (max - min) * 100}%` }} /></i>
                  <input type="range" min={min} max={max} step={step} value={value}
                    onChange={({ target }) => change({ ...current, wave: { ...current.wave, [key]: target.valueAsNumber } })} />
                </label>
              );
            })}
            {title === 'Color' && <>
              <label className="wave-lab-check">
                <span>Colores propios</span>
                <input type="checkbox" checked={!!current.colors} onChange={({ target }) => change({ ...current, colors: target.checked ? sample : null })} />
              </label>
              {current.colors && <div className="wave-lab-colours">{current.colors.map((colour, index) => (
                <input key={index} type="color" value={colour} aria-label={colourNames[index]} title={colourNames[index]}
                  onChange={({ target }) => change({ ...current, colors: current.colors!.map((old, at) => at === index ? target.value : old) })} />
              ))}</div>}
            </>}
          </fieldset>
        ))}
        <footer>
          <button type="button" onClick={() => change(site)}>Restablecer</button>
          <button type="button" onClick={copy}>{copied ? 'Copiado' : 'Copiar valores'}</button>
        </footer>
      </form>
    </main>
  );
}
