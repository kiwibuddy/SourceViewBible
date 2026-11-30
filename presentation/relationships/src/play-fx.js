/* SourceView Relationships · Play mode effects in three styles (Messages, Neural, Lightning), and bloom.
   Draws into the existing three.js scene through REL_SCENE's hooks. Exposes window.PLAY_FX.
   Call PLAY_FX.update(tSec) once a frame (the Play engine does; tSec = performance.now()/1000).
   A bolt's life: charge 0–80 ms (shock ring at the speaker), strike 80–220 ms (a jagged white-hot
   path rebuilt three times), then it settles onto the straight thread and fades. Short lives (very
   fast runs) compress the same timeline. The pool is fixed; when full, the oldest bolt is reused. */
(function(){
'use strict';
const R=window.REL_SCENE;if(!R||R.failed||!R.three)return;
const {THREE,scene}=R.three,U=R.three.U;
const BN=160,SEG=12,PTS=SEG+1,VPB=SEG*4;              // bolts, segments per bolt, verts per bolt
const hash=n=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s);};

/* ── bolt ribbons: one geometry, camera-facing quads built in the vertex shader ── */
const bPos=new Float32Array(BN*VPB*3),bOther=new Float32Array(BN*VPB*3),bCol=new Float32Array(BN*VPB*3),
  bSide=new Float32Array(BN*VPB),bEnd=new Float32Array(BN*VPB),bU=new Float32Array(BN*VPB),bA=new Float32Array(BN*VPB),bHead=new Float32Array(BN*VPB).fill(-1);
const idx=new Uint32Array(BN*SEG*6);
for(let b=0;b<BN;b++)for(let s=0;s<SEG;s++){const v=(b*SEG+s)*4,o=(b*SEG+s)*6;
  bSide[v]=-1;bSide[v+1]=1;bSide[v+2]=-1;bSide[v+3]=1;bEnd[v]=bEnd[v+1]=0;bEnd[v+2]=bEnd[v+3]=1;
  bU[v]=bU[v+1]=s/SEG;bU[v+2]=bU[v+3]=(s+1)/SEG;idx.set([v,v+1,v+2,v+2,v+1,v+3],o);}
const bg=new THREE.BufferGeometry();
const A=(arr,n)=>{const a=new THREE.BufferAttribute(arr,n);a.setUsage(THREE.DynamicDrawUsage);return a;};
const aPos=A(bPos,3),aOther=A(bOther,3),aCol=A(bCol,3),aAl=A(bA,1),aHd=A(bHead,1);bg.setAttribute('aHead',aHd);
bg.setAttribute('position',aPos);bg.setAttribute('aOther',aOther);bg.setAttribute('aColor',aCol);bg.setAttribute('aAlpha',aAl);
bg.setAttribute('aSide',new THREE.BufferAttribute(bSide,1));bg.setAttribute('aEnd',new THREE.BufferAttribute(bEnd,1));bg.setAttribute('aU',new THREE.BufferAttribute(bU,1));
bg.setIndex(new THREE.BufferAttribute(idx,1));
const uRes={value:new THREE.Vector2(innerWidth,innerHeight)};addEventListener('resize',()=>uRes.value.set(innerWidth,innerHeight));
const boltMat=new THREE.ShaderMaterial({uniforms:{uPR:U.uPR,uRes,uW:{value:6}},side:THREE.DoubleSide,transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,
  vertexShader:`attribute vec3 aOther,aColor;attribute float aSide,aEnd,aU,aAlpha,aHead;uniform float uPR,uW;uniform vec2 uRes;varying float vS,vA,vU,vH;varying vec3 vC;
    void main(){vU=aU;vH=aHead;float w=aHead<0.?uW:uW*.42;vec4 a=projectionMatrix*modelViewMatrix*vec4(position,1.),b=projectionMatrix*modelViewMatrix*vec4(aOther,1.);
      vS=aSide;vC=aColor;vA=(a.w>0.&&b.w>0.)?aAlpha:0.;
      vec2 pa=a.xy/a.w*uRes*.5,pb=b.xy/b.w*uRes*.5,d=aEnd<.5?pb-pa:pa-pb;d=length(d)>1e-4?normalize(d):vec2(1.,0.);
      float taper=aHead<0.?.35+.65*sin(3.14159*aU):1.;a.xy+=vec2(-d.y,d.x)*aSide*w*uPR*taper/(uRes*.5)*a.w;gl_Position=a;}`,
  fragmentShader:`varying float vS,vA,vU,vH;varying vec3 vC;
    void main(){float s=abs(vS),core=smoothstep(.32,0.,s),glow=pow(1.-s,2.);if(vA<=0.)discard;
      float k=1.;if(vH>=0.){float p=exp(-pow((vU-vH)/.07,2.));k=.16+p*1.1;core*=p;}   /* neural: a faint pathway with an impulse running along it */
      gl_FragColor=vec4(vC*glow*.95+vec3(1.)*core,vA*k*(glow*.55+core));}`});
const boltMesh=new THREE.Mesh(bg,boltMat);boltMesh.frustumCulled=false;boltMesh.renderOrder=5;scene.add(boltMesh);

/* ── sprites: one Points pool for rings (kind 0) and soft dots (kind 1). The first BB*4 slots belong to
   message bubbles (a head and three trail dots each); the rest are short timed effects (rings, pings). ── */
const BB=256,TS=256,SN=BB*4+TS;
const rPos=new Float32Array(SN*3).fill(99),rR=new Float32Array(SN),rA=new Float32Array(SN),rC=new Float32Array(SN*3),rK=new Float32Array(SN);
const rg=new THREE.BufferGeometry(),arPos=A(rPos,3),arR=A(rR,1),arA=A(rA,1),arC=A(rC,3),arK=A(rK,1);
rg.setAttribute('position',arPos);rg.setAttribute('aR',arR);rg.setAttribute('aA',arA);rg.setAttribute('aColor',arC);rg.setAttribute('aK',arK);
const ringMat=new THREE.ShaderMaterial({uniforms:{uPR:U.uPR},transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,
  vertexShader:`attribute float aR,aA,aK;attribute vec3 aColor;uniform float uPR;varying float vA,vK;varying vec3 vC;
    void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=min(400.,aR*2.*uPR);vA=aA;vC=aColor;vK=aK;}`,
  fragmentShader:`varying float vA,vK;varying vec3 vC;void main(){float r=length(gl_PointCoord-.5)*2.;vec3 c;float a;
    if(vK<.5){float ring=smoothstep(.14,0.,abs(r-.86));c=vC*ring+vec3(1.)*ring*.3;a=vA*ring;}
    else{float core=smoothstep(.42,0.,r),halo=pow(smoothstep(1.,0.,r),2.);c=vC*halo*.9+vec3(1.)*core*.85;a=vA*(halo*.6+core);}
    if(a<.002)discard;gl_FragColor=vec4(c,a);}`});
const ringPts=new THREE.Points(rg,ringMat);ringPts.frustumCulled=false;ringPts.renderOrder=6;scene.add(ringPts);
rK.fill(1,0,BB*4);

/* ── state ── */
const bolts=Array.from({length:BN},()=>({on:false,t0:0,life:.9,from:0,to:0,c:[1,1,1],seed:0,neural:false,dur:.6}));
const fx=Array.from({length:TS},()=>({on:false,t0:0,i:0,dur:.35,kind:0,r0:6,r1:40,a:.9,c:[1,1,1],pop:false}));
const bubbles=Array.from({length:BB},()=>({on:false,t0:0,dur:.8,from:0,to:0,mode:'to',c:[1,1,1],arrived:false,seed:0}));
let seedN=1;
function slot(list){let best=-1,old=Infinity;for(let k=0;k<list.length;k++){if(!list[k].on)return k;if(list[k].t0<old){old=list[k].t0;best=k;}}return best;}
function addFx(i,c,t,o){const r=fx[slot(fx)];Object.assign(r,{on:true,t0:t,i,c,kind:0,pop:false,dur:.35,r0:6,r1:40,a:.9},o);}
function ring(i,c,t){addFx(i,c,t,{});}
function ripple(i,c,t){for(let k=0;k<3;k++)addFx(i,c,t+k*.12,{dur:.9,r0:10,r1:90,a:.7});}
const ping=(i,c,t,s=1)=>{addFx(i,c,t,{kind:1,pop:true,dur:.55,r0:8*s,r1:8*s,a:.95});addFx(i,c,t,{dur:.45,r0:6*s,r1:18*s,a:.42});};
function fire(from,to,c,t,life){ring(from,c,t);
  for(const j of to){if(j===from)continue;const b=bolts[slot(bolts)];Object.assign(b,{on:true,t0:t,life:life||.9,from,to:j,c,seed:seedN++,neural:false});}}
const P=R.pos,dist=(a,b)=>Math.hypot(P[a*3]-P[b*3],P[a*3+1]-P[b*3+1],P[a*3+2]-P[b*3+2]);
/* travel time: a short glide for close voices, longer across the map; fast runs compress it */
const travel=(a,b,life)=>Math.min(1.1,Math.max(.5,.45+.55*dist(a,b)))*Math.min(1,life/.9);
/* Messages: a soft bubble glides from the speaker to each listener (staggered like a group message) and
   lands with a ping; talking to oneself loops out and back; "to no one named" drifts out and dissolves.
   Neural: a thin pathway lights faintly and an impulse runs along it to a soft synapse flash. */
function emit(style,from,to,c,t,life,kind){life=life||.9;
  if(style==='lightning'){if(kind==='to')fire(from,to,c,t,life);else ripple(from,c,t);return;}
  const sc=Math.min(1,life/.9);
  if(style==='neural'){
    if(kind!=='to'){addFx(from,c,t,{kind:1,pop:true,dur:.5,r0:7,r1:7,a:.8});addFx(from,c,t+.25*sc,{kind:1,pop:true,dur:.5,r0:9,r1:9,a:.6});return;}
    addFx(from,c,t,{kind:1,pop:true,dur:.45,r0:6,r1:6,a:.6});
    let k=0;for(const j of to){if(j===from)continue;const dur=travel(from,j,life),b=bolts[slot(bolts)];
      Object.assign(b,{on:true,t0:t+.04*k*sc,life:dur+.55*sc,dur,from,to:j,c,seed:seedN++,neural:true});k++;}
    return;}
  addFx(from,c,t,{dur:.3,r0:4,r1:13,a:.4});   /* "send": a tiny pulse, not a shock ring */
  if(kind!=='to'){const b=bubbles[slot(bubbles)];Object.assign(b,{on:true,t0:t,dur:.85*sc+.15,from,to:from,mode:kind,c,arrived:false,seed:seedN++});return;}
  let k=0;for(const j of to){if(j===from)continue;const b=bubbles[slot(bubbles)];
    Object.assign(b,{on:true,t0:t+.05*k*sc,dur:travel(from,j,life),from,to:j,mode:'to',c,arrived:false,seed:seedN++});k++;}}
function clear(){bolts.forEach(b=>b.on=false);fx.forEach(r=>r.on=false);bubbles.forEach(b=>b.on=false);bA.fill(0);aAl.needsUpdate=true;rA.fill(0);arA.needsUpdate=true;}

/* ── per-frame: rebuild each live bolt's path from the stars' current positions ── */
const pa=new THREE.Vector3(),pb=new THREE.Vector3(),d=new THREE.Vector3(),n1=new THREE.Vector3(),n2=new THREE.Vector3(),up=new THREE.Vector3(),pt=new Float32Array(PTS*3);
function boltAlpha(age,life){const sc=Math.min(1,life/.9),c0=.08*sc,c1=.22*sc;
  if(age<c0||age>life)return {a:0,jag:0,k:0};
  if(age<c1){const k=age<c0+(c1-c0)/3?0:age<c0+2*(c1-c0)/3?1:2;return {a:[1,.82,.95][k],jag:1,k};}
  const f=(age-c1)/Math.max(1e-3,life-c1);return {a:.85*(1-f)*(1-f),jag:Math.max(0,1-(age-c1)/(.1*sc)),k:2};}
const ease=x=>x<.5?2*x*x:1-Math.pow(-2*x+2,2)/2;
const camRight=new THREE.Vector3(),camUp=new THREE.Vector3(),cpos=new THREE.Vector3(),bp=new THREE.Vector3();
function update(t){let changed=false;const cam=R.three.camera;camRight.setFromMatrixColumn(cam.matrixWorld,0);camUp.setFromMatrixColumn(cam.matrixWorld,1);cpos.setFromMatrixPosition(cam.matrixWorld);
  for(let b=0;b<BN;b++){const B=bolts[b],v0=b*VPB;
    if(!B.on){if(bA[v0]!==0){bA.fill(0,v0,v0+VPB);changed=true;}continue;}
    const age=t-B.t0;if(age>B.life){B.on=false;bA.fill(0,v0,v0+VPB);changed=true;continue;}
    let st,head=0;
    if(B.neural){if(age<0){bA.fill(0,v0,v0+VPB);changed=true;continue;}
      head=ease(Math.min(1,age/B.dur));const fin=Math.min(1,age/.12),fout=age>B.dur?1-(age-B.dur)/Math.max(.05,B.life-B.dur):1;
      st={a:fin*Math.max(0,fout),jag:0,k:0};}
    else st=boltAlpha(age,B.life);
    pa.set(P[B.from*3],P[B.from*3+1],P[B.from*3+2]);pb.set(P[B.to*3],P[B.to*3+1],P[B.to*3+2]);d.subVectors(pb,pa);const len=d.length()||1e-6;
    up.set(0,1,0);if(Math.abs(d.y)>.9*len)up.set(1,0,0);n1.crossVectors(d,up).normalize();n2.crossVectors(d,n1).normalize();
    const bow=B.neural?(hash(B.seed)>.5?1:-1)*.07*len:0;
    for(let j=0;j<PTS;j++){const u=j/SEG,taper=Math.sin(Math.PI*u),amp=.06*len*taper*st.jag,s=B.seed*31+st.k*7+j;
      const o1=(hash(s)*2-1)*amp+bow*taper,o2=(hash(s+.5)*2-1)*amp;
      for(let c=0;c<3;c++)pt[j*3+c]=pa.getComponent(c)+d.getComponent(c)*u+n1.getComponent(c)*o1+n2.getComponent(c)*o2;}
    for(let s=0;s<SEG;s++){const v=(v0+s*4)*3;
      for(let q=0;q<4;q++){const me=q<2?s:s+1,ot=q<2?s+1:s;for(let c=0;c<3;c++){bPos[v+q*3+c]=pt[me*3+c];bOther[v+q*3+c]=pt[ot*3+c];bCol[v+q*3+c]=B.c[c];}}}
    bA.fill(st.a,v0,v0+VPB);bHead.fill(B.neural?head:-1,v0,v0+VPB);changed=true;
    if(B.neural&&age>=B.dur&&!B.landed){B.landed=true;addFx(B.to,B.c,t,{kind:1,pop:true,dur:.6,r0:9,r1:9,a:.9});}
    if(age<B.dur)B.landed=false;}
  if(changed){aPos.needsUpdate=aOther.needsUpdate=aCol.needsUpdate=aAl.needsUpdate=aHd.needsUpdate=true;}
  /* message bubbles */
  for(let b=0;b<BB;b++){const B=bubbles[b],s0=b*4;
    if(!B.on){if(rA[s0]!==0){rA.fill(0,s0,s0+4);}continue;}
    const f=(t-B.t0)/B.dur;
    if(f<0){rA.fill(0,s0,s0+4);continue;}
    if(f>=1){if(!B.arrived){B.arrived=true;if(B.mode!=='void')ping(B.to,B.c,t,B.mode==='self'?.85:1);}B.on=false;rA.fill(0,s0,s0+4);continue;}
    const camD=bp.set(P[B.from*3],P[B.from*3+1],P[B.from*3+2]).distanceTo(cpos),rad=.05*camD;
    for(let q=0;q<4;q++){const u=Math.max(0,f-q*.022),e=B.mode==='to'?ease(u):u,k=s0+q;
      let x,y,z;
      if(B.mode==='to'){const fx0=P[B.from*3],fy0=P[B.from*3+1],fz0=P[B.from*3+2],dx=P[B.to*3]-fx0,dy=P[B.to*3+1]-fy0,dz=P[B.to*3+2]-fz0,arc=Math.sin(Math.PI*e)*.06*Math.hypot(dx,dy,dz);
        x=fx0+dx*e+camUp.x*arc;y=fy0+dy*e+camUp.y*arc;z=fz0+dz*e+camUp.z*arc;}
      else if(B.mode==='self'){const a=2*Math.PI*u,ox=Math.sin(a)*rad,oy=(1-Math.cos(a))*rad*.9;
        x=P[B.from*3]+camRight.x*ox+camUp.x*oy;y=P[B.from*3+1]+camRight.y*ox+camUp.y*oy;z=P[B.from*3+2]+camRight.z*ox+camUp.z*oy;}
      else{const o=u*rad*2.2;x=P[B.from*3]+camUp.x*o+camRight.x*o*.35;y=P[B.from*3+1]+camUp.y*o+camRight.y*o*.35;z=P[B.from*3+2]+camUp.z*o+camRight.z*o*.35;}
      rPos[k*3]=x;rPos[k*3+1]=y;rPos[k*3+2]=z;rR[k]=[12,8,6,4.5][q];
      const fade=B.mode==='void'?Math.max(0,1-Math.max(0,f-.45)/.55):1;rA[k]=[1,.5,.3,.16][q]*fade*(u>0||q===0?1:0);
      for(let c=0;c<3;c++)rC[k*3+c]=B.c[c];}}
  /* timed rings and pings */
  for(let k=0;k<TS;k++){const r=fx[k],s=BB*4+k;if(!r.on){rA[s]=0;continue;}
    const f=(t-r.t0)/r.dur;if(f>1){r.on=false;rA[s]=0;continue;}if(f<0){rA[s]=0;continue;}
    rK[s]=r.kind;
    if(r.pop){const sc=f<.22?1.3*(f/.22):1.3-.3*Math.min(1,(f-.22)/.25);rR[s]=Math.max(.5,r.r0*sc);rA[s]=r.a*(f<.45?1:1-(f-.45)/.55);}
    else{const e=1-Math.pow(1-f,3);rR[s]=r.r0+(r.r1-r.r0)*e;rA[s]=r.a*(1-f);}
    for(let c=0;c<3;c++){rPos[s*3+c]=P[r.i*3+c];rC[s*3+c]=r.c[c];}}
  arPos.needsUpdate=arR.needsUpdate=arA.needsUpdate=arC.needsUpdate=arK.needsUpdate=true;}
/* ── bloom (cinema only): scene → bright-pass at half res → 9-tap blur, horizontal then vertical →
   added back at 0.9, clamped. Switches itself off for the rest of a run if frames stay slower than
   22 ms for 2 s (weak GPUs, phones). ── */
const renderer=R.three.renderer,quadCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1),quadScene=new THREE.Scene(),
  quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));quad.frustumCulled=false;quadScene.add(quad);
const VQ=`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const brightMat=new THREE.ShaderMaterial({uniforms:{tD:{value:null}},vertexShader:VQ,depthTest:false,depthWrite:false,
  fragmentShader:`uniform sampler2D tD;varying vec2 vUv;void main(){vec4 c=texture2D(tD,vUv);float l=dot(c.rgb,vec3(.2126,.7152,.0722));gl_FragColor=vec4(c.rgb*smoothstep(.6,.9,l),1.);}`});
const blurMat=new THREE.ShaderMaterial({uniforms:{tD:{value:null},uDir:{value:new THREE.Vector2()}},vertexShader:VQ,depthTest:false,depthWrite:false,
  fragmentShader:`uniform sampler2D tD;uniform vec2 uDir;varying vec2 vUv;void main(){
    float w[5];w[0]=.227027;w[1]=.1945946;w[2]=.1216216;w[3]=.054054;w[4]=.016216;vec3 c=texture2D(tD,vUv).rgb*w[0];
    for(int i=1;i<5;i++){c+=texture2D(tD,vUv+uDir*float(i)).rgb*w[i];c+=texture2D(tD,vUv-uDir*float(i)).rgb*w[i];}gl_FragColor=vec4(c,1.);}`});
const compMat=new THREE.ShaderMaterial({uniforms:{tS:{value:null},tB:{value:null}},vertexShader:VQ,depthTest:false,depthWrite:false,transparent:true,
  blending:THREE.NoBlending,
  fragmentShader:`uniform sampler2D tS,tB;varying vec2 vUv;void main(){vec4 s=texture2D(tS,vUv);vec3 b=texture2D(tB,vUv).rgb*.9;
    gl_FragColor=vec4(min(s.rgb+b,vec3(1.)),clamp(max(s.a,dot(b,vec3(.333))),0.,1.));}`});
let rtS=null,rtA=null,rtB=null,bloomOn=false,autoOff=false,lastFrame=0,ema=16,slowFor=0;
const sz=new THREE.Vector2();
function targets(){renderer.getDrawingBufferSize(sz);const w=sz.x,h=sz.y,hw=Math.max(1,w>>1),hh=Math.max(1,h>>1);
  if(!rtS){const o={depthBuffer:false};rtS=new THREE.WebGLRenderTarget(w,h,o);rtA=new THREE.WebGLRenderTarget(hw,hh,o);rtB=new THREE.WebGLRenderTarget(hw,hh,o);}
  else if(rtS.width!==w||rtS.height!==h){rtS.setSize(w,h);rtA.setSize(hw,hh);rtB.setSize(hw,hh);}}
function pass(mat,target){quad.material=mat;renderer.setRenderTarget(target);renderer.clear();renderer.render(quadScene,quadCam);}
function bloomRender(rnd,scn,cam){const now=performance.now();
  /* a gap longer than 200 ms is a hidden tab or a stall, not a slow GPU: it never counts toward switching bloom off */
  const gap=now-lastFrame;if(lastFrame&&gap<=200){ema+=(gap-ema)*.1;slowFor=ema>22?slowFor+gap/1000:0;}lastFrame=now;
  if(slowFor>=2){autoOff=true;setBloom(false);rnd.render(scn,cam);return;}
  targets();renderer.setRenderTarget(rtS);renderer.clear();renderer.render(scn,cam);
  brightMat.uniforms.tD.value=rtS.texture;pass(brightMat,rtA);
  for(let k=0;k<2;k++){blurMat.uniforms.tD.value=rtA.texture;blurMat.uniforms.uDir.value.set(1/rtA.width,0);pass(blurMat,rtB);
    blurMat.uniforms.tD.value=rtB.texture;blurMat.uniforms.uDir.value.set(0,1/rtA.height);pass(blurMat,rtA);}
  compMat.uniforms.tS.value=rtS.texture;compMat.uniforms.tB.value=rtA.texture;pass(compMat,null);}
function setBloom(on){if(on&&autoOff)return;bloomOn=!!on;lastFrame=0;slowFor=0;ema=16;R.setRenderHook(bloomOn?bloomRender:null);}
const bloomReset=()=>{autoOff=false;};
document.addEventListener('visibilitychange',()=>{lastFrame=0;});
const stats=()=>({live:bolts.reduce((n,b)=>n+(b.on?1:0),0)+bubbles.reduce((n,b)=>n+(b.on?1:0),0),pool:BN,bloom:autoOff?'auto-off':bloomOn,frameMs:+ema.toFixed(1)});

window.PLAY_FX={fire,ring,ripple,emit,clear,update,stats,setBloom,bloomReset};
})();
