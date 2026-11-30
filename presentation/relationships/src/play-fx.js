/* SourceView Relationships · Play mode effects: lightning bolts, shock rings, ripples, bloom.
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
  bSide=new Float32Array(BN*VPB),bEnd=new Float32Array(BN*VPB),bU=new Float32Array(BN*VPB),bA=new Float32Array(BN*VPB);
const idx=new Uint32Array(BN*SEG*6);
for(let b=0;b<BN;b++)for(let s=0;s<SEG;s++){const v=(b*SEG+s)*4,o=(b*SEG+s)*6;
  bSide[v]=-1;bSide[v+1]=1;bSide[v+2]=-1;bSide[v+3]=1;bEnd[v]=bEnd[v+1]=0;bEnd[v+2]=bEnd[v+3]=1;
  bU[v]=bU[v+1]=s/SEG;bU[v+2]=bU[v+3]=(s+1)/SEG;idx.set([v,v+1,v+2,v+2,v+1,v+3],o);}
const bg=new THREE.BufferGeometry();
const A=(arr,n)=>{const a=new THREE.BufferAttribute(arr,n);a.setUsage(THREE.DynamicDrawUsage);return a;};
const aPos=A(bPos,3),aOther=A(bOther,3),aCol=A(bCol,3),aAl=A(bA,1);
bg.setAttribute('position',aPos);bg.setAttribute('aOther',aOther);bg.setAttribute('aColor',aCol);bg.setAttribute('aAlpha',aAl);
bg.setAttribute('aSide',new THREE.BufferAttribute(bSide,1));bg.setAttribute('aEnd',new THREE.BufferAttribute(bEnd,1));bg.setAttribute('aU',new THREE.BufferAttribute(bU,1));
bg.setIndex(new THREE.BufferAttribute(idx,1));
const uRes={value:new THREE.Vector2(innerWidth,innerHeight)};addEventListener('resize',()=>uRes.value.set(innerWidth,innerHeight));
const boltMat=new THREE.ShaderMaterial({uniforms:{uPR:U.uPR,uRes,uW:{value:6}},side:THREE.DoubleSide,transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,
  vertexShader:`attribute vec3 aOther,aColor;attribute float aSide,aEnd,aU,aAlpha;uniform float uPR,uW;uniform vec2 uRes;varying float vS,vA;varying vec3 vC;
    void main(){vec4 a=projectionMatrix*modelViewMatrix*vec4(position,1.),b=projectionMatrix*modelViewMatrix*vec4(aOther,1.);
      vS=aSide;vC=aColor;vA=(a.w>0.&&b.w>0.)?aAlpha:0.;
      vec2 pa=a.xy/a.w*uRes*.5,pb=b.xy/b.w*uRes*.5,d=aEnd<.5?pb-pa:pa-pb;d=length(d)>1e-4?normalize(d):vec2(1.,0.);
      float taper=.35+.65*sin(3.14159*aU);a.xy+=vec2(-d.y,d.x)*aSide*uW*uPR*taper/(uRes*.5)*a.w;gl_Position=a;}`,
  fragmentShader:`varying float vS,vA;varying vec3 vC;
    void main(){float s=abs(vS),core=smoothstep(.32,0.,s),glow=pow(1.-s,2.);if(vA<=0.)discard;
      gl_FragColor=vec4(vC*glow*.95+vec3(1.)*core,vA*(glow*.55+core));}`});
const boltMesh=new THREE.Mesh(bg,boltMat);boltMesh.frustumCulled=false;boltMesh.renderOrder=5;scene.add(boltMesh);

/* ── rings: the charge ring at a speaker, and the ripple when nobody else is named ── */
const RN=96,rPos=new Float32Array(RN*3).fill(99),rR=new Float32Array(RN),rA=new Float32Array(RN),rC=new Float32Array(RN*3);
const rg=new THREE.BufferGeometry(),arPos=A(rPos,3),arR=A(rR,1),arA=A(rA,1),arC=A(rC,3);
rg.setAttribute('position',arPos);rg.setAttribute('aR',arR);rg.setAttribute('aA',arA);rg.setAttribute('aColor',arC);
const ringMat=new THREE.ShaderMaterial({uniforms:{uPR:U.uPR},transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,
  vertexShader:`attribute float aR,aA;attribute vec3 aColor;uniform float uPR;varying float vA;varying vec3 vC;
    void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=min(400.,aR*2.*uPR);vA=aA;vC=aColor;}`,
  fragmentShader:`varying float vA;varying vec3 vC;void main(){float r=length(gl_PointCoord-.5)*2.,ring=smoothstep(.14,0.,abs(r-.86));if(ring*vA<.002)discard;
    gl_FragColor=vec4(vC*ring+vec3(1.)*ring*.3,vA*ring);}`});
const ringPts=new THREE.Points(rg,ringMat);ringPts.frustumCulled=false;ringPts.renderOrder=6;scene.add(ringPts);

/* ── state ── */
const bolts=Array.from({length:BN},()=>({on:false,t0:0,life:.9,from:0,to:0,c:[1,1,1],seed:0}));
const rings=Array.from({length:RN},()=>({on:false,t0:0,i:0,dur:.35,r0:6,r1:40,a:.9,c:[1,1,1]}));
let seedN=1;
function slot(list){let best=-1,old=Infinity;for(let k=0;k<list.length;k++){if(!list[k].on)return k;if(list[k].t0<old){old=list[k].t0;best=k;}}return best;}
function addRing(i,c,t,dur,r0,r1,a){const r=rings[slot(rings)];Object.assign(r,{on:true,t0:t,i,dur,r0,r1,a,c});}
function ring(i,c,t){addRing(i,c,t,.35,6,40,.9);}
function ripple(i,c,t){for(let k=0;k<3;k++)addRing(i,c,t+k*.12,.9,10,90,.7);}
function fire(from,to,c,t,life){ring(from,c,t);
  for(const j of to){if(j===from)continue;const b=bolts[slot(bolts)];Object.assign(b,{on:true,t0:t,life:life||.9,from,to:j,c,seed:seedN++});}}
function clear(){bolts.forEach(b=>b.on=false);rings.forEach(r=>r.on=false);bA.fill(0);aAl.needsUpdate=true;rA.fill(0);arA.needsUpdate=true;}

/* ── per-frame: rebuild each live bolt's path from the stars' current positions ── */
const P=R.pos,pa=new THREE.Vector3(),pb=new THREE.Vector3(),d=new THREE.Vector3(),n1=new THREE.Vector3(),n2=new THREE.Vector3(),up=new THREE.Vector3(),pt=new Float32Array(PTS*3);
function boltAlpha(age,life){const sc=Math.min(1,life/.9),c0=.08*sc,c1=.22*sc;
  if(age<c0||age>life)return {a:0,jag:0,k:0};
  if(age<c1){const k=age<c0+(c1-c0)/3?0:age<c0+2*(c1-c0)/3?1:2;return {a:[1,.82,.95][k],jag:1,k};}
  const f=(age-c1)/Math.max(1e-3,life-c1);return {a:.85*(1-f)*(1-f),jag:Math.max(0,1-(age-c1)/(.1*sc)),k:2};}
function update(t){let changed=false;
  for(let b=0;b<BN;b++){const B=bolts[b],v0=b*VPB;
    if(!B.on){if(bA[v0]!==0){bA.fill(0,v0,v0+VPB);changed=true;}continue;}
    const st=boltAlpha(t-B.t0,B.life);if(t-B.t0>B.life){B.on=false;bA.fill(0,v0,v0+VPB);changed=true;continue;}
    pa.set(P[B.from*3],P[B.from*3+1],P[B.from*3+2]);pb.set(P[B.to*3],P[B.to*3+1],P[B.to*3+2]);d.subVectors(pb,pa);const len=d.length()||1e-6;
    up.set(0,1,0);if(Math.abs(d.y)>.9*len)up.set(1,0,0);n1.crossVectors(d,up).normalize();n2.crossVectors(d,n1).normalize();
    for(let j=0;j<PTS;j++){const u=j/SEG,taper=Math.sin(Math.PI*u),amp=.06*len*taper*st.jag,s=B.seed*31+st.k*7+j;
      const o1=(hash(s)*2-1)*amp,o2=(hash(s+.5)*2-1)*amp;
      for(let c=0;c<3;c++)pt[j*3+c]=pa.getComponent(c)+d.getComponent(c)*u+n1.getComponent(c)*o1+n2.getComponent(c)*o2;}
    for(let s=0;s<SEG;s++){const v=(v0+s*4)*3;
      for(let q=0;q<4;q++){const me=q<2?s:s+1,ot=q<2?s+1:s;for(let c=0;c<3;c++){bPos[v+q*3+c]=pt[me*3+c];bOther[v+q*3+c]=pt[ot*3+c];bCol[v+q*3+c]=B.c[c];}}}
    bA.fill(st.a,v0,v0+VPB);changed=true;}
  if(changed){aPos.needsUpdate=aOther.needsUpdate=aCol.needsUpdate=aAl.needsUpdate=true;}
  let rc=false;
  for(let k=0;k<RN;k++){const r=rings[k];if(!r.on){if(rA[k]!==0){rA[k]=0;rc=true;}continue;}
    const f=(t-r.t0)/r.dur;if(f>1){r.on=false;rA[k]=0;rc=true;continue;}
    if(f<0){rA[k]=0;rc=true;continue;}
    const e=1-Math.pow(1-f,3);rR[k]=r.r0+(r.r1-r.r0)*e;rA[k]=r.a*(1-f);for(let c=0;c<3;c++){rPos[k*3+c]=P[r.i*3+c];rC[k*3+c]=r.c[c];}rc=true;}
  if(rc){arPos.needsUpdate=arR.needsUpdate=arA.needsUpdate=arC.needsUpdate=true;}}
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
const stats=()=>({live:bolts.reduce((n,b)=>n+(b.on?1:0),0),pool:BN,bloom:autoOff?'auto-off':bloomOn,frameMs:+ema.toFixed(1)});

window.PLAY_FX={fire,ring,ripple,clear,update,stats,setBloom,bloomReset};
})();
