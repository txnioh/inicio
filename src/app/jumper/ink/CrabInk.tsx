import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { InkStudio, initialStats } from './studio';
import { defaults, clamp, example, type Example, type Stroke, type BrushSettings } from './brush';
import './ink.css';

type IconName = 'play' | 'pause' | 'undo' | 'clear' | 'download' | 'drop' | 'arrow' | 'sliders' | 'close';
function Icon({ name }: { name: IconName }) {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === 'play' ? <path d="m8 5 11 7-11 7Z"/> : name === 'pause' ? <path d="M8 5v14M16 5v14"/> : name === 'undo' ? <path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/> : name === 'clear' ? <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/> : name === 'download' ? <path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/> : name === 'drop' ? <path d="M12 3C10 7 5 11 5 15a7 7 0 0 0 14 0c0-4-5-8-7-12Z"/> : name === 'sliders' ? <path d="M4 7h10m4 0h2M4 17h2m4 0h10M14 4v6M6 14v6"/> : name === 'close' ? <path d="m6 6 12 12M18 6 6 18"/> : <path d="M5 12h14m-6-6 6 6-6 6"/>}
  </svg>;
}

const examples = [['yong', 'Yǒng · eternidad, los ocho trazos', '永'], ['shan', 'Shān · montaña', '山'], ['bamboo', 'Mòzhú · bambú en tinta', '竹']] as const;
const views = [['studio', 'Taller'], ['paper', 'Papel'], ['brush', 'Pincel']] as const;

export default function CrabInk() {
  const host = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLCanvasElement>(null);
  const output = useRef<HTMLCanvasElement>(null);
  const engine = useRef<InkStudio | null>(null);
  const strokes = useRef<Stroke[]>(example('yong'));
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
    ctx.clearRect(0,0,size,size);
    // 米字格: the red practice grid of a single-character cell, a guide only — never copied.
    ctx.strokeStyle='rgba(190,72,52,.32)';ctx.lineWidth=size/400;ctx.strokeRect(size*.012,size*.012,size*.976,size*.976);
    ctx.setLineDash([size/90,size/110]);ctx.lineWidth=size/650;ctx.beginPath();
    for(const [a,b,c,d] of [[.5,0,.5,1],[0,.5,1,.5],[0,0,1,1],[1,0,0,1]]){ctx.moveTo(a*size,b*size);ctx.lineTo(c*size,d*size);}
    ctx.stroke();ctx.setLineDash([]);
    ctx.lineCap=ctx.lineJoin='round';ctx.strokeStyle='#22241f';ctx.fillStyle='#22241f';
    for(const stroke of strokes.current){
      if(stroke.length===1){const p=stroke[0];ctx.beginPath();ctx.arc(p.x*size,p.y*size,(1.5+p.p*3)*size/450,0,Math.PI*2);ctx.fill();}
      for(let i=1;i<stroke.length;i++){const a=stroke[i-1],b=stroke[i];ctx.lineWidth=(1.3+(a.p+b.p)*2.7)*size/450;ctx.beginPath();ctx.moveTo(a.x*size,a.y*size);ctx.lineTo(b.x*size,b.y*size);ctx.stroke();}
    }
  }
  useEffect(()=>{renderDrawing();},[]);
  useEffect(()=>{
    const oldTitle=document.title,oldLang=document.documentElement.lang;
    document.title='Jumper · Caligrafía china';document.documentElement.lang='es';
    let active=true;setStats(initialStats);setError('');setStarted(false);setHasMarks(false);
    let studio:InkStudio|undefined;
    try{
      studio=new InkStudio(host.current!,output.current!,{...settings},value=>{if(active){setStats(value);if(value.progress>0)setHasMarks(true);}},message=>{if(active)setError(message);});
      engine.current=studio;
      if(new URLSearchParams(location.search).has('retrato'))studio.view('portrait');
      void studio.load().catch(reason=>{if(active){setError(reason instanceof Error?reason.message:'No se pudo iniciar el taller.');studio?.dispose();engine.current=null;}});
    }catch(reason){setError(reason instanceof Error?reason.message:'No se pudo crear la vista 3D.');}
    return()=>{active=false;studio?.dispose();engine.current=null;document.title=oldTitle;document.documentElement.lang=oldLang;};
  },[retry]);
  useEffect(()=>{if(engine.current)engine.current.settings={...settings};},[settings]);
  useEffect(()=>{
    if(!settingsOpen)return;
    const close=(event:KeyboardEvent)=>{if(event.key==='Escape')setSettingsOpen(false);};
    addEventListener('keydown',close);return()=>removeEventListener('keydown',close);
  },[settingsOpen]);

  function change(key:keyof BrushSettings,value:number){setSettings(current=>({...current,[key]:value}));}
  function cancelCopy(){engine.current?.stop();setStarted(false);}
  function selectExample(kind:Example){cancelCopy();strokes.current=example(kind);setCount(strokes.current.length);renderDrawing();}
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
  function copy(){if(!count||!stats.ready||activePointer.current!==null)return;engine.current?.copy(strokes.current);setStarted(true);setHasMarks(false);setSettingsOpen(false);}
  const status=stats.warning||(error?'Simulación detenida':!stats.ready?'Preparando el taller':stats.done?'Copia terminada':stats.running?(stats.contacts?'Trazando':'Levantando el pincel'):started?'En pausa':'Esperando tu dibujo');
  const progress=Math.round(stats.progress*100);

  return <main className={`ink-studio${settingsOpen?' ink-settings-open':''}`} tabIndex={-1}>
    <div className="ink-stage">
      <div ref={host} className="ink-scene"/>
      {!stats.ready||error?<div className="ink-loading" role={error?'alert':'status'}><span className="ink-loading-glyph">墨</span><p>{error||'Moliendo la tinta y extendiendo el papel xuan…'}</p>{error?<button onClick={()=>setRetry(n=>n+1)}>Reiniciar</button>:null}</div>:null}
    </div>

    <header className="ink-bar">
      <a href="/jumper" className="ink-wordmark"><span className="ink-mark" aria-hidden="true">墨</span>Jumper<span lang="zh-Hans">书法</span></a>
      <nav className="ink-views" aria-label="Vista de la cámara">{views.map(([id,label])=><button key={id} aria-pressed={view===id} onClick={()=>{setView(id);engine.current?.view(id);}} disabled={!stats.ready}>{label}</button>)}</nav>
      <div className="ink-bar-end">
        <button className="ink-icon-button" aria-expanded={settingsOpen} aria-controls="ink-settings-panel" onClick={()=>setSettingsOpen(open=>!open)} aria-label="Ajustes del pincel" title="Ajustes"><Icon name={settingsOpen?'close':'sliders'}/></button>
        <a href="/" className="ink-index">Índice</a>
      </div>
    </header>

    <section className="ink-card" aria-label="Tu dibujo">
      <div className={`ink-paper${stats.running?' ink-locked':''}`}>
        <canvas ref={input} width="1000" height="1000" onPointerDown={pointer} onPointerMove={pointer} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} aria-label="Lienzo de dibujo. Dibuja con el ratón, el dedo o un lápiz; también puedes elegir uno de los ejemplos."/>
        {!count?<div className="ink-empty">Escribe un carácter</div>:null}
      </div>
      <div className="ink-card-row">
        <div className="ink-examples" aria-label="Ejemplos">{examples.map(([id,label,glyph])=><button key={id} onClick={()=>selectExample(id)} disabled={stats.running} aria-label={label} title={label} lang="zh-Hans">{glyph}</button>)}</div>
        <div className="ink-tools">
          <button className="ink-icon-button" onClick={undo} disabled={!count||stats.running} aria-label="Deshacer último trazo" title="Deshacer"><Icon name="undo"/></button>
          <button className="ink-icon-button" onClick={clear} disabled={stats.running} aria-label="Limpiar dibujo y copia" title="Limpiar"><Icon name="clear"/></button>
        </div>
      </div>
      <button className="ink-copy" onClick={copy} disabled={!stats.ready||!count||stats.running||!!error}>{stats.done?'Repetir':'Copiar'}<Icon name="arrow"/></button>
    </section>

    <div className="ink-status" role="status">
      <span className={`ink-dot${stats.running?' is-active':''}${error||stats.warning?' is-error':''}`}/>
      <span className="ink-status-text" key={status}>{status}</span>
      {started?<>
        <span className="ink-meter" aria-hidden="true"><span style={{transform:`scaleX(${stats.progress})`}}/></span>
        <span className="ink-percent">{progress}%</span>
        {!stats.done?<button className="ink-icon-button" onClick={()=>engine.current?.toggle()} disabled={!!error} aria-label={stats.running?'Pausar':'Continuar'} title={stats.running?'Pausar':'Continuar'}><Icon name={stats.running?'pause':'play'}/></button>:null}
      </>:null}
    </div>

    <figure className={`ink-result${stats.done?' is-sealed':''}`}>
      <canvas ref={output} width="600" height="600" aria-label="Copia producida por el contacto de las cerdas"/>
      <figcaption><span>Copia</span><button className="ink-icon-button" onClick={()=>engine.current?.export()} disabled={!hasMarks} aria-label="Descargar copia en PNG" title="Descargar PNG"><Icon name="download"/></button></figcaption>
    </figure>

    {settingsOpen?<div className="ink-scrim" onClick={()=>setSettingsOpen(false)} aria-hidden="true"/>:null}
    <aside id="ink-settings-panel" className="ink-settings" hidden={!settingsOpen} aria-label="Ajustes del pincel">
      <label><span>Presión<output>{Math.round(settings.pressure*100)}%</output></span><input type="range" min=".15" max="1" step=".01" value={settings.pressure} disabled={stats.running} onChange={e=>change('pressure',+e.target.value)}/></label>
      <label><span>Cerdas<output>{settings.stiffness<.8?'Suaves':settings.stiffness>1.3?'Firmes':'Medias'}</output></span><input aria-label="Rigidez de las cerdas" type="range" min=".4" max="2" step=".05" value={settings.stiffness} onChange={e=>change('stiffness',+e.target.value)}/></label>
      <label><span>Tinta<output>{Math.round(settings.ink*100)}%</output></span><input type="range" min=".12" max="1" step=".01" value={settings.ink} onChange={e=>change('ink',+e.target.value)}/></label>
      <label><span>Ritmo<output>{settings.speed.toFixed(1)}×</output></span><input type="range" min=".4" max="1.8" step=".1" value={settings.speed} disabled={stats.running} onChange={e=>change('speed',+e.target.value)}/></label>
      <button className="ink-refill" onClick={()=>engine.current?.refill()} disabled={!stats.ready}><Icon name="drop"/>Recargar tinta<output>{Math.round(stats.ink*100)}%</output></button>
      <dl className="ink-telemetry" aria-label="Mediciones de la simulación">
        <div><dt>Contacto</dt><dd>{stats.force.toFixed(2)}<small> N</small></dd></div>
        <div><dt>Cerdas</dt><dd>{stats.contacts}<small> / 61</small></dd></div>
        <div><dt>Velocidad</dt><dd>{stats.speed.toFixed(1)}<small> mm/s</small></dd></div>
        <div><dt>Error</dt><dd>{stats.error.toFixed(1)}<small> mm</small></dd></div>
      </dl>
      <p>MuJoCo: gravedad, contactos y par limitado. Pincel de pelo de cabra sujeto en la pinza cerrada y a plomo, de punta centrada (中锋); 61 cerdas elásticas con fricción sobre papel xuan. Tinta y absorción aproximadas.</p>
    </aside>
  </main>;
}
