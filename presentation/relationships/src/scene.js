/* SourceView Relationships · 3D constellation engine (three.js r149, classic build)
   Exposes window.REL_SCENE. The UI sets target visibility per voice and per thread; the scene eases toward it.
   API: setNodeTargets(Float32Array N), setEdgeTargets(Float32Array E), setFocus(i|-1), setEdgeColorMode('role'|'sphere'),
        setPulseEdges(int[]), flyTo(i), home(), onHover(fn), onClick(fn), labelsFor(fn)
   Play mode hooks: three, pos, setPositions(arr|null), setHeat(node|null, edge|null), setColourMode('voices'|'spheres'|'heat'),
        setCamTarget([x,y,z], r), setDrift(bool), onManualCamera(fn), onFrame(fn(dt,t)), setRenderHook(fn|null), getLabelsFn(), HOME_R() */
(function(){
'use strict';
const THREE=window.THREE, D=window.REL_DATA, R=window.REL_SCENE={};
const V=D.voices, P=D.pairs, N=V.length, E=P.length;
const ROLE_COL={god:'#FF5A45',lead:'#46D9A0',support:'#6BA9FF',narrator:'#AEBACB',listener:'#7E8C98'};
const SPH_COL=['#FF3A2E','#FF9700','#FECB01','#88C807','#25B8D7','#5A5AD3','#C44DF8'];
const canvas=document.getElementById('gl');
let renderer;
try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});}
catch(e){R.failed=true;console.warn('WebGL unavailable',e);return;}
const DPR=Math.min(2,window.devicePixelRatio||1);renderer.setPixelRatio(DPR);
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(42,1,.01,100);
const rnd=i=>{const s=Math.sin(i*127.1+311.7)*43758.5453;return s-Math.floor(s);};
const maxW=Math.max(...V.map(v=>v.w));
const byWords=[...Array(N).keys()].sort((a,b)=>V[b].w-V[a].w||V[b].heard-V[a].heard);
const rank=new Float32Array(N);byWords.forEach((i,r)=>rank[i]=r/N);
/* level of detail: a star's on-screen size grows more slowly than the zoom (exponent .45, not 1), so
   zooming in opens space between stars instead of magnifying them; quieter voices and weaker threads sit
   back at a distance and come forward as you approach. The same laws drive picking and labels. */
const REF=2.75,GROW=.45,szAt=d=>(3.2/REF)*Math.pow(REF/Math.max(.05,d),GROW);
const needAt=r=>.55+r*2.4,revealAt=(r,d)=>{const nr=REF/Math.max(.05,d),n=needAt(r),t=Math.min(1,Math.max(0,(nr-n*.55)/(n*.45)));return .34+.66*t*t*(3-2*t);};

/* ── voices: one Points draw, soft glowing sprites; listeners draw as rings ── */
const pos=new Float32Array(N*3),col=new Float32Array(N*3),size=new Float32Array(N),kind=new Float32Array(N),
  alpha=new Float32Array(N).fill(1),hi=new Float32Array(N),delay=new Float32Array(N);
const nodeTarget=new Float32Array(N).fill(1),hiTarget=new Float32Array(N);
V.forEach((v,i)=>{pos.set(v.p,i*3);const c=new THREE.Color(ROLE_COL[v.r]||ROLE_COL.support);col.set([c.r,c.g,c.b],i*3);
  size[i]=v.w?7+52*Math.sqrt(v.w/maxW):5+Math.min(7,Math.sqrt(v.heard||1)*1.4);kind[i]=v.w?0:1;delay[i]=rank[i]*1.5+rnd(i)*.25;});
const size0=size.slice(),sizeT=size.slice(),pos0=pos.slice(),colRole=col.slice(),colSph=new Float32Array(N*3),heatN=new Float32Array(N);
const sphArg=a=>window.SPHERES_LOGIC.main(D,a);   /* most-tagged sphere; ties settled fairly (spheres.js) */
V.forEach((v,i)=>{const j=sphArg(v.sph),c=new THREE.Color(j<0?'#7E8C98':SPH_COL[j]);colSph.set([c.r,c.g,c.b],i*3);});
const ng=new THREE.BufferGeometry();
ng.setAttribute('position',new THREE.BufferAttribute(pos,3));ng.setAttribute('aColor',new THREE.BufferAttribute(col,3));
ng.setAttribute('aSize',new THREE.BufferAttribute(size,1));ng.setAttribute('aKind',new THREE.BufferAttribute(kind,1));
const aAlpha=new THREE.BufferAttribute(alpha,1),aHi=new THREE.BufferAttribute(hi,1);
const aHeatN=new THREE.BufferAttribute(heatN,1);ng.setAttribute('aHeat',aHeatN);
ng.setAttribute('aRank',new THREE.BufferAttribute(rank,1));ng.setAttribute('aAlpha',aAlpha);ng.setAttribute('aHi',aHi);ng.setAttribute('aDelay',new THREE.BufferAttribute(delay,1));
const U={uT:{value:0},uPR:{value:DPR},uScale:{value:1},uE:{value:0},uO:{value:0},uLod:{value:1},uHeatOn:{value:0},uHeatMode:{value:0}};
/* heat ramp for the "Heat" colour setting: deep blue → cyan → white */
const RAMP=`vec3 ramp(float h){h=clamp(h,0.,1.);return h<.5?mix(vec3(.106,.165,.541),vec3(.184,.827,1.),h*2.):mix(vec3(.184,.827,1.),vec3(1.),(h-.5)*2.);}`;
const nodeMat=new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,
  vertexShader:`attribute vec3 aColor;attribute float aSize,aKind,aAlpha,aHi,aDelay,aRank,aHeat;uniform float uT,uPR,uScale,uLod,uHeatOn,uHeatMode;varying vec3 vC;varying float vA,vK,vH;
    ${RAMP}
    void main(){float ht=aHeat*uHeatOn;float k=clamp((uT-aDelay)/1.2,0.,1.);k=1.-pow(1.-k,3.);vec3 p=position*mix(.04,1.,k);vec4 mv=modelViewMatrix*vec4(p,1.);
      float d=max(.05,-mv.z),nr=${REF.toFixed(2)}/d,need=.55+aRank*2.4,rv=.34+.66*smoothstep(need*.55,need,nr);rv=mix(1.,max(rv,aHi),uLod);
      gl_Position=projectionMatrix*mv;gl_PointSize=min(150.*uPR,max(2.5,aSize*uPR*uScale*${(3.2/REF).toFixed(4)}*pow(nr,${GROW.toFixed(2)})*(1.+.7*aHi+.6*min(ht,1.))))*k;
      vC=uHeatMode>.5?ramp(ht):aColor;vA=max(aAlpha,min(ht,1.2))*k*mix(rv,1.,min(ht,1.));vK=aKind;vH=max(aHi,ht);}`,
  fragmentShader:`varying vec3 vC;varying float vA,vK,vH;
    void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;vec3 c;float a;
      if(vK>.5){float ring=smoothstep(.2,.0,abs(r-.6));float halo=smoothstep(1.,.2,r)*.12;c=vC*(ring+halo)+vec3(1.)*ring*.2*vH;a=(ring*.85+halo)*vA;}
      else{float core=smoothstep(.42,0.,r),halo=smoothstep(1.,0.,r);c=vC*(.55*halo+.9*core)+vec3(1.)*core*(.5+.45*vH);a=(halo*.55+core*.45)*vA;}
      gl_FragColor=vec4(c,a);}`});
scene.add(new THREE.Points(ng,nodeMat));

/* ── threads: line segments, coloured by the two voices (or by sphere), brighter for busier pairs ── */
const ep=new Float32Array(E*6),ecRole=new Float32Array(E*6),ecSph=new Float32Array(E*6),ec=new Float32Array(E*6),ea=new Float32Array(E*2);
const edgeTarget=new Float32Array(E),edgeCur=new Float32Array(E),edgeBase=new Float32Array(E);
const maxPW=Math.max(...P.map(p=>p.wab+p.wba));
P.forEach((p,e)=>{ep.set(V[p.a].p,e*6);ep.set(V[p.b].p,e*6+3);
  const ca=new THREE.Color(ROLE_COL[V[p.a].r]),cb=new THREE.Color(ROLE_COL[V[p.b].r]);ecRole.set([ca.r,ca.g,ca.b,cb.r,cb.g,cb.b],e*6);
  const j=sphArg(p.sph),cs=new THREE.Color(j<0?'#7E8C98':SPH_COL[j]);ecSph.set([cs.r,cs.g,cs.b,cs.r,cs.g,cs.b],e*6);
  edgeBase[e]=.16+.84*Math.log1p(p.wab+p.wba)/Math.log1p(maxPW);edgeTarget[e]=edgeBase[e];});
ec.set(ecRole);
const eg=new THREE.BufferGeometry();eg.setAttribute('position',new THREE.BufferAttribute(ep,3));
const aEC=new THREE.BufferAttribute(ec,3),aEA=new THREE.BufferAttribute(ea,1);eg.setAttribute('aColor',aEC);eg.setAttribute('aAlpha',aEA);
const heatE=new Float32Array(E*2),aHeatE=new THREE.BufferAttribute(heatE,1);eg.setAttribute('aHeat',aHeatE);const ep0=ep.slice();
const eWeak=new Float32Array(E*2);for(let e=0;e<E;e++)eWeak[e*2]=eWeak[e*2+1]=1-edgeBase[e];eg.setAttribute('aWeak',new THREE.BufferAttribute(eWeak,1));
const edgeMat=new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,
  vertexShader:`attribute vec3 aColor;attribute float aAlpha,aWeak,aHeat;uniform float uE,uLod,uHeatOn,uHeatMode;varying vec3 vC;varying float vA;
    ${RAMP}
    void main(){float ht=aHeat*uHeatOn;vec4 mv=modelViewMatrix*vec4(position,1.);float nr=${REF.toFixed(2)}/max(.05,-mv.z),need=.6+aWeak*2.2;
      float rv=mix(1.,.3+.7*smoothstep(need*.5,need,nr),uLod)*(1.+.35*clamp(nr-1.,0.,1.));
      vC=uHeatMode>.5?ramp(ht):aColor;vA=max(aAlpha,min(ht,1.2))*uE*mix(rv,1.,min(ht,1.));gl_Position=projectionMatrix*mv;}`,
  fragmentShader:`varying vec3 vC;varying float vA;void main(){gl_FragColor=vec4(vC,vA);}`});
const edgeMesh=new THREE.LineSegments(eg,edgeMat);scene.add(edgeMesh);

/* ── pulses travelling along the busiest visible threads ── */
const PN=90,pp=new Float32Array(PN*3),pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.BufferAttribute(pp,3));
const pulseMat=new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,
  vertexShader:`uniform float uPR,uScale;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=min(40.*uPR,11.*uPR*uScale*${(3.2/REF).toFixed(4)}*pow(${REF.toFixed(2)}/max(.05,-mv.z),${GROW.toFixed(2)}));}`,
  fragmentShader:`uniform float uO;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;float a=smoothstep(1.,0.,r);gl_FragColor=vec4(vec3(1.,.96,.88)*a,a*uO);}`});
scene.add(new THREE.Points(pg,pulseMat));
let pulseEdges=P.map((p,e)=>e).slice(0,140);

/* ── camera: a soft orbit around a target, with fly-to ── */
const C={th:-.6,ph:1.32,r:3.4,t:new THREE.Vector3()},T={th:-.6,ph:1.32,r:3.4,t:new THREE.Vector3()};
let lastInteract=0,camSoft=false,camFast=false,drift=0;R.focus=-1;
const manual=()=>{camSoft=false;if(R._manual)R._manual();};
const HOME_R=()=>innerWidth<900?3.6:2.75;
let insL=0,insR=0,insB=0,insT=0,offCur=0,offYCur=0;
R.setInsets=(l,r,b,t)=>{insL=l;insR=r;insB=b||0;insT=t||0;};
function place(){const s=Math.sin(C.ph);camera.position.set(C.t.x+C.r*s*Math.sin(C.th),C.t.y+C.r*Math.cos(C.ph),C.t.z+C.r*s*Math.cos(C.th));camera.lookAt(C.t);}
/* ── standing among the voices: a first-person camera at eye E, looking along (yaw, pitch), Street View style.
   Drag looks around (the sky moves with your finger), scroll or pinch steps forward and back, and goTo(i) glides you
   to stand just short of a voice, turning to face it. look(yaw, pitch) comes from the phone's motion sensors. ── */
let pov=null;
const povDir=(y,p)=>new THREE.Vector3(Math.cos(p)*Math.sin(y),Math.sin(p),Math.cos(p)*Math.cos(y));
const POV_STAND=.07;
/* ── the sky dome: every voice moves out onto one big sphere around you, and each conversation is drawn as an arc
   along that sphere (a great circle), so nothing cuts through the middle: you stand on the ground and the threads
   run overhead like sheet lightning. ── */
const SHELL_R=1.25,ARC_SEG=14;let shell=null;
/* God sits at the top of the dome, straight overhead: the whole sky is turned so God's direction points up */
const GOD_I=V.reduce((b,v,i)=>v.r==='god'&&v.w>(b<0?-1:V[b].w)?i:b,-1);
function shellPositions(c){const out=new Float32Array(N*3),q=new THREE.Quaternion(),v=new THREE.Vector3();
  if(GOD_I>=0){v.set(pos0[GOD_I*3]-c.x,pos0[GOD_I*3+1]-c.y,pos0[GOD_I*3+2]-c.z);if(v.lengthSq()>1e-12)q.setFromUnitVectors(v.normalize(),new THREE.Vector3(0,1,0));}
  for(let i=0;i<N;i++){v.set(pos0[i*3]-c.x,pos0[i*3+1]-c.y,pos0[i*3+2]-c.z);if(v.lengthSq()<1e-12)v.set(0,1,0);
    v.normalize().applyQuaternion(q).multiplyScalar(SHELL_R).add(c);out[i*3]=v.x;out[i*3+1]=v.y;out[i*3+2]=v.z;}return out;}
function buildArcs(c,sp){const n=E*ARC_SEG*2,ap=new Float32Array(n*3),ac=new Float32Array(n*3),a=new THREE.Vector3(),b=new THREE.Vector3(),u=new THREE.Vector3(),w=new THREE.Vector3();
  let k=0;P.forEach((p,e)=>{a.set(sp[p.a*3]-c.x,sp[p.a*3+1]-c.y,sp[p.a*3+2]-c.z).normalize();b.set(sp[p.b*3]-c.x,sp[p.b*3+1]-c.y,sp[p.b*3+2]-c.z).normalize();
    const om=Math.acos(Math.max(-1,Math.min(1,a.dot(b)))),so=Math.sin(om),al=Math.min(1,(ea[e*2]||edgeBase[e])*.9);
    const pt=(f,o)=>{if(so<1e-5)o.copy(a);else o.copy(a).multiplyScalar(Math.sin((1-f)*om)/so).addScaledVector(b,Math.sin(f*om)/so);return o.multiplyScalar(SHELL_R).add(c);};
    for(let s=0;s<ARC_SEG;s++){const f0=s/ARC_SEG,f1=(s+1)/ARC_SEG;pt(f0,u);pt(f1,w);
      ap.set([u.x,u.y,u.z,w.x,w.y,w.z],k*3);
      for(const [q,f] of [[0,f0],[1,f1]]){for(let ch=0;ch<3;ch++)ac[(k+q)*3+ch]=(ec[e*6+ch]*(1-f)+ec[e*6+3+ch]*f)*al;}
      k+=2;}});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(ap,3));g.setAttribute('color',new THREE.BufferAttribute(ac,3));
  return new THREE.LineSegments(g,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,opacity:0}));}   /* how far short of a voice you stop: close enough that their threads fill the view */
R.pov={
  active:()=>!!pov,
  /* enter at eye [x,y,z] facing the point `at` (both optional: from where the camera is, facing where it looks) */
  enter(eye,at,opt){const e=eye?new THREE.Vector3(...eye):camera.position.clone(),a=at?new THREE.Vector3(...at):C.t.clone(),d=a.clone().sub(e).normalize();
    const cd=C.t.clone().sub(camera.position).normalize();
    C.r=T.r=.4;   /* labels and detail behave as when zoomed right in */
    if(opt&&opt.shell){const c=e.clone(),sp=shellPositions(c),arcs=buildArcs(c,sp);scene.add(arcs);
      e.y-=SHELL_R*.55;   /* stand low in the dome, as if on the ground, so the arcs curve overhead */
      shell={c,from:pos.slice(),to:sp,t0:performance.now(),dur:1400,arcs,out:false};
      /* look toward where that voice will sit on the dome */
      /* start looking up toward the arcs, not straight up at God (the view tips back to God at most 50°) */
      if(at){const i=V.findIndex(v=>v.p[0]===at[0]&&v.p[1]===at[1]&&v.p[2]===at[2]),d0=i>=0?new THREE.Vector3(sp[i*3],sp[i*3+1],sp[i*3+2]).sub(e).normalize():new THREE.Vector3(0,1,0);
        const pt=Math.min(.87,Math.asin(Math.max(-1,Math.min(1,d0.y)))),yw=Math.abs(d0.x)+Math.abs(d0.z)>1e-6?Math.atan2(d0.x,d0.z):0;d.copy(povDir(yw,pt));}}
    pov={e:camera.position.clone(),E:e,y:Math.atan2(cd.x,cd.z),p:Math.asin(Math.max(-1,Math.min(1,cd.y))),Y:Math.atan2(d.x,d.z),P:Math.asin(Math.max(-1,Math.min(1,d.y))),dy:0,dp:0,gyro:null};
    camSoft=false;lastInteract=performance.now();},
  leave(){if(!pov)return;
    if(shell){shell.from=pos.slice();shell.to=pos0.slice();shell.t0=performance.now();shell.out=true;camera.fov=42;camera.updateProjectionMatrix();}/* hand the orbit camera the spot you were looking at, so leaving glides out instead of jumping */
    const d=povDir(pov.y,pov.p);C.t.copy(pov.e).addScaledVector(d,.3);T.t.set(0,0,0);C.r=.3;T.r=HOME_R();
    C.th=T.th=Math.atan2(-d.x,-d.z);C.ph=T.ph=Math.acos(Math.max(-1,Math.min(1,-d.y)));pov=null;lastInteract=performance.now();},
  goTo(i){if(!pov)return;
    if(shell){/* on the dome you stay put and turn to face them */const d=new THREE.Vector3(pos[i*3],pos[i*3+1],pos[i*3+2]).sub(pov.E).normalize();
      if(!pov.gyro){pov.Y=Math.atan2(d.x,d.z);pov.P=Math.asin(Math.max(-1,Math.min(1,d.y)));}lastInteract=performance.now();return;}
    const v=new THREE.Vector3(pos[i*3],pos[i*3+1],pos[i*3+2]),from=pov.E.clone(),d=v.clone().sub(from);const len=d.length();
    if(len<1e-6)return;d.normalize();pov.E=v.clone().addScaledVector(d,-Math.min(POV_STAND,len*.5));
    if(!pov.gyro){pov.Y=Math.atan2(d.x,d.z);pov.P=Math.asin(Math.max(-1,Math.min(1,d.y)));}lastInteract=performance.now();},
  step(f){if(!pov)return;if(shell){camera.fov=Math.max(24,Math.min(90,camera.fov-f*120));camera.updateProjectionMatrix();return;}pov.E.addScaledVector(povDir(pov.y,pov.p),f);},
  shell:()=>!!shell&&!shell.out,
  nudge(dy,dp){if(!pov)return;if(pov.gyro){pov.dy+=dy;pov.dp+=dp;}else{pov.Y+=dy;pov.P=Math.max(-1.45,Math.min(1.45,pov.P+dp));}},
  /* the voice nearest to where you stand */
  nearest(){if(!pov)return -1;
    if(shell){/* on the dome: the voice nearest the middle of your view */const d=povDir(pov.y,pov.p);let b=-1,bd=-2;
      for(let i=0;i<N;i++){if(alpha[i]<.3)continue;tmp.set(pos[i*3],pos[i*3+1],pos[i*3+2]).sub(pov.e).normalize();const x=tmp.dot(d);if(x>bd){bd=x;b=i;}}return b;}
    let b=-1,bd=1e9;for(let i=0;i<N;i++){if(alpha[i]<.3)continue;const d=pov.e.distanceTo(tmp.set(pos[i*3],pos[i*3+1],pos[i*3+2]));if(d<bd){bd=d;b=i;}}return b;},
  /* absolute heading from the motion sensors; dragging still adds on top */
  look(yaw,pitch){if(!pov)return;pov.gyro={y:yaw,p:pitch};},
  gyroOff(){if(pov){pov.Y=pov.y;pov.P=pov.p;pov.dy=pov.dp=0;pov.gyro=null;}},
  state:()=>pov&&{eye:[pov.e.x,pov.e.y,pov.e.z],to:[pov.E.x,pov.E.y,pov.E.z],yaw:pov.y,pitch:pov.p}};
R.flyTo=(i,r)=>{camSoft=false;T.t.set(pos[i*3],pos[i*3+1],pos[i*3+2]);T.r=r||1.2;lastInteract=performance.now();};
R.home=()=>{camSoft=false;T.t.set(0,0,0);T.r=HOME_R();lastInteract=performance.now();};
R.HOME_R=HOME_R;
function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.setViewOffset(w,h,-offCur,-offYCur,w,h);U.uScale.value=Math.max(.6,h/900);}
addEventListener('resize',resize);resize();T.r=C.r=HOME_R();

/* ── pointer: orbit, pinch, wheel, hover and click ── */
const ptrs=new Map();let downAt=null,dragged=false,pinch0=0,mouse=null,hoverH=null;
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  downAt={x:e.clientX,y:e.clientY};dragged=false;if(ptrs.size===2){const a=[...ptrs.values()];pinch0=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);}});
canvas.addEventListener('pointermove',e=>{mouse={x:e.clientX,y:e.clientY};const p=ptrs.get(e.pointerId);if(!p)return;
  const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
  if(downAt&&Math.hypot(e.clientX-downAt.x,e.clientY-downAt.y)>5){dragged=true;canvas.classList.add('dragging');}
  if(ptrs.size===2){const a=[...ptrs.values()],d=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);if(pinch0){if(pov)R.pov.step((d-pinch0)*.0012);else zoomAt(pinch0/d,(a[0].x+a[1].x)/2,(a[0].y+a[1].y)/2);}pinch0=d;}
  else if(dragged&&pov){const k=.0045*(camera.fov/42);if(pov.gyro){pov.dy+=dx*k;pov.dp+=dy*k;}else{pov.Y+=dx*k;pov.P=Math.max(-1.45,Math.min(1.45,pov.P+dy*k));}}
  else if(dragged){T.th-=dx*.0055;T.ph=Math.min(2.9,Math.max(.25,T.ph-dy*.0045));}
  if(dragged||ptrs.size===2)manual();
  lastInteract=performance.now();});
const up=e=>{ptrs.delete(e.pointerId);canvas.classList.remove('dragging');if(ptrs.size<2)pinch0=0;
  if(downAt&&!dragged&&e.type==='pointerup'){const h=pick(e.clientX,e.clientY);if(R._click)R._click(h);}downAt=null;};
canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
canvas.addEventListener('pointerleave',()=>{mouse=null;setHover(null);});
/* zoom toward whatever is under the pointer, so you dive into that part of the sky rather than its centre */
const ray=new THREE.Vector3();
function zoomAt(f,x,y){const r1=Math.min(8,Math.max(.35,T.r*f)),g=1-r1/T.r;
  if(g>0&&x!=null){ray.set((x/innerWidth)*2-1,-(y/innerHeight)*2+1,.5).unproject(camera).sub(camera.position).normalize();
    const hit=camera.position.clone().addScaledVector(ray,C.r);T.t.addScaledVector(hit.sub(T.t),g);}
  else if(g<0&&r1>2.2)T.t.multiplyScalar(Math.max(0,1+g*1.6));
  T.r=r1;lastInteract=performance.now();}
canvas.addEventListener('wheel',e=>{e.preventDefault();if(pov){R.pov.step(-e.deltaY*.0008);return;}manual();zoomAt(Math.exp(e.deltaY*.0011),e.clientX,e.clientY);},{passive:false});
R.zoomAt=zoomAt;R.cam=()=>({r:+C.r.toFixed(3),target:+T.r.toFixed(3),t:[C.t.x,C.t.y,C.t.z].map(x=>+x.toFixed(2))});

/* screen-space picking: nearest visible star, else nearest visible thread */
const sx=new Float32Array(N),sy=new Float32Array(N),sz=new Float32Array(N),tmp=new THREE.Vector3();
function project(){const w=innerWidth,h=innerHeight;for(let i=0;i<N;i++){tmp.set(pos[i*3],pos[i*3+1],pos[i*3+2]).project(camera);
  sx[i]=(tmp.x*.5+.5)*w;sy[i]=(-tmp.y*.5+.5)*h;sz[i]=tmp.z;}}
function pick(x,y){project();let best=-1,bd=1e9;
  for(let i=0;i<N;i++){if(alpha[i]<.3||sz[i]>1)continue;const dist=camera.position.distanceTo(tmp.set(pos[i*3],pos[i*3+1],pos[i*3+2]));
    const rad=Math.max(9,Math.min(75,size[i]*U.uScale.value*szAt(dist)*.5)+4),d=Math.hypot(sx[i]-x,sy[i]-y);if(d<rad&&d<bd){bd=d;best=i;}}
  if(best>=0)return{t:'v',i:best};
  let be=-1,ed=6;
  for(let e=0;e<E;e++){if(edgeCur[e]<.08)continue;const a=P[e].a,b=P[e].b;if(sz[a]>1||sz[b]>1)continue;
    const vx=sx[b]-sx[a],vy=sy[b]-sy[a],l2=vx*vx+vy*vy||1,u=Math.max(0,Math.min(1,((x-sx[a])*vx+(y-sy[a])*vy)/l2));
    const d=Math.hypot(sx[a]+u*vx-x,sy[a]+u*vy-y);if(d<ed){ed=d;be=e;}}
  return be>=0?{t:'e',i:be}:null;}
function setHover(h){const same=(h&&hoverH&&h.t===hoverH.t&&h.i===hoverH.i)||(!h&&!hoverH);hoverH=h;
  canvas.classList.toggle('pointing',!!h);if(R._hover)R._hover(h,mouse);if(!same)refreshHi();}
function refreshHi(){hiTarget.fill(0);if(R.focus>=0)hiTarget[R.focus]=1;if(hoverH&&hoverH.t==='v')hiTarget[hoverH.i]=1;
  if(hoverH&&hoverH.t==='e'){hiTarget[P[hoverH.i].a]=1;hiTarget[P[hoverH.i].b]=1;}}

/* ── labels: the biggest visible voices, or the focused voice and its partners, never overlapping ── */
const labels=document.getElementById('labels'),pool=[];
function labelEl(k){while(pool.length<=k){const d=document.createElement('div');d.className='lab';labels.appendChild(d);pool.push(d);}return pool[k];}
let labelFn=null,labelExtras=true;R.labelsFor=fn=>{labelFn=fn;};
/* Play turns off the zoom-in extra names (they come and go with the glow) and gives its names a steady strength */
R.setLabelExtras=on=>{labelExtras=!!on;};
const camD=new Float32Array(N),cand=[...Array(N).keys()];
/* a star counts as visible for labels when it is shown or, in Play, when it is hot */
const vis=i=>U.uHeatOn.value?Math.max(alpha[i],Math.min(1,heatN[i])):alpha[i];
function drawLabels(){const base=labelFn?labelFn(hoverH):byWords.slice(0,16);project();const placed=[];let k=0;
  const zoom=HOME_R()/C.r,extra=labelExtras?Math.round(Math.min(48,Math.max(0,(zoom-1.15)*16))):0,seen=new Set(base.map(it=>it.i!==undefined?it.i:it));
  for(let i=0;i<N;i++)camD[i]=camera.position.distanceTo(tmp.set(pos[i*3],pos[i*3+1],pos[i*3+2]));
  let list=base;
  if(extra){const lod=U.uLod.value,sc=i=>size[i]*szAt(camD[i])*(lod>.5?revealAt(rank[i],camD[i]):1);
    const more=cand.filter(i=>!seen.has(i)&&vis(i)>.35&&sz[i]<=1&&sx[i]>(innerWidth<900?8:insL+12)&&sy[i]>(insT||60)+8&&sx[i]<innerWidth-(innerWidth<900?8:insR+12)-60&&sy[i]<innerHeight-(insB||0)-12).sort((a,b)=>sc(b)-sc(a)).slice(0,extra*3);
    list=base.concat(more.map(i=>({i,sm:1})));}
  const cap=26+extra;
  for(const item of list){const i=item.i!==undefined?item.i:item,op=item.op;if((op!==undefined?op<.02:vis(i)<.35)||sz[i]>1)continue;
    const x=sx[i],y=sy[i];if(x<-50||y<-30||x>innerWidth+50||y>innerHeight+30)continue;
    const dist=camD[i],off=Math.min(75,size[i]*U.uScale.value*szAt(dist))*.45+8;
    const name=V[i].n,w=name.length*8.4+16;let lx=x+off;if(lx+w>innerWidth-6)lx=x-off-w+10;if(lx<4)lx=4;const rect=[lx,y-9,lx+w,y+9];
    if(placed.some(r=>!(rect[2]<r[0]||rect[0]>r[2]||rect[3]<r[1]||rect[1]>r[3])))continue;placed.push(rect);
    const el=labelEl(k++);if(el.textContent!==name)el.textContent=name;
    el.className='lab'+(item.hi?' hi':item.sm?' sm':i===byWords[0]||rank[i]<.012?' big':'');el.style.opacity=String((op!==undefined?op:Math.min(1,vis(i)*1.2))*Math.min(1,Math.max(0,U.uT.value-2.2)));
    el.style.transform=`translate(${lx.toFixed(1)}px,${(y-9).toFixed(1)}px)`;if(k>=cap)break;}
  for(let j=k;j<pool.length;j++)pool[j].style.opacity='0';}

/* ── public setters ── */
let lodT=1,overridden=false;const lodCheck=()=>{let off=0;for(let i=0;i<N;i++)if(nodeTarget[i]<.5)off++;lodT=R.focus>=0||overridden||off>N*.04?0:1;};
R.setNodeTargets=a=>{nodeTarget.set(a);lodCheck();};
R.setEdgeTargets=(a,raw)=>{for(let e=0;e<E;e++)edgeTarget[e]=raw?a[e]:a[e]*edgeBase[e];};
R.setSizeOverride=a=>{sizeT.set(a||size0);overridden=!!a;lodCheck();};
R.setFocus=i=>{R.focus=i;refreshHi();lodCheck();};
/* by sphere: each thread in its main sphere, or, with a sphere filter on (picked: a Set), in the picked sphere it
   uses most, so a Celebration filter shows Celebration threads in Celebration's colour. Play keeps the main sphere. */
const ecPick=new Float32Array(E*6);
R.setEdgeColorMode=(m,picked)=>{if(m!=='sphere'){ec.set(ecRole);aEC.needsUpdate=true;return;}
  if(!picked||!picked.size){ec.set(ecSph);aEC.needsUpdate=true;return;}
  P.forEach((p,e)=>{const only=p.sph.map((x,k)=>picked.has(k)?x:0),j=sphArg(only);
    if(j<0){ecPick.set(ecSph.subarray(e*6,e*6+6),e*6);return;}const c=new THREE.Color(SPH_COL[j]);ecPick.set([c.r,c.g,c.b,c.r,c.g,c.b],e*6);});
  ec.set(ecPick);aEC.needsUpdate=true;};
R.setPulseEdges=list=>{pulseEdges=list.slice(0,160);};
R.onHover=fn=>{R._hover=fn;};R.onClick=fn=>{R._click=fn;};
R.intro=()=>U.uT.value;
/* ── Play mode hooks ── */
let frameFn=null,renderHook=null;
R.three={THREE,scene,camera,renderer,U};R.pos=pos;
R.setPositions=a=>{pos.set(a||pos0);if(a){P.forEach((p,e)=>{for(let c=0;c<3;c++){ep[e*6+c]=pos[p.a*3+c];ep[e*6+3+c]=pos[p.b*3+c];}});}else ep.set(ep0);
  ng.attributes.position.needsUpdate=true;eg.attributes.position.needsUpdate=true;};
R.setHeat=(nh,eh)=>{if(nh)heatN.set(nh);else heatN.fill(0);if(eh){for(let e=0;e<E;e++)heatE[e*2]=heatE[e*2+1]=eh[e];}else heatE.fill(0);
  U.uHeatOn.value=nh||eh?1:0;aHeatN.needsUpdate=true;aHeatE.needsUpdate=true;};
R.setColourMode=m=>{col.set(m==='spheres'?colSph:colRole);ng.getAttribute('aColor').needsUpdate=true;
  ec.set(m==='spheres'?ecSph:ecRole);aEC.needsUpdate=true;U.uHeatMode.value=m==='heat'?1:0;};
R.setCamTarget=(t,r,fast)=>{camSoft=true;camFast=!!fast;T.t.set(t[0],t[1],t[2]);T.r=r;};
R.setDrift=(on,speed)=>{drift=on?(speed||.035):0;};
R.getOrbit=()=>({th:T.th,ph:T.ph});
/* Play's camera drives the view directly (its own springs do the smoothing), so current and target agree */
R.camState=()=>({t:[C.t.x,C.t.y,C.t.z],r:C.r,th:C.th,ph:C.ph});
R.driveCamera=(t,r,th,ph)=>{camSoft=false;C.t.set(t[0],t[1],t[2]);T.t.copy(C.t);C.r=T.r=r;C.th=T.th=th;C.ph=T.ph=Math.min(2.9,Math.max(.25,ph));};
R.setOrbit=(th,ph)=>{if(th!=null)T.th=th;if(ph!=null)T.ph=Math.min(2.6,Math.max(.45,ph));};
R.onManualCamera=fn=>{R._manual=fn;};
R.onFrame=fn=>{frameFn=fn;};
R.setRenderHook=fn=>{renderHook=fn||null;};
R.getLabelsFn=()=>labelFn;

/* ── frame loop ── */
let t0=performance.now(),last=t0,frame=0,raf=0;
function tick(now){raf=requestAnimationFrame(tick);const dt=Math.min(.05,(now-last)/1000);last=now;frame++;
  U.uT.value=(now-t0)/1000;U.uE.value=Math.min(1,Math.max(0,(U.uT.value-1.4)/1.6));U.uO.value=Math.min(1,Math.max(0,(U.uT.value-2.8)/.8))*.85;
  if(pov){}else if(drift)T.th+=dt*drift;else if(now-lastInteract>7000&&R.focus<0&&!ptrs.size)T.th+=dt*.035;
  if(frameFn)frameFn(dt,now/1000);
  /* pulling out eases more slowly than pushing in, so a zoom out feels like taking a breath */
  /* camFast: Play needs to catch up with an exchange that left the screen, so no slow breath out */
  const k=1-Math.pow(.0015,dt),kr=camSoft&&T.r>C.r?1-Math.pow(camFast?.004:.05,dt):k;U.uLod.value+=(lodT-U.uLod.value)*Math.min(1,dt*3);/* in Play the camera turns slowly (about 2 s), so a new angle never whips */
  const kth=camSoft?1-Math.pow(.12,dt):k;C.th+=(T.th-C.th)*kth;C.ph+=(T.ph-C.ph)*kth;C.r+=(T.r-C.r)*kr;C.t.lerp(T.t,camSoft?kr:k);
  if(shell){const f=Math.min(1,(now-shell.t0)/shell.dur),s=f<.5?4*f*f*f:1-Math.pow(-2*f+2,3)/2,a=new Float32Array(N*3);
    for(let j=0;j<a.length;j++)a[j]=shell.from[j]+(shell.to[j]-shell.from[j])*s;R.setPositions(a);
    shell.arcs.material.opacity=shell.out?1-s:s;edgeMesh.visible=shell.out?s>.5:s<.98;   /* straight threads hand over to the arcs */
    if(f>=1&&shell.out){scene.remove(shell.arcs);shell.arcs.geometry.dispose();shell.arcs.material.dispose();R.setPositions(null);edgeMesh.visible=true;shell=null;}
  }
  if(pov){/* glide to the new spot over about a second and a half; turn a little faster */
    pov.e.lerp(pov.E,1-Math.pow(.04,dt));
    const Y=pov.gyro?pov.gyro.y+pov.dy:pov.Y,P=Math.max(-1.45,Math.min(1.45,pov.gyro?pov.gyro.p+pov.dp:pov.P)),kl=1-Math.pow(pov.gyro?.0005:.006,dt);
    let dY=Y-pov.y;dY-=Math.round(dY/(2*Math.PI))*2*Math.PI;pov.y+=dY*kl;pov.p+=(P-pov.p)*kl;
    camera.position.copy(pov.e);camera.lookAt(tmp.copy(pov.e).add(povDir(pov.y,pov.p)));}
  else place();
  const offT=innerWidth<900?0:((insL+(innerWidth-insR))/2-innerWidth/2),offYT=insB?((insT+(innerHeight-insB))/2-innerHeight/2):0;
  if(Math.abs(offT-offCur)>.3||Math.abs(offYT-offYCur)>.3){offCur+=(offT-offCur)*k;offYCur+=(offYT-offYCur)*k;camera.setViewOffset(innerWidth,innerHeight,-offCur,-offYCur,innerWidth,innerHeight);}
  const ka=Math.min(1,dt*6);let ch=false;
  for(let i=0;i<N;i++){const a=alpha[i]+(nodeTarget[i]-alpha[i])*ka,h=hi[i]+(hiTarget[i]-hi[i])*ka*1.4;if(Math.abs(a-alpha[i])>1e-4||Math.abs(h-hi[i])>1e-4)ch=true;alpha[i]=a;hi[i]=h;}
  if(ch){aAlpha.needsUpdate=true;aHi.needsUpdate=true;}
  let cs=false;for(let i=0;i<N;i++){const d=sizeT[i]-size[i];if(Math.abs(d)>.02){size[i]+=d*ka;cs=true;}}if(cs)ng.getAttribute('aSize').needsUpdate=true;
  let ce=false;const he=hoverH&&hoverH.t==='e'?hoverH.i:-1,hv=hoverH&&hoverH.t==='v'?hoverH.i:-1;
  for(let e=0;e<E;e++){let tg=edgeTarget[e];if(e===he)tg=Math.max(tg,.95);else if(hv>=0&&(P[e].a===hv||P[e].b===hv)&&tg>0)tg=Math.min(1,tg*2.2+.2);
    const v=edgeCur[e]+(tg-edgeCur[e])*ka;if(Math.abs(v-edgeCur[e])>1e-4){ce=true;edgeCur[e]=v;ea[e*2]=ea[e*2+1]=v;}}
  if(ce)aEA.needsUpdate=true;
  for(let q=0;q<PN;q++){const e=q<pulseEdges.length*3?pulseEdges[q%pulseEdges.length]:undefined;if(e===undefined){pp[q*3]=pp[q*3+1]=pp[q*3+2]=99;continue;}
    const p=P[e],u=((U.uT.value*.16+rnd(q+5))%1),o=edgeCur[e]>.05?1:0;
    for(let c=0;c<3;c++)pp[q*3+c]=o?pos[p.a*3+c]+(pos[p.b*3+c]-pos[p.a*3+c])*u:99;}
  pg.attributes.position.needsUpdate=true;
  if(mouse&&!ptrs.size&&frame%2===0)setHover(pick(mouse.x,mouse.y));
  if(frame%2===0)drawLabels();
  if(renderHook)renderHook(renderer,scene,camera);else renderer.render(scene,camera);}
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0;}else if(!raf){last=performance.now();raf=requestAnimationFrame(tick);}});
raf=requestAnimationFrame(tick);
})();
