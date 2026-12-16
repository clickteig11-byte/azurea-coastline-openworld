import { lazy, Suspense, useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { ArrowRight, Check, Expand, Gamepad2, LoaderCircle, Shrink, Volume2, VolumeX, Building2 } from 'lucide-react';
import { TitleScene, leads } from './components/TitleScene';
import { COASTAL_CHARACTERS, saveControlSettings, simState } from './game/store';
import { soundEngine } from './game/soundEngine';
import { arriveDowntown } from './game/arrival';
import '@fontsource/anton/latin.css';
import '@fontsource/yellowtail/latin.css';
import '@fontsource-variable/dm-sans';
import './index.css';
import './title.css';

const World = lazy(() => import('./App'));
const names=['Chloe Reed','Lola Quinn'];
const presets=['Performance','Balanced','High'] as const;
const query = new URLSearchParams(location.search);
const bypass=query.has('nomenu') || query.has('menu');
type Destination = 'downtown' | 'lobby';

function Launch() {
  const [lead, setLead] = useState(()=>{
    try { return localStorage.getItem('azurea-lead')==='1'?1:0 } catch {return 0}
  });
  const [muted,setMuted]=useState(simState.controlSettings.audioMuted);
  const [graphics,setGraphics]=useState(simState.controlSettings.graphics);
  const [fullscreen,setFullscreen]=useState(false);
  const [target,setTarget]=useState<Destination>();
  const [stage,setStage]=useState(0);
  const [failed,setFailed]=useState(false);
  const [done,setDone]=useState(bypass);
  const [mount,setMount]=useState(bypass);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const enter=(destination:Destination)=>{
    const archetype=leads[lead];
    Object.assign(simState.customization,{ archetype, presetName:COASTAL_CHARACTERS[archetype].label });
    simState.customizationVersion++;
    simState.startMenuOpen=destination==='lobby';
    if(destination==='downtown') arriveDowntown();
    soundEngine.setMuted(muted);
    soundEngine.playActivity('relic');
    setTarget(destination);
  };
  useEffect(()=>{
    if(done || target) return;
    const key=(e:KeyboardEvent)=>{
      if(e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if(e.key==='ArrowRight'||e.key==='ArrowLeft') choose(1-lead);
      if(e.key==='Enter' && !(document.activeElement instanceof HTMLButtonElement)) enter('downtown');
    };
    const onFull=()=>setFullscreen(!!document.fullscreenElement);
    window.addEventListener('keydown',key);
    document.addEventListener('fullscreenchange',onFull);
    return ()=>{
      window.removeEventListener('keydown',key);
      document.removeEventListener('fullscreenchange',onFull);
    };
  });
  useEffect(()=>{
    if(!target || done) return;
    const ready=()=>setStage(3);
    const fail=()=>setFailed(true);
    window.addEventListener('azurea:hero-ready',ready);
    window.addEventListener('azurea:hero-error',fail);
    import('./App').then(()=>{setMount(true); setStage(1)},fail);
    return ()=>{
      window.removeEventListener('azurea:hero-ready',ready);
      window.removeEventListener('azurea:hero-error',fail);
    };
  },[target,done]);
  useEffect(()=>{
    if(stage!==3) return;
    // Let the first frame with the selected skinned mesh reach the compositor.
    let frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>setDone(true))});
    return ()=>cancelAnimationFrame(frame);
  },[stage]);
  function choose(i:number){
    setLead(i);
    try {localStorage.setItem('azurea-lead',String(i))}catch{}
    soundEngine.setMuted(muted);
    soundEngine.playChipPickup();
  }
  return <>
    {mount && <Suspense fallback={null}><World loading={!done && stage < 3} onSceneCreated={()=>setStage(n=>Math.max(n,2))} /></Suspense>}
    {!done && <main className="ac-entry" data-loading={!!target}>
      <div className="ac-scene" aria-hidden><TitleScene lead={lead} freeze={reduced||!!target}/></div>
      <header>
        <div className="ac-brand"><svg viewBox="0 0 60 46" width="48" fill="currentColor" aria-hidden>
          <path d="M6 24a24 24 0 0 1 48 0zm-5 4h58l-4 4H5zm7 8h44l-6 4H14zm12 7h20l-10 3z"/>
        </svg>World Horizon</div>
        {!target && <nav>
          <label className="ac-quality"><span>Graphics</span><select aria-label="Graphics preset" value={graphics}
            onChange={e=>{const graphics=e.target.value as typeof presets[number];saveControlSettings({graphics});setGraphics(graphics)}}>
            {presets.map(p=><option key={p}>{p}</option>)}
          </select></label>
          <button title={muted?'Enable sound':'Mute sound'} onClick={()=>{
            saveControlSettings({audioMuted:!muted}); soundEngine.setMuted(!muted); setMuted(!muted);
            if(muted) soundEngine.playChipPickup();
          }}>{muted?<VolumeX/>:<Volume2/>}</button>
          {document.fullscreenEnabled && <button title={fullscreen?'Exit fullscreen':'Fullscreen'} onClick={()=>{
            void (fullscreen?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>{});
          }}>{fullscreen?<Shrink/>:<Expand/>}</button>}
        </nav>}
      </header>
      <section className="ac-shell">
        <h1><b>AZUREA</b><i>Coastline</i></h1>
        {!target?<div className="ac-actions">
          <div className="ac-label">Play as</div>
          <div className="ac-lead" role="group" aria-label="Choose character">
            {names.map((name,i)=><button key={name} onClick={()=>choose(i)} aria-pressed={lead===i}>
              <span>{lead===i && <Check size={12} strokeWidth={4}/>}</span>{name}
            </button>)}
          </div>
          <button className="ac-go" onClick={()=>enter('downtown')}><Building2/>Enter Downtown<ArrowRight/></button>
          <button className="ac-modes" onClick={()=>enter('lobby')}><Gamepad2/>Game modes &amp; garage</button>
        </div>:<div className="ac-actions ac-load" role="status">
          {failed?<><p>Couldn’t load the scene.</p><button className="ac-go" onClick={()=>location.reload()}>Try again<ArrowRight/></button></>:<>
            <div className="ac-label">{names[lead]} &nbsp; / &nbsp; {target==='lobby'?'Harbor Pavilion':'Downtown'}</div>
            <p><LoaderCircle/>{['Opening the coast','Building the city','Preparing your character','Arriving'][stage]}</p>
            <progress value={stage+1} max={4}/>
          </>}
        </div>}
      </section>
    </main>}
  </>;
}

ReactDOM.createRoot(document.getElementById('root')!).render(<Launch/>);
