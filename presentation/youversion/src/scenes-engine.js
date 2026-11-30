/* ══════════ NB scene engine · animated SVG diagrams and charts ══════════
   The motion-graphics standard from references/motion-graphics.md, first built for
   "Helping Parents Help Their Kids" (Gateway, Oct 2026).

   Each scene is ONE inline <svg> on a slide, and ONE pure function render(ctx, t) of time
   in seconds. Nothing uses CSS keyframes or setTimeout chains, so a scene can play, replay,
   scrub to any moment and freeze for export.

   - Plays when its slide gets the class "active" (ignores "exiting" / "leaving").
   - Click the scene, or press R (call replayScenes()), to play it again.
   - Export or prefers-reduced-motion shows the `still` frame, which must read on its own.
   - Preview any moment: ?export&scene=<id>:<seconds>   e.g. deck.html?export&scene=scHook:4.2

   Usage:
     SCN.register('scName',{
       dur:7,            // seconds the build takes (ignored when loop:true)
       loop:false,       // true = keep animating after the build (gentle resting motion)
       still:7,          // the frame shown in export / reduced motion
       init(root,$){ ...create particles/trails once with mk()...; return {$, ...}; },
       render(c,t){ ...set every attribute from t... }
     });
   Helpers on SCN.h: clamp, ss (smoothstep a→b), inQ, outC (ease-out cubic), inOut, outBack
   (pop with overshoot), spring(from,to,dt,k,w) (damped spring), rnd(i) (deterministic
   0..1), set(el,{attr:val}), mk(tag,attrs,parent), f(n,d) (toFixed). */
const SCN=(()=>{
  const NS='http://www.w3.org/2000/svg';
  const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
  const ss=(a,b,t)=>{const x=clamp((t-a)/(b-a));return x*x*(3-2*x);};
  const inQ=x=>x*x, outC=x=>1-Math.pow(1-x,3), inOut=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
  const outBack=x=>{const c=1.7;return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2);};
  const spring=(from,to,dt,k=5,w=11)=>to+(from-to)*Math.exp(-k*dt)*Math.cos(w*dt);
  const rnd=i=>{const s=Math.sin(i*127.1+311.7)*43758.5453;return s-Math.floor(s);};
  const set=(el,o)=>{for(const k in o) el.setAttribute(k,o[k]);};
  const mk=(tag,attrs,parent)=>{const e=document.createElementNS(NS,tag);set(e,attrs||{});if(parent)parent.appendChild(e);return e;};
  const f=(n,d=2)=>(+n).toFixed(d);
  const QS=new URLSearchParams(location.search);
  const EXPORT=document.documentElement.classList.contains('export')||QS.has('export');
  const REDUCE=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const Q=QS.get('scene');
  window.__sceneReplays=window.__sceneReplays||[];
  function register(id,{dur,loop,still,init,render}){
    const root=document.getElementById(id); if(!root) return;
    const slide=root.closest('.slide');
    const $=s=>root.querySelector('#'+s);
    const ctx=init(root,$)||{}; const R=t=>render(ctx,t);
    if(Q&&Q.split(':')[0]===id){R(parseFloat(Q.split(':')[1])||0);return;}
    if(EXPORT||REDUCE){R(still);return;}
    R(0);
    let raf=0,t0=0,was=false;
    const frame=now=>{const t=(now-t0)/1000; if(!loop&&t>=dur){R(dur);raf=0;return;} R(t); raf=requestAnimationFrame(frame);};
    const play=()=>{cancelAnimationFrame(raf);t0=performance.now();raf=requestAnimationFrame(frame);};
    const stop=()=>{cancelAnimationFrame(raf);raf=0;};
    const isOn=()=>!slide||(slide.classList.contains('active')&&!/exiting|leaving/.test(slide.className));
    if(slide) new MutationObserver(()=>{const on=isOn();if(on&&!was)play();if(!on&&was)stop();was=on;})
      .observe(slide,{attributes:true,attributeFilter:['class']});
    if(isOn()){was=true;play();}
    root.addEventListener('click',play);
    window.__sceneReplays.push(()=>{if(isOn())play();});
  }
  return {register,h:{clamp,ss,inQ,outC,inOut,outBack,spring,rnd,set,mk,f,NS}};
})();
/* Bind to the R key in the deck: (window.__sceneReplays||[]).forEach(fn=>fn()) */
function replayScenes(){(window.__sceneReplays||[]).forEach(fn=>fn());}
