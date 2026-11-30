/* SourceView Relationships · Play mode director (pure: no DOM, no three.js)
   createDirector: frames whoever is talking, with hysteresis so the camera never twitches.
   gatherLayout: a compact, deterministic arrangement of one scope's cast ("Gather the cast").
   Exposes window.PLAY_DIRECTOR in the page and module.exports under Node (tests/). */
(function(root){
'use strict';

function createDirector(o){
  const half=Math.tan((o.fov||42)*Math.PI/360),margin=o.margin||1.35,minSpread=o.minSpread||.08,hold=o.hold??1.2,inner=o.inner||0.7,change=o.change||0.35;
  let cur=null,last=-Infinity;
  const maxR=()=>typeof o.maxR==='function'?o.maxR():o.maxR;
  function frame(points){let W=0;const c=[0,0,0];
    for(const q of points){W+=q.w;for(let a=0;a<3;a++)c[a]+=q.p[a]*q.w;}
    if(W<=0)return null;for(let a=0;a<3;a++)c[a]/=W;
    let v=0;for(const q of points){const dx=q.p[0]-c[0],dy=q.p[1]-c[1],dz=q.p[2]-c[2];v+=q.w*(dx*dx+dy*dy+dz*dz);}
    const spread=Math.max(minSpread,Math.sqrt(v/W));
    return {t:c,r:Math.min(maxR(),Math.max(o.minR,spread*margin/half))};}
  return {
    update(points,tNow,force){const need=frame(points);if(!need)return cur?{t:cur.t,r:cur.r,changed:false}:{t:[0,0,0],r:maxR(),changed:false};
      if(!cur){cur=need;last=tNow;return {t:cur.t,r:cur.r,changed:true};}
      let go=false;
      if(force)go=true;
      else if(tNow-last>=hold){const lim=inner*cur.r*half;
        for(const q of points){if(q.w<1)continue;const dx=q.p[0]-cur.t[0],dy=q.p[1]-cur.t[1],dz=q.p[2]-cur.t[2];
          if(dx*dx+dy*dy+dz*dz>lim*lim){go=true;break;}}
        if(!go&&Math.abs(need.r-cur.r)/cur.r>change)go=true;}
      if(go){cur=need;last=tNow;}
      return {t:cur.t,r:cur.r,changed:go};},
    reset(){cur=null;last=-Infinity;}};}

/* Gather: seed from the real positions shrunk toward the cast centroid (so God stays "above" if God was
   above), relax with repulsion plus springs along the cast's own threads, then centre on the real
   centroid and scale to a compact radius (never wider than the cast already is). Deterministic: no randomness. */
function gatherLayout(D,cast,edges,iters=400){const n=cast.length,L=new Float32Array(n*3);if(!n)return L;
  const c=[0,0,0];for(const i of cast)for(let a=0;a<3;a++)c[a]+=D.voices[i].p[a]/n;
  if(n===1){L.set(D.voices[cast[0]].p);return L;}
  const P=new Float64Array(n*3),slot=new Map();
  cast.forEach((i,k)=>{slot.set(i,k);for(let a=0;a<3;a++)P[k*3+a]=c[a]+0.35*(D.voices[i].p[a]-c[a]);});
  const springs=[];for(const e of edges){const p=D.pairs[e],x=slot.get(p.a),y=slot.get(p.b);if(x!==undefined&&y!==undefined&&x!==y)springs.push(x,y);}
  const F=new Float64Array(n*3),REST=0.12,KR=0.0006,KS=0.08;
  for(let it=0;it<iters;it++){F.fill(0);const cool=0.6*(1-it/iters)+0.05;
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){let dx=P[i*3]-P[j*3],dy=P[i*3+1]-P[j*3+1],dz=P[i*3+2]-P[j*3+2];
      const d2=dx*dx+dy*dy+dz*dz+1e-4,f=KR/d2/Math.sqrt(d2);dx*=f;dy*=f;dz*=f;
      F[i*3]+=dx;F[i*3+1]+=dy;F[i*3+2]+=dz;F[j*3]-=dx;F[j*3+1]-=dy;F[j*3+2]-=dz;}
    for(let s=0;s<springs.length;s+=2){const i=springs[s],j=springs[s+1];
      const dx=P[j*3]-P[i*3],dy=P[j*3+1]-P[i*3+1],dz=P[j*3+2]-P[i*3+2],d=Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-6,f=KS*(d-REST)/d;
      F[i*3]+=dx*f;F[i*3+1]+=dy*f;F[i*3+2]+=dz*f;F[j*3]-=dx*f;F[j*3+1]-=dy*f;F[j*3+2]-=dz*f;}
    for(let k=0;k<n*3;k++){const step=Math.max(-0.05,Math.min(0.05,F[k]));P[k]+=step*cool;}}
  const m=[0,0,0];for(let k=0;k<n;k++)for(let a=0;a<3;a++)m[a]+=P[k*3+a]/n;
  let max=0;for(let k=0;k<n;k++)max=Math.max(max,Math.hypot(P[k*3]-m[0],P[k*3+1]-m[1],P[k*3+2]-m[2]));
  /* compact radius, but never wider than 80% of how spread the cast already is: gathering only ever pulls in */
  let real=0;for(const i of cast)real=Math.max(real,Math.hypot(D.voices[i].p[0]-c[0],D.voices[i].p[1]-c[1],D.voices[i].p[2]-c[2]));
  const s=max>1e-9?Math.min(0.9,0.25+0.03*Math.sqrt(n),0.8*real)/max:1;
  for(let k=0;k<n;k++)for(let a=0;a<3;a++)L[k*3+a]=c[a]+(P[k*3+a]-m[a])*s;
  return L;}

/* Camera azimuth that sees the exchange a→b side-on (its horizontal direction across the screen),
   choosing the side nearest the current angle and turning at most 1.1 rad at a time. A near-vertical
   exchange has no side to prefer, so the angle stays. Matches scene.js: camera = t + r·(sinφ sinθ, cosφ, sinφ cosθ). */
function broadsideTheta(a,b,cur){const dx=b[0]-a[0],dz=b[2]-a[2],dy=b[1]-a[1],h=Math.hypot(dx,dz);
  if(h<1e-9||h<.05*Math.hypot(dx,dy,dz))return cur;
  const th0=Math.atan2(-dz,dx),k=Math.round((cur-th0)/Math.PI),th=th0+k*Math.PI,d=th-cur;
  return cur+Math.max(-1.1,Math.min(1.1,d));}
/* A slow push-in across a speech (8% closer by its end); none when speeches come 4 or more a second. */
function dolly(elapsed,dur,rate){if(rate>=4)return 1;const x=Math.max(0,Math.min(1,elapsed/Math.max(.001,dur)));return 1-.08*x*x*(3-2*x);}

/* The camera distance that keeps every point inside the safe part of the screen, for a camera orbiting the
   target t at angles (θ, φ) as scene.js places it (eye = t + d·(sinφ sinθ, cosφ, sinφ cosθ), looking at t,
   up = +y). view: W, H in px; (cx, cy) where t lands on screen; left/right/top/bottom: px kept clear
   (captions and controls below); fov: vertical field of view in degrees. */
function fitDistance(points,t,th,ph,v){
  const w=[Math.sin(ph)*Math.sin(th),Math.cos(ph),Math.sin(ph)*Math.cos(th)];
  let rx=w[2],rz=-w[0];const rl=Math.hypot(rx,rz)||1;rx/=rl;rz/=rl;                  /* right = normalize(up × w) */
  const u=[w[1]*rz,w[2]*rx-w[0]*rz,-w[1]*rx];                                        /* up = w × right */
  const f=(v.H/2)/Math.tan(v.fov*Math.PI/360);
  const R=Math.max(1,v.W-v.right-v.cx),L=Math.max(1,v.cx-v.left),T=Math.max(1,v.cy-v.top),Bm=Math.max(1,v.H-v.bottom-v.cy);
  let d=0;
  for(const p of points){const dx=p[0]-t[0],dy=p[1]-t[1],dz=p[2]-t[2];
    const x=dx*rx+dz*rz,y=dx*u[0]+dy*u[1]+dz*u[2],z=dx*w[0]+dy*w[1]+dz*w[2];
    d=Math.max(d,z+.05,z+(x>0?x*f/R:-x*f/L),z+(y>0?y*f/T:-y*f/Bm));}
  return d;}

const API={createDirector,gatherLayout,broadsideTheta,dolly,fitDistance};
if(typeof module==='object'&&module.exports)module.exports=API;else root.PLAY_DIRECTOR=API;
})(typeof window!=='undefined'?window:globalThis);
