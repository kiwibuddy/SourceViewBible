/* SourceView Relationships · Stand among the voices (explorer)
   A Street View–style first-person view: you stand inside the constellation with the voices all around you.
   Drag (or tilt the phone) to look around, tap a voice to walk over and stand beside it, scroll or pinch to step
   forward and back. The camera lives in scene.js (R.pov); this file is the way in, the guide on screen and the
   phone's motion sensors. */
(function(){
'use strict';
const R=window.REL_SCENE,D=window.REL_DATA,V=D.voices,UI=window.REL_UI,$=s=>document.querySelector(s),body=document.body;
const hud=$('#pov-hud'),gyroBtn=$('#pov-gyro');let near=-1,nearT=0,hintT=0;
const isTouch=matchMedia('(pointer:coarse)').matches;
if(isTouch&&'DeviceOrientationEvent' in window)gyroBtn.hidden=false;

/* where to stand when you come in from the header: at the middle of the map, facing God (the busiest voice) */
function centre(){const c=[0,0,0];V.forEach(v=>{for(let a=0;a<3;a++)c[a]+=v.p[a]/V.length;});return c;}
const godI=V.reduce((b,v,i)=>v.r==='god'&&v.w>(b<0?-1:V[b].w)?i:b,-1);

function enter(at){if(R.pov.active())return;
  if(window.REL_PLAY&&REL_PLAY.active&&REL_PLAY.active())return;
  if(UI.closePanel)UI.closePanel();
  body.classList.add('pov');hud.setAttribute('aria-hidden','false');
  if(at>=0){const v=V[at].p,c=centre(),d=[0,1,2].map(a=>v[a]-c[a]),len=Math.hypot(...d)||1;
    /* stand just outside the voice, on the side facing the middle of the map, looking at them */
    R.pov.enter(v.map((x,a)=>x-d[a]/len*.07),v);}
  else{const c=centre();R.pov.enter(c,godI>=0?V[godI].p:null);}
  hint('Drag to look around · tap a voice to walk to it · scroll or pinch to step');
  if(R.labelsFor)R.labelsFor(null);}
function leave(){if(!R.pov.active())return;gyroStop();R.pov.leave();body.classList.remove('pov');hud.setAttribute('aria-hidden','true');}
function hint(t){const h=$('#pov-hint');h.textContent=t;h.classList.add('on');clearTimeout(hintT);hintT=setTimeout(()=>h.classList.remove('on'),6000);}

/* tapping a voice walks you to it; tapping a thread opens it as usual */
const click=UI.onClick;
R.onClick(h=>{if(!R.pov.active()){if(click)click(h);return;}if(!h)return;if(h.t==='v'){R.pov.goTo(h.i);near=h.i;show();}else if(click)click(h);});

function show(){$('#pov-near').textContent=near>=0?V[near].n:'…';}
setInterval(()=>{if(!R.pov.active())return;const n=R.pov.nearest();if(n!==near){near=n;show();}},400);

$('#btn-pov').onclick=()=>R.pov.active()?leave():enter(-1);
$('#pov-leave').onclick=leave;
$('#pov-info').onclick=()=>{if(near<0)return;const i=near;leave();setTimeout(()=>UI.openVoice(i),50);};
document.addEventListener('click',e=>{const b=e.target.closest('[data-stand]');if(b)enter(+b.dataset.stand);});
document.addEventListener('keydown',e=>{
  if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)||e.metaKey||e.ctrlKey)return;
  if(!R.pov.active()){if((e.key==='v'||e.key==='V')&&!(window.REL_PLAY&&REL_PLAY.active&&REL_PLAY.active())){e.preventDefault();enter(-1);}return;}
  const k=e.key;
  if(k==='Escape'||k==='v'||k==='V'){e.preventDefault();e.stopImmediatePropagation();leave();}
  else if(k==='ArrowLeft'){e.preventDefault();R.pov.nudge(.18,0);}
  else if(k==='ArrowRight'){e.preventDefault();R.pov.nudge(-.18,0);}
  else if(k==='ArrowUp'||k==='w'||k==='W'){e.preventDefault();R.pov.step(.06);}
  else if(k==='ArrowDown'||k==='s'||k==='S'){e.preventDefault();R.pov.step(-.06);}},true);
(window.PLAY_HOOKS=window.PLAY_HOOKS||[]).push({start:()=>leave()});

/* ── the phone's motion sensors: look around by turning the phone. iPhones ask permission once, on a tap. ── */
const THREE=window.THREE;let gyroOn=false,yaw0=null;
const q=new THREE.Quaternion(),e3=new THREE.Euler(),q1=new THREE.Quaternion(-Math.sqrt(.5),0,0,Math.sqrt(.5)),z=new THREE.Vector3(0,0,1),q0=new THREE.Quaternion(),f=new THREE.Vector3();
function orient(ev){if(!gyroOn||ev.alpha==null||!R.pov.active())return;const D2R=Math.PI/180,so=((screen.orientation&&screen.orientation.angle)||window.orientation||0)*D2R;
  e3.set(ev.beta*D2R,ev.alpha*D2R,-ev.gamma*D2R,'YXZ');q.setFromEuler(e3);q.multiply(q1);q.multiply(q0.setFromAxisAngle(z,-so));
  f.set(0,0,-1).applyQuaternion(q);const y=Math.atan2(f.x,f.z),p=Math.asin(Math.max(-1,Math.min(1,f.y)));
  /* the compass heading is arbitrary here: keep the view you had when you switched it on */
  if(yaw0===null){const s=R.pov.state();yaw0=(s?s.yaw:0)-y;}
  R.pov.look(y+yaw0,p);}
async function gyroStart(){try{if(typeof DeviceOrientationEvent!=='undefined'&&typeof DeviceOrientationEvent.requestPermission==='function'){const r=await DeviceOrientationEvent.requestPermission();if(r!=='granted'){hint('Motion access was declined. Drag to look around instead.');return;}}
  gyroOn=true;yaw0=null;addEventListener('deviceorientation',orient);gyroBtn.textContent='Stop looking with phone';gyroBtn.classList.add('on');hint('Turn your phone to look around · drag to adjust');}catch(e){hint('Motion sensors aren’t available here. Drag to look around.');}}
function gyroStop(){if(!gyroOn)return;gyroOn=false;removeEventListener('deviceorientation',orient);R.pov.gyroOff();gyroBtn.textContent='Look with phone';gyroBtn.classList.remove('on');}
gyroBtn.onclick=()=>gyroOn?gyroStop():gyroStart();
window.REL_POV={enter,leave,active:()=>R.pov.active()};
})();
