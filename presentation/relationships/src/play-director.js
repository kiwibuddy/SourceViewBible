/* SourceView Relationships · Play mode director (pure: no DOM, no three.js)
   plan + spring: the anticipating camera (see below).
   gatherLayout: a compact, deterministic arrangement of one scope's cast ("Gather the cast").
   Exposes window.PLAY_DIRECTOR in the page and module.exports under Node (tests/). */
(function(root){
'use strict';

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

/* ── the anticipating camera ── */
/* A critically damped spring, solved exactly for each step: it eases in and out, never overshoots from rest,
   and keeps its velocity when the target moves, so a change of plan bends the path instead of jolting it. */
function spring(s,target,w,dt){const e=s.x-target,a=s.v+w*e,k=Math.exp(-w*dt);
  s.x=target+(e+a*dt)*k;s.v=(s.v-w*a*dt)*k;return s;}
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
/* How much one speech counts in the frame, by screen time: dt = seconds until it starts (> 0 upcoming);
   endedAgo = seconds since it finished (≤ 0 while it's still speaking). Upcoming speeches ramp in over
   `lead` and count fully for the last 0.6 s before they start; finished ones fade over `trail`. */
function leadWeight(dt,lead,trail,endedAgo,hold=.6){   /* full weight for the last `hold` s: the springs need that long to arrive */
  if(dt>0)return dt<=hold?1:1-smooth((dt-hold)/(lead-hold));
  if(endedAgo===undefined||endedAgo<=0)return 1;return 1-smooth(endedAgo/trail);}
/* Plan the shot at base time tb: the exchanges in the look-ahead window, weighted, give a centre (leaning
   toward what's coming), a distance (wide enough for each exchange in proportion to its weight, so a far
   jump eases the camera out before it happens and back in after), how big the coming jump is, and the
   pair of points to view side-on. spb = screen seconds per base second. pos: live star positions. */
function plan(D,idx,starts,tb,spb,pos,view,th,ph,o){const n=idx.length,minD=o.minDist||.5,maxD=o.maxDist||4,cap=o.maxSpeeches||160,crowd=o.crowd||Infinity,q=o.quantile||1;
  if(!n)return {center:[0,0,0],dist:maxD,jump:0,pair:null,k:-1};
  let lo=0,hi=n;while(lo<hi){const m=(lo+hi)>>1;if(starts[m]<=tb)lo=m+1;else hi=m;}const k=lo-1;
  /* in a fast run (whole Bible, testaments) look a set number of speeches ahead and behind, not a set time,
     so the frame follows the story under way instead of holding wide over everything */
  let lead=o.lead||1.8,trail=o.trail||1.2;
  if(Number.isFinite(crowd)){const ka=k+1+crowd,kb=k-Math.ceil(crowd*.6);
    if(ka<n)lead=Math.max(.05,Math.min(lead,(starts[ka]-tb)*spb));
    if(kb>=0)trail=Math.max(.05,Math.min(trail,(tb-starts[kb+1])*spb));}
  const hold=Math.min(.6,lead*.35),E=[];
  for(let i=k+1;i<n;i++){const dt=(starts[i]-tb)*spb;if(dt>lead)break;E.push({i,w:leadWeight(dt,lead,trail,undefined,hold),up:true,dt});}
  for(let i=Math.min(k,n-1);i>=0;i--){const ago=(tb-starts[i+1])*spb;if(ago>trail)break;E.push({i,w:leadWeight(-1,lead,trail,ago,hold),up:false});}
  let ent=E.filter(e=>e.w>1e-4);
  if(!ent.length)ent=[{i:Math.max(0,Math.min(n-1,k)),w:1,up:false}];
  if(ent.length>cap){const st=Math.ceil(ent.length/cap);ent=ent.filter((e,j)=>j%st===0||e.i===k);}
  const P=i=>[pos[i*3],pos[i*3+1],pos[i*3+2]];
  for(const e of ent){const s=D.spans[idx[e.i]],ids=[s[0],...s[1].filter(t=>t!==s[0])];e.pts=ids.map(P);
    e.c=[0,1,2].map(a=>e.pts.reduce((q,p)=>q+p[a],0)/e.pts.length);}
  let W=0;const c=[0,0,0];for(const e of ent){W+=e.w;for(let a=0;a<3;a++)c[a]+=e.c[a]*e.w;}for(let a=0;a<3;a++)c[a]/=W;
  /* wide enough for each exchange in proportion to its weight; with many in view (q < 1), the q-th of them, so
     one far-off speech doesn't hold the whole shot wide */
  const need=ent.map(e=>minD+e.w*(Math.max(minD,fitDistance(e.pts,c,th,ph,view))-minD)).sort((a,b)=>a-b);
  let dist=need.length>8&&q<1?need[Math.min(need.length-1,Math.floor(q*need.length))]:need[need.length-1];dist=Math.max(minD,dist);
  /* the speech under way and any starting within `hold` always fit in full, speaker and every listener, so a thread
     to a far-off voice is never cut off; the quantile only trims the speeches around them */
  const must=o.must===undefined?Math.min(lead*.6,1):o.must;let mustD=0;   /* about a second ahead (the zoom needs that long to get there), the next eight speeches at most: further off is the quantile's call */
  const mustN=o.mustN??8;
  for(const e of ent)if(e.i===k||(e.up&&e.dt<=must&&e.i<=k+mustN))mustD=Math.max(mustD,fitDistance(e.pts,c,th,ph,view));
  dist=Math.min(maxD,Math.max(dist,mustD));
  const cur=ent.find(e=>e.i===k)||ent.find(e=>!e.up)||ent[0];
  let jump=0,best=null;
  for(const e of ent)if(e.up){const j=e.w*Math.hypot(e.c[0]-cur.c[0],e.c[1]-cur.c[1],e.c[2]-cur.c[2]);if(j>jump){jump=j;best=e;}}
  const pair=best&&jump>.25?[cur.c,best.c]:cur.pts.length>1?[cur.pts[0],cur.pts[1]]:null;
  return {center:c,dist,jump,pair,k,mustD};}
/* Zoom that widens promptly and eases back gently: the held distance follows a rise straight away, and after it
   stays wide for `hold` s before relaxing toward the target at `rate` (a fraction of the gap per second). A run of
   quick exchanges to a far voice therefore keeps one wide shot instead of pumping in and out. */
function holdZoom(h,target,dt,hold=1.2,rate=.55){if(h.r===undefined||target>=h.r){h.r=target;h.t=0;return h.r;}
  h.t+=dt;if(h.t>hold)h.r+=(target-h.r)*(1-Math.exp(-rate*dt));return h.r;}

/* ── the home shot (book, story and other slower runs) ──
   The camera rests on the conversation under way and its neighbours: the last `back` and next `ahead` speeches, by
   count, so the shot doesn't change with speed. Its centre is the median of those speeches' own centres, so one far
   voice can't drag it, and its size follows how far apart speaker and listener typically are: a tight group gets a close
   shot, a spread-out one a wider shot. A voice beyond `reach` (a few typical spans from the centre) isn't part of the
   home shot; when the speech under way or one starting within `lead` s reaches it, that's a trip (far): the caller turns
   toward it, widens if it must, and comes home afterwards. */
const median=a=>{if(!a.length)return 0;const s=[...a].sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
function speechPoints(D,si,pos){const s=D.spans[si],ids=[s[0],...((s.length>8&&s[8])||[]),...s[1]].filter((v,i,a)=>v>=0&&a.indexOf(v)===i);
  return ids.map(i=>[pos[i*3],pos[i*3+1],pos[i*3+2]]);}
function homeShot(D,idx,starts,tb,spb,pos,view,th,ph,o){const n=idx.length,back=o.back??3,ahead=o.ahead??5,lead=o.lead??1,minD=o.minDist||.5,maxD=o.maxDist||4;
  if(!n)return null;
  let lo=0,hi=n;while(lo<hi){const m=(lo+hi)>>1;if(starts[m]<=tb)lo=m+1;else hi=m;}const k=Math.max(0,Math.min(n-1,lo-1));
  const win=[];for(let j=Math.max(0,k-back);j<=Math.min(n-1,k+ahead);j++){const pts=speechPoints(D,idx[j],pos);if(!pts.length)continue;
    win.push({j,pts,c:[0,1,2].map(a=>pts.reduce((q,p)=>q+p[a],0)/pts.length)});}
  if(!win.length)return null;
  /* the speech under way counts twice toward the centre */
  const cs=win.flatMap(w=>w.j===k?[w.c,w.c]:[w.c]),center=[0,1,2].map(a=>median(cs.map(c=>c[a])));
  /* typical speaker-to-listener distance */
  const gaps=win.map(w=>w.pts.length>1?Math.max(...w.pts.slice(1).map(p=>Math.hypot(p[0]-w.pts[0][0],p[1]-w.pts[0][1],p[2]-w.pts[0][2]))):0).filter(x=>x>0);
  const typ=median(gaps),reach=Math.max(o.minReach??.18,(o.reachK??2.5)*typ);
  const near=p=>Math.hypot(p[0]-center[0],p[1]-center[1],p[2]-center[2])<=reach;
  const core=win.flatMap(w=>w.pts.filter(near));
  const homeD=Math.min(maxD,Math.max(minD,core.length?fitDistance(core,center,th,ph,view):minD));
  /* a trip: the speech under way, or one starting within `lead` s, reaching past the home shot */
  let far=null;
  for(let j=k;j<n&&j<=k+ahead;j++){if(j>k&&(starts[j]-tb)*spb>lead)break;
    const pts=speechPoints(D,idx[j],pos),out=pts.filter(p=>!near(p));
    if(out.length){const d=p=>Math.hypot(p[0]-center[0],p[1]-center[1],p[2]-center[2]);
      far={j,pt:out.reduce((a,b)=>d(b)>d(a)?b:a),pts,ends:(starts[j+1]-tb)*spb};break;}}
  return {k,center,homeD,core,typ,reach,far};}
/* the azimuth that looks from the home centre out toward a far point (the far voice ends up off in the distance,
   beyond the group, instead of off to one side); stays within `limit` of the slow orbit th0 */
function lookToward(center,pt,cur,th0,limit=Math.PI/2){const dx=pt[0]-center[0],dz=pt[2]-center[2];if(Math.hypot(dx,dz)<1e-6)return cur;
  let th=Math.atan2(-dx,-dz);th+=Math.round((cur-th)/(2*Math.PI))*2*Math.PI;   /* the nearest turn of the circle */
  return Math.max(th0-limit,Math.min(th0+limit,th));}

const API={gatherLayout,broadsideTheta,fitDistance,spring,leadWeight,plan,holdZoom,homeShot,lookToward,speechPoints};
if(typeof module==='object'&&module.exports)module.exports=API;else root.PLAY_DIRECTOR=API;
})(typeof window!=='undefined'?window:globalThis);
