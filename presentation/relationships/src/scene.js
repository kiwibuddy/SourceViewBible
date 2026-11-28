/* SourceView Relationships · 3D constellation engine (three.js r149, classic build)
   Exposes window.REL_SCENE. The UI sets target visibility per voice and per thread; the scene eases toward it.
   API: setNodeTargets(Float32Array N), setEdgeTargets(Float32Array E), setFocus(i|-1), setEdgeColorMode('role'|'sphere'),
        setPulseEdges(int[]), flyTo(i), home(), onHover(fn), onClick(fn), labelsFor(fn) */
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

/* ── voices: one Points draw, soft glowing sprites; listeners draw as rings ── */
const pos=new Float32Array(N*3),col=new Float32Array(N*3),size=new Float32Array(N),kind=new Float32Array(N),
  alpha=new Float32Array(N).fill(1),hi=new Float32Array(N),delay=new Float32Array(N);
const nodeTarget=new Float32Array(N).fill(1),hiTarget=new Float32Array(N);
V.forEach((v,i)=>{pos.set(v.p,i*3);const c=new THREE.Color(ROLE_COL[v.r]||ROLE_COL.support);col.set([c.r,c.g,c.b],i*3);
  size[i]=v.w?7+52*Math.sqrt(v.w/maxW):5+Math.min(7,Math.sqrt(v.heard||1)*1.4);kind[i]=v.w?0:1;delay[i]=rank[i]*1.5+rnd(i)*.25;});
const size0=size.slice(),sizeT=size.slice();
const ng=new THREE.BufferGeometry();
ng.setAttribute('position',new THREE.BufferAttribute(pos,3));ng.setAttribute('aColor',new THREE.BufferAttribute(col,3));
ng.setAttribute('aSize',new THREE.BufferAttribute(size,1));ng.setAttribute('aKind',new THREE.BufferAttribute(kind,1));
const aAlpha=new THREE.BufferAttribute(alpha,1),aHi=new THREE.BufferAttribute(hi,1);
ng.setAttribute('aAlpha',aAlpha);ng.setAttribute('aHi',aHi);ng.setAttribute('aDelay',new THREE.BufferAttribute(delay,1));
const U={uT:{value:0},uPR:{value:DPR},uScale:{value:1},uE:{value:0},uO:{value:0}};
const nodeMat=new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,
  vertexShader:`attribute vec3 aColor;attribute float aSize,aKind,aAlpha,aHi,aDelay;uniform float uT,uPR,uScale;varying vec3 vC;varying float vA,vK,vH;
    void main(){float k=clamp((uT-aDelay)/1.2,0.,1.);k=1.-pow(1.-k,3.);vec3 p=position*mix(.04,1.,k);vec4 mv=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*mv;gl_PointSize=max(2.5,aSize*uPR*uScale*(3.2/-mv.z)*(1.+.7*aHi))*k;vC=aColor;vA=aAlpha*k;vK=aKind;vH=aHi;}`,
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
  let j=-1,m=0;p.sph.forEach((x,k)=>{if(x>m){m=x;j=k;}});const cs=new THREE.Color(j<0?'#7E8C98':SPH_COL[j]);ecSph.set([cs.r,cs.g,cs.b,cs.r,cs.g,cs.b],e*6);
  edgeBase[e]=.16+.84*Math.log1p(p.wab+p.wba)/Math.log1p(maxPW);edgeTarget[e]=edgeBase[e];});
ec.set(ecRole);
const eg=new THREE.BufferGeometry();eg.setAttribute('position',new THREE.BufferAttribute(ep,3));
const aEC=new THREE.BufferAttribute(ec,3),aEA=new THREE.BufferAttribute(ea,1);eg.setAttribute('aColor',aEC);eg.setAttribute('aAlpha',aEA);
const edgeMat=new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,
  vertexShader:`attribute vec3 aColor;attribute float aAlpha;uniform float uE;varying vec3 vC;varying float vA;
    void main(){vC=aColor;vA=aAlpha*uE;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 vC;varying float vA;void main(){gl_FragColor=vec4(vC,vA);}`});
scene.add(new THREE.LineSegments(eg,edgeMat));

/* ── pulses travelling along the busiest visible threads ── */
const PN=90,pp=new Float32Array(PN*3),pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.BufferAttribute(pp,3));
const pulseMat=new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,
  vertexShader:`uniform float uPR,uScale;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=11.*uPR*uScale*(3.2/-mv.z);}`,
  fragmentShader:`uniform float uO;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;float a=smoothstep(1.,0.,r);gl_FragColor=vec4(vec3(1.,.96,.88)*a,a*uO);}`});
scene.add(new THREE.Points(pg,pulseMat));
let pulseEdges=P.map((p,e)=>e).slice(0,140);

/* ── camera: a soft orbit around a target, with fly-to ── */
const C={th:-.6,ph:1.32,r:3.4,t:new THREE.Vector3()},T={th:-.6,ph:1.32,r:3.4,t:new THREE.Vector3()};
let lastInteract=0;R.focus=-1;
const HOME_R=()=>innerWidth<900?3.6:2.75;
let insL=0,insR=0,insB=0,insT=0,offCur=0,offYCur=0;
R.setInsets=(l,r,b,t)=>{insL=l;insR=r;insB=b||0;insT=t||0;};
function place(){const s=Math.sin(C.ph);camera.position.set(C.t.x+C.r*s*Math.sin(C.th),C.t.y+C.r*Math.cos(C.ph),C.t.z+C.r*s*Math.cos(C.th));camera.lookAt(C.t);}
R.flyTo=(i,r)=>{T.t.set(V[i].p[0],V[i].p[1],V[i].p[2]);T.r=r||1.2;lastInteract=performance.now();};
R.home=()=>{T.t.set(0,0,0);T.r=HOME_R();lastInteract=performance.now();};
function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.setViewOffset(w,h,-offCur,-offYCur,w,h);U.uScale.value=Math.max(.6,h/900);}
addEventListener('resize',resize);resize();T.r=C.r=HOME_R();

/* ── pointer: orbit, pinch, wheel, hover and click ── */
const ptrs=new Map();let downAt=null,dragged=false,pinch0=0,mouse=null,hoverH=null;
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  downAt={x:e.clientX,y:e.clientY};dragged=false;if(ptrs.size===2){const a=[...ptrs.values()];pinch0=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);}});
canvas.addEventListener('pointermove',e=>{mouse={x:e.clientX,y:e.clientY};const p=ptrs.get(e.pointerId);if(!p)return;
  const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
  if(downAt&&Math.hypot(e.clientX-downAt.x,e.clientY-downAt.y)>5){dragged=true;canvas.classList.add('dragging');}
  if(ptrs.size===2){const a=[...ptrs.values()],d=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);if(pinch0){T.r=Math.min(8,Math.max(.35,T.r*pinch0/d));}pinch0=d;}
  else if(dragged){T.th-=dx*.0055;T.ph=Math.min(2.9,Math.max(.25,T.ph-dy*.0045));}
  lastInteract=performance.now();});
const up=e=>{ptrs.delete(e.pointerId);canvas.classList.remove('dragging');if(ptrs.size<2)pinch0=0;
  if(downAt&&!dragged&&e.type==='pointerup'){const h=pick(e.clientX,e.clientY);if(R._click)R._click(h);}downAt=null;};
canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
canvas.addEventListener('pointerleave',()=>{mouse=null;setHover(null);});
canvas.addEventListener('wheel',e=>{e.preventDefault();T.r=Math.min(8,Math.max(.35,T.r*Math.exp(e.deltaY*.0011)));lastInteract=performance.now();},{passive:false});

/* screen-space picking: nearest visible star, else nearest visible thread */
const sx=new Float32Array(N),sy=new Float32Array(N),sz=new Float32Array(N),tmp=new THREE.Vector3();
function project(){const w=innerWidth,h=innerHeight;for(let i=0;i<N;i++){tmp.set(pos[i*3],pos[i*3+1],pos[i*3+2]).project(camera);
  sx[i]=(tmp.x*.5+.5)*w;sy[i]=(-tmp.y*.5+.5)*h;sz[i]=tmp.z;}}
function pick(x,y){project();let best=-1,bd=1e9;
  for(let i=0;i<N;i++){if(alpha[i]<.3||sz[i]>1)continue;const dist=camera.position.distanceTo(tmp.set(pos[i*3],pos[i*3+1],pos[i*3+2]));
    const rad=Math.max(9,size[i]*U.uScale.value*(3.2/dist)*.5+4),d=Math.hypot(sx[i]-x,sy[i]-y);if(d<rad&&d<bd){bd=d;best=i;}}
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
let labelFn=null;R.labelsFor=fn=>{labelFn=fn;};
function drawLabels(){const list=labelFn?labelFn(hoverH):byWords.slice(0,16);project();const placed=[];let k=0;
  for(const item of list){const i=item.i!==undefined?item.i:item;if(alpha[i]<.35||sz[i]>1)continue;
    const x=sx[i],y=sy[i];if(x<-50||y<-30||x>innerWidth+50||y>innerHeight+30)continue;
    const dist=camera.position.distanceTo(tmp.set(pos[i*3],pos[i*3+1],pos[i*3+2])),off=size[i]*U.uScale.value*(3.2/dist)*.45+8;
    const name=V[i].n,w=name.length*8.4+16;let lx=x+off;if(lx+w>innerWidth-6)lx=x-off-w+10;if(lx<4)lx=4;const rect=[lx,y-9,lx+w,y+9];
    if(placed.some(r=>!(rect[2]<r[0]||rect[0]>r[2]||rect[3]<r[1]||rect[1]>r[3])))continue;placed.push(rect);
    const el=labelEl(k++);if(el.textContent!==name)el.textContent=name;
    el.className='lab'+(item.hi?' hi':i===byWords[0]||rank[i]<.012?' big':'');el.style.opacity=String(Math.min(1,alpha[i]*1.2)*Math.min(1,Math.max(0,U.uT.value-2.2)));
    el.style.transform=`translate(${lx.toFixed(1)}px,${(y-9).toFixed(1)}px)`;if(k>=26)break;}
  for(let j=k;j<pool.length;j++)pool[j].style.opacity='0';}

/* ── public setters ── */
R.setNodeTargets=a=>nodeTarget.set(a);
R.setEdgeTargets=(a,raw)=>{for(let e=0;e<E;e++)edgeTarget[e]=raw?a[e]:a[e]*edgeBase[e];};
R.setSizeOverride=a=>{sizeT.set(a||size0);};
R.setFocus=i=>{R.focus=i;refreshHi();};
R.setEdgeColorMode=m=>{ec.set(m==='sphere'?ecSph:ecRole);aEC.needsUpdate=true;};
R.setPulseEdges=list=>{pulseEdges=list.slice(0,160);};
R.onHover=fn=>{R._hover=fn;};R.onClick=fn=>{R._click=fn;};
R.intro=()=>U.uT.value;

/* ── frame loop ── */
let t0=performance.now(),last=t0,frame=0,raf=0;
function tick(now){raf=requestAnimationFrame(tick);const dt=Math.min(.05,(now-last)/1000);last=now;frame++;
  U.uT.value=(now-t0)/1000;U.uE.value=Math.min(1,Math.max(0,(U.uT.value-1.4)/1.6));U.uO.value=Math.min(1,Math.max(0,(U.uT.value-2.8)/.8))*.85;
  if(now-lastInteract>7000&&R.focus<0&&!ptrs.size)T.th+=dt*.035;
  const k=1-Math.pow(.0015,dt);C.th+=(T.th-C.th)*k;C.ph+=(T.ph-C.ph)*k;C.r+=(T.r-C.r)*k;C.t.lerp(T.t,k);place();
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
  for(let q=0;q<PN;q++){const e=pulseEdges[q%Math.max(1,pulseEdges.length)];if(e===undefined){pp[q*3]=pp[q*3+1]=pp[q*3+2]=99;continue;}
    const p=P[e],u=((U.uT.value*.16+rnd(q+5))%1),a=V[p.a].p,b=V[p.b].p,o=edgeCur[e]>.05?1:0;
    for(let c=0;c<3;c++)pp[q*3+c]=o?a[c]+(b[c]-a[c])*u:99;}
  pg.attributes.position.needsUpdate=true;
  if(mouse&&!ptrs.size&&frame%2===0)setHover(pick(mouse.x,mouse.y));
  if(frame%2===0)drawLabels();
  renderer.render(scene,camera);}
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0;}else if(!raf){last=performance.now();raf=requestAnimationFrame(tick);}});
raf=requestAnimationFrame(tick);
})();
