/* SourceView Relationships · Play mode director (pure: no DOM, no three.js)
   createDirector: frames whoever is talking, with hysteresis so the camera never twitches.
   gatherLayout: a compact, deterministic arrangement of one scope's cast ("Gather the cast").
   Exposes window.PLAY_DIRECTOR in the page and module.exports under Node (tests/). */
(function(root){
'use strict';

function createDirector(o){
  const half=Math.tan((o.fov||42)*Math.PI/360),margin=o.margin||1.35,hold=o.hold??1.2,inner=o.inner||0.7,change=o.change||0.35;
  let cur=null,last=-Infinity;
  const maxR=()=>typeof o.maxR==='function'?o.maxR():o.maxR;
  function frame(points){let W=0;const c=[0,0,0];
    for(const q of points){W+=q.w;for(let a=0;a<3;a++)c[a]+=q.p[a]*q.w;}
    if(W<=0)return null;for(let a=0;a<3;a++)c[a]/=W;
    let v=0;for(const q of points){const dx=q.p[0]-c[0],dy=q.p[1]-c[1],dz=q.p[2]-c[2];v+=q.w*(dx*dx+dy*dy+dz*dz);}
    const spread=Math.max(0.08,Math.sqrt(v/W));
    return {t:c,r:Math.min(maxR(),Math.max(o.minR,spread*margin/half))};}
  return {
    update(points,tNow){const need=frame(points);if(!need)return cur?{t:cur.t,r:cur.r,changed:false}:{t:[0,0,0],r:maxR(),changed:false};
      if(!cur){cur=need;last=tNow;return {t:cur.t,r:cur.r,changed:true};}
      let go=false;
      if(tNow-last>=hold){const lim=inner*cur.r*half;
        for(const q of points){if(q.w<1)continue;const dx=q.p[0]-cur.t[0],dy=q.p[1]-cur.t[1],dz=q.p[2]-cur.t[2];
          if(dx*dx+dy*dy+dz*dz>lim*lim){go=true;break;}}
        if(!go&&Math.abs(need.r-cur.r)/cur.r>change)go=true;}
      if(go){cur=need;last=tNow;}
      return {t:cur.t,r:cur.r,changed:go};},
    reset(){cur=null;last=-Infinity;}};}

const API={createDirector};
if(typeof module==='object'&&module.exports)module.exports=API;else root.PLAY_DIRECTOR=API;
})(typeof window!=='undefined'?window:globalThis);
