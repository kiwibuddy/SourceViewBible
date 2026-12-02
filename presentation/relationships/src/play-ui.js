/* SourceView Relationships · Play mode interface: cinema mode, the engine loop, transport, end card.
   Every speech in a scope fires in Bible order as lightning from speaker to listeners.
   Exposes window.REL_PLAY: start(scope, opts), exit(), active(), debug(). */
(function(){
'use strict';
const D=window.REL_DATA,R=window.REL_SCENE,C=window.PLAY_CORE,DR=window.PLAY_DIRECTOR,FX=window.PLAY_FX,UI=window.REL_UI;
if(!R||R.failed||!C||!DR||!FX||!UI)return;
const V=D.voices,B=D.books,$=s=>document.querySelector(s),body=document.body;
const ROLE_COL={god:'#FF5A45',lead:'#46D9A0',support:'#6BA9FF',narrator:'#AEBACB',listener:'#7E8C98'};
const SPH_COL=['#FF3A2E','#FF9700','#FECB01','#88C807','#25B8D7','#5A5AD3','#C44DF8'];
const rgb=h=>[1,3,5].map(k=>parseInt(h.slice(k,k+2),16)/255);
const fmt=n=>Math.round(n).toLocaleString('en-US');

/* settings (the cog edits these; every change applies live) */
const SET={names:'medium',music:'auto',style:'messages',cap:3,labels:'speaking',arr:'keep',colour:'voices',glow:'medium',camera:'auto',filters:'apply'};

let S=null;   // the current run
const active=()=>!!S;

function filterNow(){return SET.filters==='apply'?{okV:UI.okV,sph:UI.st.sph,books:UI.bookScope?UI.bookScope():null}:null;}
function countFor(scope){return C.scopeSpans(D,scope,filterNow()).length;}
/* whether a scope has anything to play at all (before filters): the one-speech letters and the Compiler don't */
const baseN=new Map();
function canPlay(scope){const k=JSON.stringify(scope);if(!baseN.has(k))baseN.set(k,C.scopeSpans(D,scope,null).length);return baseN.get(k)>0;}

/* ── start and exit ── */
function start(scope,opts={}){
  const idx=C.scopeSpans(D,scope,filterNow());if(!idx.length)return false;
  const prev=S?{labels:S.prevLabels,hash:S.prevHash,fs:S.fs}:{labels:R.getLabelsFn(),hash:location.hash,fs:false};
  if(S)teardown(false);
  const kind=C.scopeKind(scope,D),starts=C.baseStarts(D,idx),n=idx.length;
  S={scope,idx,n,kind,starts,factor:C.defaultFactor(starts[n],kind),cast:C.castOf(D,idx),mem:C.createMemory(D,idx),
    speed:Math.max(0,C.SPEEDS.indexOf(opts.speed||1)),k:0,cur:-1,tBase:0,t:0,phase:'intro',t0:-1,paused:!!opts.paused,
    cam:SET.camera,recent:[],scrubbing:false,fs:prev.fs,prevHash:prev.hash,prevLabels:prev.labels};
  if(opts.cap!==undefined)SET.cap=opts.cap;
  S.meanDur=starts[n]/n;
  const castMask=new Uint8Array(V.length);for(const i of S.cast)castMask[i]=1;S.castMask=castMask;
  UI.closePanel();
  body.classList.add('cinema');$('#cinema').setAttribute('aria-hidden','false');
  if(!opts.paused)enterFull();
  /* the cast waits faintly; everyone else nearly disappears; threads appear only as they fire */
  const nt=new Float32Array(V.length);for(let i=0;i<V.length;i++)nt[i]=castMask[i]?.22:.04;
  R.setFocus(-1);R.setSizeOverride(null);R.setNodeTargets(nt);R.setEdgeTargets(new Float32Array(D.pairs.length),true);R.setPulseEdges([]);
  R.setColourMode(SET.colour);FX.clear();FX.bloomReset();FX.setBloom(true);R.setDrift(false);cineInsets();camInit();
  R.labelsFor(labelList);R.setLabelExtras(false);S.seen=new Map();
  /* restart on the same speech: if it is in the new list it stays the current one; otherwise the next one fires next */
  if(opts.atSpan!==undefined){const j=C.seekSpan(idx,opts.atSpan);opts.at=idx[j]===opts.atSpan?j+1:j;}
  if(opts.at>0){const a=Math.min(n-1,opts.at);S.mem.scrubTo(a);S.k=a;S.cur=a-1;S.tBase=starts[a];}
  if(opts.restart)S.phase='play';
  R.onFrame(frame);R.onManualCamera(onManual);
  /* opening beat: frame the whole cast once, show the title card */
  $('#cine-title h2').textContent=C.scopeTitle(D,scope);
  /* the run's title stays at the top of the screen: what kind of run, then its name */
  const KIND={book:'Book',story:'Story',set:'Selection',voice:'Voice',pair:'Conversation',plan:'Reading plan'};
  $('#cine-head small').textContent=KIND[scope.t]||'Play the conversations';$('#cine-head b').textContent=C.scopeTitle(D,scope);
  $('#cine-title p').textContent=`${fmt(n)} conversation${n>1?'s':''} · ${fmt(S.cast.length)} voices · ${C.orderLabel(D,scope)}`;
  $('#cine-end').classList.remove('on');$('#cine-auto').classList.remove('on');
  /* the start card: the scope's title and size, with a big play button (picker, search, panels and links all open here) */
  const card=S.paused&&!opts.restart;$('#cine-start').classList.toggle('on',card);S.titleOn=null;S.noTitle=card;
  if(card){$('#cine-start h3').textContent=C.scopeTitle(D,scope);$('#cine-start p').textContent=`${fmt(n)} conversation${n>1?'s':''} · ${fmt(S.cast.length)} voices · ${C.orderLabel(D,scope)}`;}
  drawDensity();syncBar();showControls();
  if(window.PLAY_HOOKS)window.PLAY_HOOKS.forEach(h=>h.start&&h.start(S,opts));
  return true;}
function teardown(restore){if(!S)return;
  if(window.PLAY_HOOKS)window.PLAY_HOOKS.forEach(h=>h.stop&&h.stop(S,restore));
  R.onFrame(null);R.onManualCamera(null);FX.clear();FX.setBloom(false);R.setDrift(false);
  if(restore){R.setLabelExtras(true);R.setHeat(null,null);R.setColourMode('voices');if(!S.posHandled)R.setPositions(null);R.labelsFor(S.prevLabels);}
  S=null;}
function exit(opts={}){if(!S)return;const fired=S.mem.fired.slice(),wasFs=S.fs;
  teardown(true);
  body.classList.remove('cinema','idle');$('#cinema').setAttribute('aria-hidden','true');
  ['#cine-end','#cine-start','#cine-auto','#cine-title'].forEach(s=>$(s).classList.remove('on'));$('#cine-cogp').classList.remove('open');
  UI.apply(false);dispatchEvent(new Event('resize'));   /* hands the camera insets back to the explorer */
  if(opts.explore)UI.showCast(fired);else if(R.home)R.home();
  if(wasFs&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  if(window.PLAY_HOOKS)window.PLAY_HOOKS.forEach(h=>h.exit&&h.exit());}
function enterFull(){if(document.fullscreenElement)return;
  const el=document.documentElement;if(el.requestFullscreen)el.requestFullscreen().then(()=>{if(S)S.fs=true;}).catch(()=>{});}

/* ── the engine: one call per animation frame from the scene ── */
const pointOf=i=>[R.pos[i*3],R.pos[i*3+1],R.pos[i*3+2]];
/* the safe part of the screen: clear of the cog, the edges, and the captions and transport below. The scene
   shifts its picture up by half the bottom inset, so the camera's target lands in the middle of that area. */
/* the part of the screen the stars can use: below the run's title, above the transport bar. It used to keep 30–36% of the
   height clear for the caption, which left the picture sitting high with an empty band under it. Now it measures the bar
   and keeps only a strip for the caption: a little on wide screens, where the caption sits to the left, more on phones,
   where it runs the full width. */
let barTopCache=0;
function safeView(){const W=innerWidth,H=innerHeight,bar=document.getElementById('cine-bar');
  const r=bar&&bar.getBoundingClientRect();if(r&&r.height>0)barTopCache=H-r.top+(body.classList.contains('idle')?-12:0);
  const fromBar=barTopCache||Math.min(140,H*.16),narrow=W<760;
  const insB=Math.round(Math.min(H*(narrow?.3:.24),fromBar+(narrow?84:34)));
  const top=Math.max(64,H*(narrow?.08:.085));
  return {W,H,cx:W/2,cy:top/2+(H-insB)/2,left:W*(narrow?.04:.06),right:W*(narrow?.04:.06),top,bottom:insB+8,fov:42,insB};}
function cineInsets(){const v=safeView();R.setInsets(0,0,v.insB,v.top);}
addEventListener('resize',()=>{if(S)setTimeout(cineInsets,0);});
/* frame a set of points: the director's centre, and a distance that fits them all on screen */
function frameFor(points){const c=[0,1,2].map(a=>points.reduce((s,p)=>s+p[a],0)/points.length),th=S&&S.cs?S.cs.th.x:R.getOrbit().th,ph=S&&S.cs?S.cs.ph.x:1.28;   /* the angle actually on screen */
  return {t:c,r:Math.max(.5,Math.min(R.HOME_R()*1.3,DR.fitDistance(points,c,th,ph,safeView())))};}
function colourOf(si){const s=D.spans[si];
  if(SET.colour==='spheres'){const j=C.speechSphere(D,si);return rgb(j<0?'#AEBACB':SPH_COL[j]);}
  if(SET.colour==='heat')return [1,.97,.9];
  return rgb(ROLE_COL[V[s[0]].r]||ROLE_COL.support);}
function fireAt(k,t){const si=S.idx[k],h=S.mem.fire(k),c=colourOf(si),rate=S.factor*C.SPEEDS[S.speed]/S.meanDur,life=rate>60?.3:.9;
  const s=D.spans[si],kind=h.ripple?(s[1].includes(s[0])?'self':'void'):'to';
  if(h.from>=0)FX.emit(SET.style,h.from,h.to,c,t,life,kind);
  for(const f of h.co||[])if(h.to.length)FX.emit(SET.style,f,h.to,c,t,life,'to');   /* "Moses and Aaron said": both speak */
  S.cur=k;S.recent.push({k,t});S.lastFireT=t;
  /* names hold steady: note when each voice in this speech last took part */
  for(const i of [...C.speakers(D,si),...C.others(D,si)]){if(i<0)continue;const e=S.seen.get(i);if(e){e.last=t;e.count=(e.count||1)+1;}else S.seen.set(i,{first:t,last:t,count:1});}
  if(window.PLAY_HOOKS)window.PLAY_HOOKS.forEach(x=>x.fire&&x.fire(S,k,t));}
function frame(dt,t){if(!S)return;S.t=t;FX.update(t);
  if(S.t0<0)S.t0=t;
  if(S.phase==='intro'){if(S.paused)S.t0=t-1;const a=t-S.t0;  /* a paused opening (from a link) holds on the title card */if(a>=2.5&&!S.paused)S.phase='play';}
  {const a=t-S.t0,on=S.phase==='intro'&&!S.noTitle&&a>.4&&a<2.1;if(on!==S.titleOn){S.titleOn=on;$('#cine-title').classList.toggle('on',on);}}
  if(S.phase==='play'&&!S.paused&&!S.scrubbing){S.tBase+=dt*S.factor*C.SPEEDS[S.speed];
    while(S.k<S.n&&S.starts[S.k]<=S.tBase)fireAt(S.k++,t);
    if(S.k>=S.n&&S.tBase>=S.starts[S.n])end();}
  S.mem.step(dt,C.AFTERGLOW[SET.glow],S.paused||S.phase==='end',t);R.setHeat(S.mem.nodeHeat,S.mem.edgeHeat);
  while(S.recent.length&&t-S.recent[0].t>3)S.recent.shift();
  if(S.cam==='auto')drive(dt,t);
  syncBar();
  if(window.PLAY_HOOKS)window.PLAY_HOOKS.forEach(h=>h.frame&&h.frame(S,dt,t));}
/* ── the camera: it plans ahead from the speeches it knows are coming (DR.plan) and moves on critically
   damped springs, so it eases into every move, leans toward a far jump before it happens (easing out and
   tilting up to see across), then settles back in. No snaps, no per-speech pumping. ── */
function camInit(){if(S){S.zh=null;S.trip=null;S.rS=null;S.cS=null;}const c=R.camState();S.cs={t:c.t.map(x=>({x,v:0})),r:{x:c.r,v:0},th:{x:c.th,v:0},ph:{x:c.ph,v:0}};S.thT=c.th;S.thA=c.th;S.phT=1.28;S.pairKey='';}
function drive(dt,t){if(!S.cs)camInit();const cs=S.cs,spb=1/(S.factor*C.SPEEDS[S.speed]);let tgt;
  /* speeches per screen second: past ~20 (whole Bible, testaments) each lasts a blink, so the frame follows the story
     under way; slower runs rest on a home shot sized to the conversations and take short trips out to far voices */
  const rate=S.n/Math.max(1e-6,S.starts[S.n]*spb),fast=S.fastCam=rate>20;
  S.thT+=.045*dt;S.thA=(S.thA??S.thT)+.045*dt;   /* a slow, steady orbit keeps the depth alive; thA is where that orbit alone would be */
  /* gathered or not, the camera follows the conversations; only the opening and the end frame the whole cast */
  if(S.phase==='intro'||S.phase==='end'){
    const pts=S.phase==='end'?V.map((v,i)=>i).filter(i=>S.mem.fired[i]).map(pointOf):[...S.cast].map(pointOf);
    tgt=frameFor(pts.length?pts:[...S.cast].map(pointOf));S.phT=1.25;}
  else if(fast){const p=DR.plan(D,S.idx,S.starts,S.tBase,spb,R.pos,safeView(),cs.th.x,cs.ph.x,{lead:1.8,trail:1.2,minDist:.5,maxDist:R.HOME_R()*1.3,crowd:14,quantile:.85,mustN:2});
    /* whole Bible, testaments: 20+ speeches a second, so the frame follows the story under way */
    tgt={t:p.center,r:p.dist};
    const key=p.k+'|'+(p.jump>.25?1:0);
    if(p.pair&&key!==S.pairKey&&t-(S.turnT||-9)>2.5){S.pairKey=key;S.turnT=t;const b=DR.broadsideTheta(p.pair[0],p.pair[1],S.thT);S.thT+=(b-S.thT)*.5;}
    S.phT=1.28+.1*Math.sin(t*.09)-.28*Math.min(1,p.jump/.8);}
  else{/* books, stories, plans, voices: rest on the home shot; take short trips out to far voices */
    const v=safeView(),maxD=R.HOME_R()*1.3,h=DR.homeShot(D,S.idx,S.starts,S.tBase,spb,R.pos,v,cs.th.x,cs.ph.x,{back:3,ahead:5,lead:1.6,minDist:.5,maxDist:maxD});
    if(!h){tgt={t:cs.t.map(s=>s.x),r:cs.r.x};}
    else{
      /* a trip starts a second before a far voice's speech and lasts until 1.5 s after it ends */
      if(h.far){const until=t+Math.max(0,h.far.ends)+1.5;
        if(!S.trip||S.trip.j!==h.far.j){S.trip={j:h.far.j,pt:h.far.pt,pts:h.far.pts,until,t0:t};
          /* turn first: look from the group out toward the far voice, so it sits off in the distance */
          const want=DR.lookToward(h.center,h.far.pt,S.thT,S.thA);S.thT+=Math.max(-.7,Math.min(.7,want-S.thT));}   /* at most ~40° per trip */
        else S.trip.until=Math.max(S.trip.until,until);}
      const trip=S.trip&&t<S.trip.until?S.trip:null;if(!trip)S.trip=null;
      /* the speech under way always fits in full, home or away */
      const curPts=DR.speechPoints(D,S.idx[h.k],R.pos);
      if(trip){const c=h.center.map((x,a)=>x+(trip.pt[a]-x)*.2);   /* lean a little toward the far voice */
        /* sized for where the camera is and where it's turning to, so nothing slips out mid-turn */
        const all=[...h.core,...trip.pts,...curPts],need=Math.max(DR.fitDistance(all,c,cs.th.x,cs.ph.x,v),DR.fitDistance(all,c,S.thT,cs.ph.x,v),DR.fitDistance([...trip.pts,...curPts],cs.t.map(s=>s.x),cs.th.x,cs.ph.x,v));
        tgt={t:c,r:Math.min(maxD,Math.max(h.homeD,1.1*need))};}
      else{const now=cs.t.map(s=>s.x);   /* sized from where the shot is centred now and where it's heading, at both angles */
        const fitBoth=pts=>pts.length?Math.max(DR.fitDistance(pts,h.center,cs.th.x,cs.ph.x,v),DR.fitDistance(pts,h.center,S.thT,cs.ph.x,v),DR.fitDistance(pts,now,cs.th.x,cs.ph.x,v)):0;
        tgt={t:h.center,r:Math.min(maxD,Math.max(h.homeD,1.05*fitBoth(curPts),fitBoth(h.core)))};
        /* at home: now and then turn to see the exchange under way side-on */
        const cur=curPts;
        if(cur.length>1&&h.k!==S.pairK&&t-(S.turnT||-9)>2.5){S.pairK=h.k;S.turnT=t;const b=DR.broadsideTheta(cur[0],cur[1],S.thT);S.thT+=(b-S.thT)*.5;}}
      S.phT=1.28+.1*Math.sin(t*.09)-(trip?.12:0);}}
  S.thT=Math.max(S.thA-Math.PI/2,Math.min(S.thA+Math.PI/2,S.thT));   /* never more than half a turn either side of the slow orbit */
  if(S.phase==='play')tgt={t:tgt.t,r:tgt.r*.95};   /* a touch closer than a snug fit */
  /* smooth the zoom target itself before the camera follows: up within a quarter second, down over about a second and a
     half, so a run of small changes reads as one steady move instead of a flutter */
  if(!S.fastCam&&S.phase==='play'){if(S.rS===undefined||S.rS===null)S.rS=tgt.r;
    S.rS+=(tgt.r-S.rS)*(1-Math.exp(-dt/(tgt.r>S.rS?.2:1.5)));
    /* the centre too: the home shot's median can hop from speech to speech, so glide it over about half a second */
    if(!S.cS)S.cS=tgt.t.slice();const kc=1-Math.exp(-dt/.5);for(let a=0;a<3;a++)S.cS[a]+=(tgt.t[a]-S.cS[a])*kc;
    tgt={t:S.cS.slice(),r:S.rS};}else{S.rS=null;S.cS=null;}
  for(let a=0;a<3;a++)DR.spring(cs.t[a],tgt.t[a],1.6,dt);
  DR.spring(cs.r,tgt.r,S.fastCam?1.4:tgt.r>cs.r.x?2.4:.9,dt);   /* out promptly for a trip, home softly (about 2 s) */DR.spring(cs.th,S.thT,.8,dt);DR.spring(cs.ph,S.phT,1,dt);
  R.driveCamera(cs.t.map(s=>s.x),cs.r.x,cs.th.x,cs.ph.x);}
function end(){S.phase='end';
  const ttl=C.scopeTitle(D,S.scope),eh=$('#cine-end h3');eh.textContent=`${ttl}: ${fmt(S.n)} conversation${S.n>1?'s':''}, ${fmt(S.cast.length)} voices`;eh.classList.toggle('long',ttl.length>22);$('#cine-end p').textContent=C.orderLabel(D,S.scope);
  $('#cine-end').classList.add('on');showControls();}

/* ── transport ── */
function setPaused(p){if(!S)return;S.paused=p;$('#cine-start').classList.remove('on');
  if(window.PLAY_HOOKS)window.PLAY_HOOKS.forEach(h=>h.pause&&h.pause(S,p));
  if(!p){if(S.phase==='end'){replay();return;}if(S.cam==='free'&&SET.camera==='auto'){S.cam='auto';camInit();$('#cine-auto').classList.remove('on');}enterFull();}
  showControls();}
function step(d){if(!S)return;const k=Math.max(0,Math.min(S.n-1,(S.cur<0?-1:S.cur)+d));if(k===S.cur&&S.cur>=0)return;
  S.phase='play';$('#cine-end').classList.remove('on');S.mem.scrubTo(k);S.recent=[];fireAt(k,S.t);S.k=k+1;S.tBase=S.starts[k];showControls();}
function speed(d){if(!S)return;S.speed=Math.max(0,Math.min(C.SPEEDS.length-1,S.speed+d));showControls();}
function scrubTo(k){S.mem.scrubTo(k);S.k=k;S.cur=k-1;S.tBase=S.starts[k];S.recent=[];S.seen.clear();FX.clear();if(S.phase!=='play'){S.phase='play';$('#cine-end').classList.remove('on');}}
function replay(){const sc=S.scope;start(sc,{speed:C.SPEEDS[S.speed]});}
function syncBar(){if(!S)return;const n=S.n,k=Math.max(0,S.cur);
  $('#cb-play').textContent=S.paused||S.phase==='end'?'▶':'❚❚';$('#cb-speed').textContent=(C.SPEEDS[S.speed]===.5?'½':C.SPEEDS[S.speed])+'×';
  const key=S.cur+'|'+S.phase;if(key!==S.barKey){S.barKey=key;
    $('#cb-now').textContent=S.cur>=0?(()=>{const c=C.caption(D,S.idx[S.cur],2);return `${c.ref} · ${c.who}`;})():`${C.scopeTitle(D,S.scope)} · ${C.orderLabel(D,S.scope)}`;}
  const fr=n>0?Math.min(1,S.tBase/S.starts[n]):0;$('#cb-head').style.left=(fr*100).toFixed(3)+'%';}
/* the play bar follows the Colour setting. Bins are by time along the run, matching where you scrub to.
   Voices: height = words spoken, coloured by whoever speaks most there. Spheres: height = conversations, coloured by
   the most-tagged sphere. Heat: height and colour = how many conversations crowd into that stretch. */
const heatCol=x=>{x=Math.max(0,Math.min(1,x));const st=[[.35,[90,20,30]],[.6,[230,70,40]],[.85,[255,170,60]],[1,[255,240,200]]];let a=[0,[40,10,30]];
  for(const b of st){if(x<=b[0]){const f=(x-a[0])/(b[0]-a[0]);return `rgb(${a[1].map((c,i)=>Math.round(c+(b[1][i]-c)*f)).join(',')})`;}a=b;}return 'rgb(255,240,200)';};
function drawDensity(){const cv=$('#cb-density'),r=cv.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1);
  cv.width=Math.max(1,Math.round(r.width*dpr));cv.height=Math.max(1,Math.round(r.height*dpr));
  const g=cv.getContext('2d'),bins=Math.max(24,Math.min(160,Math.round(r.width/6))),T=S.starts[S.n]||1,mode=SET.colour;
  const cnt=new Float64Array(bins),words=new Float64Array(bins),sph=Array.from({length:bins},()=>new Float64Array(7)),who=Array.from({length:bins},()=>new Map());
  for(let k=0;k<S.n;k++){const b=Math.min(bins-1,Math.floor(S.starts[k]/T*bins)),s=D.spans[S.idx[k]];cnt[b]++;words[b]+=s[4];
    if(s[7])for(let j=0;j<7;j++)sph[b][j]+=s[7][j];if(s[0]>=0)who[b].set(s[0],(who[b].get(s[0])||0)+s[4]);}
  const val=mode==='voices'?words:cnt;let mx=1;for(const x of val)if(x>mx)mx=x;
  g.clearRect(0,0,cv.width,cv.height);const bw=cv.width/bins,h=cv.height-12*dpr;g.globalAlpha=.85;
  for(let b=0;b<bins;b++){if(!cnt[b])continue;const f=val[b]/mx,bh=Math.max(2*dpr,Math.sqrt(f)*h);
    if(mode==='voices'){let top=-1,tw=-1;for(const [v,w] of who[b])if(w>tw){tw=w;top=v;}g.fillStyle=top>=0?(ROLE_COL[V[top].r]||ROLE_COL.support):'#AEBACB';}
    else if(mode==='heat')g.fillStyle=heatCol(f);
    else{const j=window.SPHERES_LOGIC.main(D,sph[b]);g.fillStyle=j>=0?SPH_COL[j]:'#AEBACB';}
    g.fillRect(b*bw+.5*dpr,h-bh,Math.max(1,bw-1*dpr),bh);}
  g.globalAlpha=1;
  const tk=C.ticks(D,S.idx),every=Math.max(1,Math.ceil(tk.length/Math.max(1,r.width/70)));
  $('#cb-ticks').innerHTML=tk.filter((x,j)=>j%every===0).map(x=>`<span style="left:${(100*S.starts[x.k]/S.starts[S.n]).toFixed(2)}%">${x.label}</span>`).join('');}
addEventListener('resize',()=>{if(S)drawDensity();});
(()=>{const tr=$('#cb-track');let drag=false;
  const at=e=>{const r=tr.getBoundingClientRect(),fr=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),tb=fr*S.starts[S.n];
    let lo=0,hi=S.n;while(lo<hi){const m=(lo+hi)>>1;if(S.starts[m]<tb)lo=m+1;else hi=m;}return Math.min(S.n-1,lo);};
  tr.addEventListener('pointerdown',e=>{if(!S)return;drag=true;S.scrubbing=true;tr.setPointerCapture(e.pointerId);scrubTo(at(e));});
  tr.addEventListener('pointermove',e=>{if(drag&&S)scrubTo(at(e));});
  const up=()=>{if(!drag)return;drag=false;if(S)S.scrubbing=false;};tr.addEventListener('pointerup',up);tr.addEventListener('pointercancel',up);})();
$('#cb-play').onclick=()=>setPaused(!(S&&S.paused)&&S.phase!=='end');
$('#cb-prev').onclick=()=>step(-1);$('#cb-next').onclick=()=>step(1);
$('#cb-speed').onclick=()=>{if(S){S.speed=(S.speed+1)%C.SPEEDS.length;showControls();}};
$('#cb-exit').onclick=()=>exit();
$('#cine-big').onclick=()=>setPaused(false);
$('#cine-auto').onclick=()=>{if(!S)return;S.cam='auto';camInit();$('#cine-auto').classList.remove('on');};
/* Share: a link to this run with every setting and the current filters; it opens on the start card */
function shareLink(){const set={style:SET.style,colour:SET.colour,music:SET.music,names:SET.names,labels:SET.labels,glow:SET.glow},
  fq=UI.filterQuery?UI.filterQuery():'';
  return location.origin+location.pathname+'#'+C.playHash(D,S.scope,{s:C.SPEEDS[S.speed],g:S.gathered?1:0,cap:SET.cap,set})+(fq?'&'+fq:'');}
async function share(btn){const url=shareLink(),title=`${C.scopeTitle(D,S.scope)} · SourceView Relationships`;
  try{if(navigator.share&&matchMedia('(pointer:coarse)').matches){await navigator.share({title,url});return;}}catch(e){if(e&&e.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(url);btn.textContent='Link copied ✓';}catch(e){prompt('Copy this link',url);}
  setTimeout(()=>{btn.textContent='Share';},2200);}
$('#cine-end').addEventListener('click',e=>{const b=e.target.closest('[data-end]');if(!b||!S)return;const a=b.dataset.end;
  if(a==='share'){share(b);return;}
  if(a==='again')replay();else if(a==='explore')exit({explore:true});else{exit();if(window.REL_PLAY.openPicker)window.REL_PLAY.openPicker();}});

/* the presenter takes the camera by dragging, pinching or scrolling */
function onManual(){if(!S)return;S.manualT=performance.now();if(S.cam==='free')return;S.cam='free';$('#cine-auto').classList.add('on');showControls();}
/* a drag or scroll takes the camera for a look around; after 8 s untouched while playing, auto takes it back, so a stray
   trackpad scroll can't leave the run unframed. Choosing Free in the settings keeps it free. */
setInterval(()=>{if(S&&S.cam==='free'&&SET.camera==='auto'&&!S.paused&&S.manualT&&performance.now()-S.manualT>8000){S.cam='auto';camInit();$('#cine-auto').classList.remove('on');}},1000);

/* ── controls show on any input and hide after 2.5 s while playing ── */
let idleT=0;
function showControls(){if(!S)return;body.classList.remove('idle');clearTimeout(idleT);
  idleT=setTimeout(()=>{if(S&&!S.paused&&S.phase!=='end'&&!$('#cine-cogp').classList.contains('open'))body.classList.add('idle');},2500);}
['pointermove','pointerdown','wheel'].forEach(ev=>addEventListener(ev,()=>{if(S)showControls();},{passive:true}));

/* ── keys (ui.js steps aside while Play is active) ── */
document.addEventListener('keydown',e=>{if(!S)return;showControls();
  if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&e.key!=='Escape')return;
  const k=e.key;let used=true;
  if(k===' '||k==='Spacebar')setPaused(!S.paused&&S.phase!=='end');
  else if(k==='Enter'&&$('#cine-start').classList.contains('on'))setPaused(false);
  else if(k==='ArrowLeft'||k==='PageUp')step(-1);
  else if(k==='ArrowRight'||k==='PageDown')step(1);
  else if(k==='ArrowUp')speed(1);else if(k==='ArrowDown')speed(-1);
  else if(k==='Escape'){if(cogp.classList.contains('open'))toggleCog(false);else if(S.paused||S.phase==='end')exit();else setPaused(true);}
  else used=false;
  if(window.PLAY_HOOKS)window.PLAY_HOOKS.forEach(h=>{if(!used&&h.key&&h.key(e,S))used=true;});
  if(used)e.preventDefault();});

/* leaving full screen from the browser, or hiding the tab, pauses */
document.addEventListener('fullscreenchange',()=>{if(S&&!document.fullscreenElement){S.fs=false;setPaused(true);}});
document.addEventListener('visibilitychange',()=>{if(S&&document.hidden)setPaused(true);});

/* star labels: whoever is speaking now, flashing on with the strike and fading with the heat */
function labelList(){if(!S||SET.labels==='off')return [];
  if(SET.labels==='cast')return [...S.cast].sort((a,b)=>V[b].w-V[a].w).slice(0,24).map(i=>({i,op:1}));
  const hold=C.NAME_HOLD[SET.names]||4;
  for(const [i,e] of S.seen)if(S.t-e.last>hold+1)S.seen.delete(i);   /* forget names long gone */
  return C.labelsFrom(S.seen,S.t,hold,10);}

/* ── ways in: the scope picker, the ▶ Play button, P, search, panel links, #play= links ── */
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const STORIES=D.stories||[],hasStories=STORIES.length>0;
const PLANS=D.plans||[];
const pp=$('#play-picker');let ppTab='book',ppMulti=false;const ppSel=new Set();   /* "Select several": keys b:<book> and s:<story> */
const NOMATCH='No conversations match your filters';
function scopeBtn(scope,label,big,note){if(!big&&!canPlay(scope))return '';const n=countFor(scope),dis=n?'':` disabled title="${NOMATCH}"`;
  const key=scope.t==='book'?'b:'+scope.b:scope.t==='story'?'s:'+scope.s:'',sel=ppMulti&&key&&ppSel.has(key)?' sel':'';
  return `<button class="${big?'':'pp-row'}${sel}" data-ps='${JSON.stringify(scope)}'${key?` data-key="${key}"`:''}${dis}>${label}<small>${note?note+' · ':''}${n?fmt(n)+' conversation'+(n>1?'s':''):NOMATCH}</small></button>`;}
function selScope(){const b=[],s=[];for(const k of ppSel){const [t,v]=k.split(':');(t==='b'?b:s).push(+v);}return C.normSet(b,s);}
function renderSel(){const bar=$('#pp-selbar'),n=ppSel.size;bar.classList.toggle('on',ppMulti);
  $('#pp-multi').classList.toggle('on',ppMulti);$('#pp-multi').setAttribute('aria-pressed',ppMulti);
  if(!ppMulti)return;const c=n?countFor(selScope()):0;
  bar.querySelector('span').textContent=n?`${n} selected · ${fmt(c)} conversation${c===1?'':'s'}`:'Pick books and stories to play together';
  bar.querySelector('[data-selplay]').disabled=!c;bar.querySelector('[data-selclear]').disabled=!n;}
function renderPicker(){
  pp.querySelector('.pp-big').innerHTML=scopeBtn({t:'all'},'Whole Bible',1)+scopeBtn({t:'ot'},'Old Testament',1)+scopeBtn({t:'nt'},'New Testament',1);
  pp.querySelector('[data-tab="story"]').style.display=hasStories?'':'none';pp.querySelector('[data-tab="plan"]').style.display=PLANS.length?'':'none';
  if(!hasStories&&ppTab!=='book')ppTab='book';
  $('#pp-q').placeholder=ppTab==='plan'?'Search reading plans':'Search books and stories';
  pp.querySelectorAll('.pp-tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===ppTab));
  const q=norm($('#pp-q').value);let html='';
  if(ppTab==='book'){const rows=B.map((b,i)=>({b,i})).filter(x=>!q||norm(x.b.n).includes(q));
    html=rows.length?`<div class="pp-grid">${rows.map(x=>scopeBtn({t:'book',b:x.i},x.b.n)).join('')}</div>`:'';}
  else if(ppTab==='plan'){for(const k of ['plan','challenge']){const rows=PLANS.map((x,i)=>({x,i})).filter(r=>r.x.k===k&&canPlay({t:'plan',p:r.i})&&(!q||norm(r.x.t).includes(q)||norm(r.x.d).includes(q)));
      if(rows.length)html+=`<div class="pp-grp">${k==='plan'?'Reading plans':'Challenges'}</div><div class="pp-grid">${rows.map(r=>scopeBtn({t:'plan',p:r.i},r.x.t,0,r.x.d)).join('')}</div>`;}}
  else{let last=-1;const rows=STORIES.map((s,i)=>({s,i})).filter(x=>x.s.n>0&&canPlay({t:'story',s:x.i})&&(!q||norm(x.s.t).includes(q)||norm(B[x.s.b].n).includes(q)));
    for(const x of rows){if(x.s.b!==last){if(last>=0)html+='</div>';html+=`<div class="pp-grp">${B[x.s.b].n}</div><div class="pp-grid">`;last=x.s.b;}html+=scopeBtn({t:'story',s:x.i},x.s.t);}
    if(last>=0)html+='</div>';}
  $('#pp-list').innerHTML=html||'<div class="pp-grp">Nothing matches.</div>';renderSel();
  const f=UI.st,filtered=SET.filters==='apply'&&UI.okV.some(x=>!x);
  $('#pp-note').textContent=filtered||(f.sph&&f.sph.size)?'Counts follow your current filters. Reset filters to play everything.':'';}
function openPicker(){if(S)return;renderPicker();pp.classList.add('open');setTimeout(()=>$('#pp-q').focus({preventScroll:true}),60);}
function closePicker(){pp.classList.remove('open');}
pp.addEventListener('click',e=>{if(e.target.closest('[data-ppclose]')){closePicker();return;}
  const tab=e.target.closest('[data-tab]');if(tab){ppTab=tab.dataset.tab;renderPicker();return;}
  if(e.target.closest('#pp-multi')){ppMulti=!ppMulti;renderPicker();return;}
  if(e.target.closest('[data-selclear]')){ppSel.clear();renderPicker();return;}
  if(e.target.closest('[data-selplay]')){const sc=selScope();if(!countFor(sc))return;closePicker();ppSel.clear();start(sc,{paused:true});return;}
  const b=e.target.closest('[data-ps]');if(!b||b.disabled)return;
  /* in "Select several", books and stories toggle; plans and the big three still play straight away */
  if(ppMulti&&b.dataset.key){const k=b.dataset.key;ppSel.has(k)?ppSel.delete(k):ppSel.add(k);b.classList.toggle('sel',ppSel.has(k));renderSel();return;}
  closePicker();start(JSON.parse(b.dataset.ps),{paused:true});});
$('#pp-q').addEventListener('input',renderPicker);
$('#pp-q').addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();closePicker();}
  if(e.key==='Enter'){const b=pp.querySelector('[data-ps]:not([disabled]).pp-row');if(b)b.click();}});
document.addEventListener('keydown',e=>{if(S)return;
  if(pp.classList.contains('open')){if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();closePicker();}return;}
  if((e.key==='p'||e.key==='P')&&!e.metaKey&&!e.ctrlKey&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&!document.querySelector('#verse.open,#video.open')){e.preventDefault();openPicker();}},true);
$('#btn-play').onclick=openPicker;
document.addEventListener('click',e=>{const b=e.target.closest('[data-play]');if(!b)return;const [t,v]=b.dataset.play.split(':');
  const scope=t==='voice'?{t,v:+v}:{t,v:+v.split('.')[0],w:+v.split('.')[1]};if(!start(scope,{paused:true}))openPicker();});
function hits(q){q=norm(q||'');if(q.length<2)return [];const out=[];
  const add=(scope,name)=>{const c=countFor(scope);if(c)out.push({t:'play',scope,n:'▶ Play '+name,c});};
  const score=n=>{const k=norm(n);return k.startsWith(q)?2:(' '+k).includes(' '+q)?1:0;};
  const bs=B.map((b,i)=>[score(b.n),i]).filter(x=>x[0]).sort((a,b)=>b[0]-a[0]);
  const ss=STORIES.map((s,i)=>[score(s.t),i]).filter(x=>x[0]&&STORIES[x[1]].n>0).sort((a,b)=>b[0]-a[0]);
  for(const [,i] of bs){if(out.length>=2)break;add({t:'book',b:i},B[i].n);}
  for(const [,i] of ss){if(out.length>=2)break;add({t:'story',s:i},STORIES[i].t);}
  const ps=PLANS.map((p,i)=>[score(p.t),i]).filter(x=>x[0]).sort((a,b)=>b[0]-a[0]);
  for(const [,i] of ps){if(out.length>=3)break;add({t:'plan',p:i},PLANS[i].t+' (plan)');}
  return out;}

/* links: #play=… opens the scope's first frame paused with a big ▶ (browsers need a click for full screen) */
function writePlayHash(){if(!S)return;try{history.replaceState(history.state,'','#'+shareLink().split('#')[1]);}catch(e){}}   /* the address bar always holds the full shareable link */
(window.PLAY_HOOKS=window.PLAY_HOOKS||[]).push({start:()=>writePlayHash(),
  exit:()=>{try{history.replaceState(history.state,'',lastPrevHash||location.pathname+location.search);}catch(e){}if(UI.writeHash)UI.writeHash();},
  stop:s=>{lastPrevHash=s.prevHash;}});
let lastPrevHash='';
const fromHash=C.parsePlayHash(D,location.hash);
if(fromHash){const o=fromHash;Object.assign(SET,o.set||{});try{history.replaceState(history.state,'',location.pathname+location.search);}catch(e){}
  setTimeout(()=>{if(start(o.scope,{speed:o.s,cap:o.cap,at:o.at,paused:true,gather:!!o.g}))return;openPicker();},400);}

/* ── the cog: every setting applies live ── */
const COG=[
  ['style','Style',[['messages','Messages'],['neural','Neural'],['lightning','Lightning']]],
  ['music','Music',[['auto','Auto'],['off','Off'],...(window.PLAY_MUSIC?PLAY_MUSIC.TRACKS.map(x=>[x.id,x.title]):[])]],
  ['cap','Captions',[[0,'Off'],[1,'Names'],[2,'Names + reference'],[3,'+ Excerpt']]],
  ['labels','Star labels',[['off','Off'],['speaking','Speaking now'],['cast','Whole cast']]],
  ['names','Name hold',[['short','Short'],['medium','Medium'],['long','Long']]],
  ['arr','Arrangement',[['keep','Keep places'],['gather','Gather the cast']]],
  ['colour','Colour',[['voices','Voices'],['spheres','Spheres'],['heat','Heat']]],
  ['glow','Afterglow',[['short','Short'],['medium','Medium'],['permanent','Permanent']]],
  ['camera','Camera',[['auto','Auto'],['free','Free']]],
  ['speed','Speed',C.SPEEDS.map((s,i)=>[i,(s===.5?'½':s)+'×'])],
  ['filters','Filters',[['apply','Apply current filters'],['ignore','Ignore filters']]]];
const cogp=$('#cine-cogp');
const gatherOK=()=>S&&S.kind!=='all'&&S.kind!=='testament';
function renderCog(){if(!S)return;cogp.innerHTML=COG.map(([k,label,opts])=>{const cur=k==='speed'?S.speed:SET[k];
  return `<div class="cg"><h6>${label}</h6><div class="seg">${opts.map(([v,t])=>{const dis=k==='arr'&&v==='gather'&&!gatherOK();
    return `<button data-cg="${k}" data-v="${v}" class="${String(v)===String(cur)?'on':''}"${dis?' disabled title="The cast here is the whole map"':''}>${t}</button>`;}).join('')}</div>${k==='music'?'<div class="cg-now" id="cg-now"></div>':''}</div>`;}).join('')+
  `<div class="cg-note" id="cg-note"></div>`;if(window.nowPlaying)nowPlaying();}
function setOpt(k,v){if(!S)return;
  if(k==='speed'){S.speed=+v;}
  else if(k==='cap'){SET.cap=+v;S.capKey='';}
  else if(k==='arr'){if(v==='gather'&&!gatherOK())return;SET.arr=v;}
  else if(k==='colour'){SET.colour=v;R.setColourMode(v);drawDensity();}
  else if(k==='camera'){SET.camera=v;S.cam=v;camInit();$('#cine-auto').classList.remove('on');}
  else if(k==='filters'){const old=SET.filters;SET.filters=v;
    /* carry the current speech (not its position) into the new list, and keep pause, camera and gather as they are */
    const o={speed:C.SPEEDS[S.speed],cap:SET.cap,atSpan:S.idx[Math.max(0,S.cur)],paused:S.paused,restart:true};
    if(!start(S.scope,o)){SET.filters=old;renderCog();$('#cg-note').textContent=NOMATCH;return;}}
  else SET[k]=v;
  if(window.PLAY_HOOKS)window.PLAY_HOOKS.forEach(h=>h.setting&&h.setting(S,k,v));
  renderCog();writePlayHash();showControls();}
cogp.addEventListener('click',e=>{const b=e.target.closest('[data-cg]');if(b&&!b.disabled)setOpt(b.dataset.cg,b.dataset.v);});
function toggleCog(open){const o=open??!cogp.classList.contains('open');if(o)renderCog();cogp.classList.toggle('open',o);showControls();}
$('#cine-cog').onclick=()=>toggleCog();
addEventListener('pointerdown',e=>{if(cogp.classList.contains('open')&&!e.target.closest('#cine-cogp,#cine-cog'))toggleCog(false);});

/* ── captions: names, reference and the NLT excerpt, only when the next speech is ≥ 0.6 s away;
   otherwise the current book and chapter ── */
function syncCaption(){if(!S)return;const cap=$('#cine-cap');
  if(!SET.cap||S.cur<0||S.phase!=='play'){if(S.capKey!=='none'){S.capKey='none';cap.style.opacity='0';}return;}
  const si=S.idx[S.cur],gap=S.cur+1<S.n?(S.starts[S.cur+1]-S.starts[S.cur])/(S.factor*C.SPEEDS[S.speed]):Infinity;
  const slow=gap>=.6,key=S.cur+'|'+SET.cap+'|'+slow;if(key===S.capKey)return;S.capKey=key;
  let c;if(slow)c=C.caption(D,si,SET.cap);else{const s=D.spans[si];c={who:`${B[s[2]].n} ${parseInt(s[3],10)}`,ref:'',ex:''};}
  /* the story the speech belongs to, as a title over the names (not in a single-story run, where it's the run's own title) */
  const st=S.scope.t!=='story'&&D.spanStory?D.spanStory[si]:-1;cap.querySelector('.story').textContent=st>=0&&STORIES[st]?STORIES[st].t:'';
  /* in a reading plan, where this story falls in the plan: "Story 3 of 26" */
  const pl=S.scope.t==='plan'&&D.plans?D.plans[S.scope.p]:null,pk=pl&&st>=0?pl.s.indexOf(st):-1;
  cap.querySelector('.of').textContent=pk>=0?`Story ${pk+1} of ${pl.s.length}`:'';
  cap.querySelector('.who').textContent=c.who;cap.querySelector('.ref').textContent=c.ref;
  cap.querySelector('.ex').textContent=c.ex?`“${c.ex}”`:'';cap.classList.toggle('ex-on',!!c.ex);cap.style.opacity='1';}
window.PLAY_HOOKS.push({frame:()=>syncCaption(),start:()=>{if(S){S.capKey='';}$('#cine-cap').style.opacity='0';if(cogp.classList.contains('open'))renderCog();},
  exit:()=>{toggleCog(false);body.classList.remove('idle');},
  key:(e,s)=>{const k=e.key;
    if(k==='c'||k==='C'){setOpt('cap',(SET.cap+1)%4);return true;}
    if(k==='m'||k==='M'){setOpt('music',SET.music==='off'?'auto':'off');return true;}
    if(k==='s'||k==='S'){const L=['messages','neural','lightning'];setOpt('style',L[(L.indexOf(SET.style)+1)%3]);return true;}
    if(k==='g'||k==='G'){if(gatherOK())setOpt('arr',SET.arr==='gather'?'keep':'gather');return true;}
    if(k==='h'||k==='H'){if(SET.colour==='heat')setOpt('colour',s.prevColour||'voices');else{s.prevColour=SET.colour;setOpt('colour','heat');}return true;}
    if(k===','){toggleCog();return true;}
    return false;}});

/* ── gather the cast: the scope's cast slides into a compact arrangement of its own (1.2 s), and back ── */
const ORIG=new Float32Array(V.length*3);V.forEach((v,i)=>ORIG.set(v.p,i*3));
const ease=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
let outAnim=0;
function gatheredPositions(s){const inC=s.castMask,edges=[];D.pairs.forEach((p,e)=>{if(inC[p.a]&&inC[p.b])edges.push(e);});
  const L=DR.gatherLayout(D,s.cast,edges),out=ORIG.slice();s.cast.forEach((i,k)=>{out[i*3]=L[k*3];out[i*3+1]=L[k*3+1];out[i*3+2]=L[k*3+2];});return out;}
function gather(s,on){if(!s)return;cancelAnimationFrame(outAnim);
  if(on&&!gatherOK())on=false;
  if(s.gathered===on)return;
  s.tween={from:R.pos.slice(),to:on?(s.gatherTo||(s.gatherTo=gatheredPositions(s))):ORIG,t0:-1,on};
  s.gathered=on;if(!on)s.gatherTo=null;}
function stepTween(s,t){const w=s.tween;if(!w)return;if(w.t0<0)w.t0=t;const e=ease(Math.min(1,(t-w.t0)/1.2)),a=new Float32Array(ORIG.length);
  for(let j=0;j<a.length;j++)a[j]=w.from[j]+(w.to[j]-w.from[j])*e;
  if(e>=1){s.tween=null;R.setPositions(w.on?a:null);}else R.setPositions(a);}
window.PLAY_HOOKS.push({
  start:(s,opts)=>{s.gathered=false;s.gatherTo=null;if((opts.gather||SET.arr==='gather')&&gatherOK())gather(s,true);
    else if(R.pos.some((x,j)=>x!==Math.fround(ORIG[j])))s.tween={from:R.pos.slice(),to:ORIG,t0:-1,on:false};},
  setting:(s,k,v)=>{if(k==='arr')gather(s,v==='gather');},
  frame:(s,dt,t)=>stepTween(s,t),
  stop:(s,restore)=>{if(!s.gathered&&!s.tween){return;}
    if(!restore)return;   /* restarting: the next run tweens from wherever the stars are */
    /* leaving Play: slide the cast home over 1.2 s, then hand the map back untouched */
    s.posHandled=true;const from=R.pos.slice();let t0=-1;
    const go=now=>{if(t0<0)t0=now;const e=ease(Math.min(1,(now-t0)/1200)),a=new Float32Array(ORIG.length);
      for(let j=0;j<a.length;j++)a[j]=from[j]+(ORIG[j]-from[j])*e;
      if(e>=1){R.setPositions(null);outAnim=0;}else{R.setPositions(a);outAnim=requestAnimationFrame(go);}};
    outAnim=requestAnimationFrame(go);}});

/* ── soundtrack: original scores (music/, listed in play-music.js) chosen by the scope's genre. It fades in
   with Play, fades out on pause, moves to the next suitable track when one ends, and each run starts on a
   different track. Browsers allow sound only after a click; pressing Play or the big ▶ is that click. ── */
const MU=window.PLAY_MUSIC;let audio=null,runN=0,fadeT=0;
function fadeTo(vol,ms,then){if(!audio)return;clearInterval(fadeT);const v0=audio.volume,t0=performance.now();
  fadeT=setInterval(()=>{const x=Math.min(1,(performance.now()-t0)/ms);try{audio.volume=Math.max(0,Math.min(1,v0+(vol-v0)*x));}catch(e){}
    if(x>=1){clearInterval(fadeT);if(then)then();}},40);}
function trackSrc(tr){return new URL(tr.file,location.href).href;}
/* the credit for whatever is playing, under the cog's Music row (Creative Commons tracks need it shown) */
window.nowPlaying=()=>{const el=document.getElementById('cg-now');if(!el)return;const pl=S&&S.playlist,tr=pl&&pl.length?pl[S.trackI%pl.length]:null;
  el.textContent=tr&&audio&&!audio.paused?`♪ ${tr.title} · ${tr.credit}`:'';};
function musicPlay(s){const pl=s&&s.playlist;if(!pl||!pl.length){musicStop();return;}const tr=pl[s.trackI%pl.length];
  if(!audio){audio=new Audio();audio.preload='auto';
    audio.addEventListener('ended',()=>{if(S&&S.playlist&&S.playlist.length){S.trackI++;audio.currentTime=0;musicPlay(S);}});}
  if(audio.src!==trackSrc(tr)){audio.src=trackSrc(tr);}
  else if(s.musicFresh){try{audio.currentTime=0;}catch(e){}}
  s.musicFresh=false;
  if(audio.paused){try{audio.volume=0;}catch(e){}}
  const pr=audio.play();if(pr&&pr.then)pr.then(()=>{fadeTo(.7,1500);nowPlaying();}).catch(()=>{});}
function musicPause(now){if(!audio||audio.paused)return;if(now){clearInterval(fadeT);audio.pause();}else fadeTo(0,700,()=>audio.pause());}
function musicStop(){if(audio&&!audio.paused)fadeTo(0,900,()=>audio.pause());}
function musicChoose(s,keep){if(!MU)return;const pl=MU.playlist(MU.TRACKS,SET.music,MU.genreOf(D,s.scope,s.idx),keep?0:runN++);
  /* a restart or a settings change keeps the current track playing if it still fits */
  const cur=audio&&!audio.paused?pl.findIndex(x=>trackSrc(x)===audio.src):-1;
  /* every new run (picker, link, Play again) starts its song from the beginning; only a restart within a run
     (a Filters change) or a settings change keeps the song where it is */
  if(!keep){s.playlist=pl;s.trackI=0;s.musicFresh=true;if(!pl.length){musicStop();return;}
    if(audio&&!audio.paused)fadeTo(0,500,()=>{audio.pause();audio.currentTime=0;if(S===s&&!s.paused)musicPlay(s);});
    else if(!s.paused)musicPlay(s);
    return;}
  s.playlist=pl;s.trackI=cur>=0?cur:0;if(!pl.length){musicStop();return;}
  if(!s.paused&&cur<0){if(audio&&!audio.paused)fadeTo(0,600,()=>{audio.pause();audio.currentTime=0;musicPlay(s);});else{if(audio)audio.currentTime=0;musicPlay(s);}}}
/* About panel: the soundtrack's credits */
if(MU){const ab=document.getElementById('about-body');if(ab)ab.insertAdjacentHTML('beforeend',`<h3>Play soundtrack</h3><p>Music in Play mode is chosen by the kind of writing you play. ${MU.TRACKS.map(x=>`“${x.title}”: ${x.credit==='Original score for SourceView'?'original score for SourceView (royalty-free, generated with vidIQ)':x.credit.replace('CC BY 4.0','licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">Creative Commons: By Attribution 4.0</a>')}`).join('. ')}.</p>`);}
window.PLAY_HOOKS.push({
  start:(s,opts)=>musicChoose(s,!!opts.restart),
  pause:(s,p)=>{if(p)musicPause(document.hidden);else musicPlay(s);},
  setting:(s,k)=>{if(k==='music')musicChoose(s,true);},
  exit:()=>musicStop()});

window.REL_PLAY={start,exit,active,countFor,canPlay,SET,openPicker,hits,writePlayHash,toggleCog,
  debug:()=>S?{k:S.k,cur:S.cur,n:S.n,t:+S.tBase.toFixed(2),paused:S.paused,phase:S.phase,speed:C.SPEEDS[S.speed],factor:+S.factor.toFixed(3),cam:S.cam,
    live:FX.stats().live,bloom:FX.stats().bloom,frameMs:FX.stats().frameMs,cast:S.cast.length}:null,
  _state:()=>S,_audio:()=>audio,_hooks:{setPaused,step,speed,showControls,drawDensity,syncBar}};
})();
