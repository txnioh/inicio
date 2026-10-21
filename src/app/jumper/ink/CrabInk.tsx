import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { InkStudio, initialStats } from './studio';
import { defaults, clamp, example, type Stroke, type BrushSettings } from './brush';
import './ink.css';

function Icon({ name }: { name: 'play' | 'pause' | 'undo' | 'clear' | 'download' | 'drop' | 'arrow' }) {
  return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === 'play' ? <path d="m8 5 11 7-11 7Z"/> : name === 'pause' ? <path d="M8 5v14M16 5v14"/> : name === 'undo' ? <path d="m9 4-6 6 6 6M3 10h11a6 6 0 0 1 0 12"/> : name === 'clear' ? <><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/></> : name === 'download' ? <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/> : name === 'drop' ? <path d="M12 3C10 7 5 11 5 15a7 7 0 0 0 14 0c0-4-5-8-7-12Z"/> : <path d="M4 12h16m-6-6 6 6-6 6"/>}
  </svg>;
}

export default function CrabInk() {
  const host = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLCanvasElement>(null);
  const output = useRef<HTMLCanvasElement>(null);
  const engine = useRef<InkStudio | null>(null);
  const strokes = useRef<Stroke[]>(example('enso'));
  const activePointer = useRef<number | null>(null);
  const [count, setCount] = useState(strokes.current.length);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<BrushSettings>(defaults);
  const [stats, setStats] = useState(initialStats);
  const [error, setError] = useState('');
  const [view, setView] = useState<'studio' | 'paper' | 'brush'>('studio');
  const [retry, setRetry] = useState(0);
  const [started, setStarted] = useState(false);
  const [hasMarks, setHasMarks] = useState(false);

  function renderDrawing() {
    const canvas = input.current;if(!canvas)return;
    const ctx=canvas.getContext('2d')!,size=canvas.width;
    ctx.clearRect(0,0,size,size);ctx.lineCap=ctx.lineJoin='round';ctx.strokeStyle='#30342e';ctx.fillStyle='#30342e';
    for(const stroke of strokes.current){
      if(stroke.length===1){const p=stroke[0];ctx.beginPath();ctx.arc(p.x*size,p.y*size,(1.5+p.p*3)*size/450,0,Math.PI*2);ctx.fill();}
      for(let i=1;i<stroke.length;i++){const a=stroke[i-1],b=stroke[i];ctx.lineWidth=(1.3+(a.p+b.p)*2.7)*size/450;ctx.beginPath();ctx.moveTo(a.x*size,a.y*size);ctx.lineTo(b.x*size,b.y*size);ctx.stroke();}
    }
  }
  useEffect(()=>{renderDrawing();},[]);
  useEffect(()=>{
    const oldTitle=document.title,oldLang=document.documentElement.lang;
    document.title='Jumper · Taller de tinta';document.documentElement.lang='es';
    let active=true;setStats(initialStats);setError('');setStarted(false);setHasMarks(false);
    let studio:InkStudio|undefined;
    try{
      studio=new InkStudio(host.current!,output.current!,{...settings},value=>{if(active){setStats(value);if(value.progress>0)setHasMarks(true);}},message=>{if(active)setError(message);});
      engine.current=studio;
      void studio.load().catch(reason=>{if(active){setError(reason instanceof Error?reason.message:'No se pudo iniciar el taller.');studio?.dispose();engine.current=null;}});
    }catch(reason){setError(reason instanceof Error?reason.message:'No se pudo crear la vista 3D.');}
    return()=>{active=false;studio?.dispose();engine.current=null;document.title=oldTitle;document.documentElement.lang=oldLang;};
  },[retry]);
  useEffect(()=>{if(engine.current)engine.current.settings={...settings};},[settings]);

  function change(key:keyof BrushSettings,value:number){setSettings(current=>({...current,[key]:value}));}
  function cancelCopy(){engine.current?.stop();setStarted(false);}
  function selectExample(kind:'enso'|'mountain'|'bamboo'){cancelCopy();strokes.current=example(kind);setCount(strokes.current.length);renderDrawing();}
  function clear(){cancelCopy();strokes.current=[];setCount(0);renderDrawing();engine.current?.clear();setHasMarks(false);}
  function undo(){cancelCopy();strokes.current.pop();setCount(strokes.current.length);renderDrawing();}
  function pointer(event:PointerEvent<HTMLCanvasElement>){
    if(stats.running||error)return;
    if(event.type==='pointerdown'){
      if(activePointer.current!==null||event.button!==0)return;
      cancelCopy();activePointer.current=event.pointerId;event.currentTarget.setPointerCapture(event.pointerId);strokes.current.push([]);
    }
    if(activePointer.current!==event.pointerId)return;
    const rect=event.currentTarget.getBoundingClientRect();
    const events=event.nativeEvent.getCoalescedEvents?.()??[event.nativeEvent];
    const stroke=strokes.current[strokes.current.length-1];
    for(const point of events.length?events:[event.nativeEvent]){
      const x=clamp((point.clientX-rect.left)/rect.width,.025,.975),y=clamp((point.clientY-rect.top)/rect.height,.025,.975),t=point.timeStamp;
      const last=stroke[stroke.length-1];
      if(last&&Math.hypot(x-last.x,y-last.y)<.001)continue;
      const velocity=last?Math.hypot(x-last.x,y-last.y)/Math.max(.004,(t-last.t)/1000):.1;
      const p=event.pointerType==='pen'?clamp(point.pressure||.05,.05,1):clamp(.85/(1+velocity*.65),.18,.9);
      stroke.push({x,y,p,t});
    }
    setCount(strokes.current.length);renderDrawing();
  }
  function release(event:PointerEvent<HTMLCanvasElement>){if(activePointer.current!==event.pointerId)return;activePointer.current=null;if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);}
  function copy(){if(!count||!stats.ready||activePointer.current!==null)return;engine.current?.copy(strokes.current);setStarted(true);setHasMarks(false);}
  const status=stats.warning||(error?'Simulación detenida':!stats.ready?'Preparando el taller':stats.done?'La copia está lista':stats.running?(stats.contacts?'Trazando sobre el papel':'Levantando el pincel'):started?'En pausa':'Esperando tu dibujo');

  return <main className="ink-studio" tabIndex={-1}>
    <header className="ink-nav"><a href="/jumper" className="ink-wordmark"><span className="ink-mark" aria-hidden="true">墨</span><span>Jumper / Ink</span></a><div className="ink-nav-actions"><button aria-expanded={settingsOpen} aria-controls="ink-settings-panel" onClick={()=>setSettingsOpen(open=>!open)}>Settings</button><a href="/" className="ink-index">Índice ↗</a></div></header>
    <div className="ink-workbench">
      <section className="ink-sketch-panel" aria-labelledby="ink-drawing-heading">
        <div className="ink-panel-title"><h2 id="ink-drawing-heading">Dibuja</h2><div className="ink-tools"><button onClick={undo} disabled={!count||stats.running} aria-label="Deshacer último trazo" title="Deshacer"><Icon name="undo"/></button><button onClick={clear} disabled={stats.running} aria-label="Limpiar dibujo y copia" title="Limpiar"><Icon name="clear"/></button></div></div>
        <div className={`ink-drawing-paper${stats.running?' ink-locked':''}`}>
          <span className="ink-paper-corner ink-paper-corner-a"/><span className="ink-paper-corner ink-paper-corner-b"/>
          <canvas ref={input} width="1000" height="1000" onPointerDown={pointer} onPointerMove={pointer} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} aria-label="Lienzo de dibujo. Dibuja con el ratón, el dedo o un lápiz; también puedes elegir uno de los ejemplos."/>
          {!count?<div className="ink-empty"><span>Dibuja aquí.</span></div>:null}

        </div>
        <div className="ink-examples"><button onClick={()=>selectExample('enso')} disabled={stats.running}>Ensō <span>◯</span></button><button onClick={()=>selectExample('mountain')} disabled={stats.running}>Montaña <span>⌁</span></button><button onClick={()=>selectExample('bamboo')} disabled={stats.running}>Bambú <span>竹</span></button></div>
        <div className="ink-copy-actions"><button className="ink-copy" onClick={copy} disabled={!stats.ready||!count||stats.running||!!error}><span>{stats.done?'Repetir':'Copiar'}</span><Icon name="arrow"/></button></div>
      </section>
      <section className="ink-robot-panel" aria-labelledby="ink-robot-heading">
        <div className="ink-panel-title"><h2 id="ink-robot-heading">Jumper</h2><div className="ink-views" aria-label="Vista de la cámara">{([['studio','Taller'],['paper','Papel'],['brush','Pincel']]as const).map(([id,label])=><button key={id} aria-pressed={view===id} onClick={()=>{setView(id);engine.current?.view(id);}} disabled={!stats.ready}>{label}</button>)}</div></div>
        <div className="ink-scene-wrap">
          <div ref={host} className="ink-scene"/>
          {!stats.ready||error?<div className="ink-loading" role={error?'alert':'status'}><span className="ink-loading-glyph">墨</span><p>{error||'Preparando el papel, la tinta y las pinzas…'}</p>{error?<button onClick={()=>setRetry(n=>n+1)}>Reiniciar el taller</button>:<small>Cargando el modelo físico de Jumper</small>}</div>:null}
          <div className="ink-scene-caption"><span className={`ink-status-dot${stats.running?' is-active':''}`}/><span role="status">{status}</span>{stats.running||started?<span className="ink-progress-number">{Math.round(stats.progress*100)}%</span>:null}</div>
          <div className="ink-result"><div className="ink-result-label"><span>Tinta</span><button onClick={()=>engine.current?.export()} disabled={!hasMarks} aria-label="Descargar copia en PNG" title="Descargar PNG"><Icon name="download"/></button></div><canvas ref={output} width="600" height="600" aria-label="Copia producida por el contacto de las cerdas"/><span className="ink-result-seal">蟹</span></div>
          <div className="ink-scene-controls">{started&&!stats.done?<button onClick={()=>engine.current?.toggle()} disabled={!!error}><Icon name={stats.running?'pause':'play'}/>{stats.running?'Pausar':'Continuar'}</button>:null}</div>
        </div>

      </section>
    </div>
    <div id="ink-settings-panel" hidden={!settingsOpen}>
    <section className="ink-settings" aria-label="Ajustes del pincel">
      <label><span>Presión <output>{Math.round(settings.pressure*100)}%</output></span><input type="range" min=".15" max="1" step=".01" value={settings.pressure} disabled={stats.running} onChange={e=>change('pressure',+e.target.value)}/><small>Ligera<span>Profunda</span></small></label>
      <label><span>Cerdas <output>{settings.stiffness<.8?'Suave':settings.stiffness>1.3?'Firme':'Media'}</output></span><input aria-label="Rigidez de las cerdas" type="range" min=".4" max="2" step=".05" value={settings.stiffness} onChange={e=>change('stiffness',+e.target.value)}/><small>Suave<span>Firme</span></small></label>
      <label><span>Tinta <output>{Math.round(settings.ink*100)}%</output></span><input type="range" min=".12" max="1" step=".01" value={settings.ink} onChange={e=>change('ink',+e.target.value)}/><small>Pincel seco<span>Saturado</span></small></label>
      <label><span>Ritmo <output>{settings.speed.toFixed(1)}×</output></span><input type="range" min=".4" max="1.8" step=".1" value={settings.speed} disabled={stats.running} onChange={e=>change('speed',+e.target.value)}/><small>Contemplativo<span>Decidido</span></small></label>
      <button className="ink-refill" onClick={()=>engine.current?.refill()} disabled={!stats.ready}><Icon name="drop"/><span>Recargar</span></button>
    </section>
    <footer className="ink-footer"><details><summary>Física <span>+</span></summary>
        <div className="ink-telemetry" aria-label="Mediciones de la simulación"><div><span>CONTACTO</span><strong>{stats.force.toFixed(2)}<small> N</small></strong></div><div><span>CERDAS ACTIVAS</span><strong>{stats.contacts}<small> / 61</small></strong></div><div><span>VELOCIDAD</span><strong>{stats.speed.toFixed(1)}<small> mm/s</small></strong></div><div><span>ERROR DEL BRAZO</span><strong>{stats.error.toFixed(1)}<small> mm</small></strong></div></div><p>MuJoCo · gravedad, contactos y límites de par. Pincel de 8 g con 61 cerdas elásticas: presión, fricción y arrastre. Tinta y absorción aproximadas. Sin validación en hardware.</p></details></footer>
    </div>
  </main>;
}
