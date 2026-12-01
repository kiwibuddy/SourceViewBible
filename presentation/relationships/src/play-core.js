/* SourceView Relationships · Play mode core (pure: no DOM, no three.js)
   Scopes, cast, timing, heat and memory, captions, density, #play= links.
   Exposes window.PLAY_CORE in the page and module.exports under Node (tests/). */
(function(root){
'use strict';

const SPEEDS=[0.5,1,2,4,8];
const TARGET={story:30,book:75,testament:120,all:180};
const AFTERGLOW={short:1.0,medium:2.5,permanent:Infinity};

const nt0=D=>{const i=D.books.findIndex(b=>b.t===1||b.t==='1');return i<0?D.books.length:i;};
const argmax=a=>{let j=-1,m=0;for(let k=0;k<a.length;k++)if(a[k]>m){m=a[k];j=k;}return j;};
const SL=typeof module==='object'&&module.exports?require('./spheres.js'):root.SPHERES_LOGIC;
/* everyone speaking: the first speaker, then any co-speakers ("Moses and Aaron said": the 9th field) */
const speakers=(D,si)=>{const s=D.spans[si];return s.length>8&&s[8]&&s[8].length?[s[0],...s[8]]:s[0]>=0?[s[0]]:[];};
const others=(D,si)=>{const s=D.spans[si],sp=speakers(D,si);return s[1].filter(t=>!sp.includes(t));};

/* ── scopes ── */
function inScope(D,scope,si,NT0){const s=D.spans[si];
  switch(scope.t){
    case 'all':return true;
    case 'ot':return s[2]<NT0;
    case 'nt':return s[2]>=NT0;
    case 'book':return s[2]===scope.b;
    case 'story':return !!D.spanStory&&D.spanStory[si]===scope.s;
    case 'voice':return speakers(D,si).includes(scope.v)||s[1].includes(scope.v);
    case 'pair':{const sp=speakers(D,si);return (sp.includes(scope.v)&&s[1].includes(scope.w))||(sp.includes(scope.w)&&s[1].includes(scope.v));}
    case 'set':return (scope.b||[]).includes(s[2])||(!!D.spanStory&&(scope.s||[]).includes(D.spanStory[si]));
    case 'plan':{const p=D.plans&&D.plans[scope.p];return !!p&&!!D.spanStory&&p.s.includes(D.spanStory[si]);}
    default:return false;}}
function passes(D,si,filter){if(!filter)return true;const s=D.spans[si];
  let ok=false;for(const t of speakers(D,si))if(filter.okV[t]){ok=true;break;}if(!ok)for(const t of s[1])if(filter.okV[t]){ok=true;break;}
  if(ok&&filter.books)ok=filter.books.has(s[2]);   /* book and testament filters: where the speech is, as threads do */
  if(ok&&filter.sph&&filter.sph.size)ok=leansTo(D,si,filter.sph);
  return ok;}
/* Play is about people speaking to each other, so it leaves out two kinds of narrator-marked speech:
   an editorial voice (most of its speeches are psalm titles at "verse 0", i.e. the Compiler, notes and all),
   and a speech that is a whole book on its own (each New Testament letter). Narrator-marked lines inside a
   scene stay (the Choir in Song of Songs). The explorer still shows everyone. */
let playCache=null,playCacheD=null;
function playable(D){if(playCacheD===D&&playCache&&playCache.length===D.spans.length)return playCache;
  const per=new Map(),bookN=new Map();
  for(const s of D.spans){bookN.set(s[2],(bookN.get(s[2])||0)+1);const e=per.get(s[0])||{n:0,t:0};e.n++;if(/^\d+:0\b/.test(String(s[3])))e.t++;per.set(s[0],e);}
  const m=new Uint8Array(D.spans.length);
  D.spans.forEach((s,i)=>{let ok=true;if(s[5]===0){const e=per.get(s[0]);if(e.t*2>=e.n||bookN.get(s[2])===1)ok=false;}m[i]=ok?1:0;});
  playCacheD=D;playCache=m;return m;}
function scopeSpans(D,scope,filter){const NT0=nt0(D),out=[],ok=playable(D);
  for(let si=0;si<D.spans.length;si++)if(ok[si]&&inScope(D,scope,si,NT0)&&passes(D,si,filter))out.push(si);
  /* a chronological reading plan plays its stories in the plan's order (each story's speeches in Bible order) */
  if(scope.t==='plan'&&inPlanOrder(D,scope)){const rank=new Map(D.plans[scope.p].s.map((s,k)=>[s,k]));
    out.sort((a,b)=>(rank.get(D.spanStory[a])-rank.get(D.spanStory[b]))||a-b);}
  return Int32Array.from(out);}
const inPlanOrder=(D,scope)=>scope.t==='plan'&&!!(D.plans&&D.plans[scope.p]&&D.plans[scope.p].c);
const orderLabel=(D,scope)=>inPlanOrder(D,scope)?'in reading-plan order':'in Bible order';
function castOf(D,idx){const s=new Set();for(const si of idx){const sp=D.spans[si];for(const t of speakers(D,si))s.add(t);for(const t of sp[1])s.add(t);}
  return Int32Array.from([...s].sort((a,b)=>a-b));}
function scopeTitle(D,scope){switch(scope.t){
  case 'all':return 'Whole Bible';case 'ot':return 'Old Testament';case 'nt':return 'New Testament';
  case 'book':return D.books[scope.b].n;case 'story':return D.stories[scope.s].t;
  case 'voice':return D.voices[scope.v].n;case 'pair':return `${D.voices[scope.v].n} ⇄ ${D.voices[scope.w].n}`;
  case 'plan':return D.plans[scope.p].t;
  case 'set':{const names=[...(scope.b||[]).map(b=>D.books[b].n),...(scope.s||[]).map(s=>D.stories[s].t)];
    return names.length<=3?names.join(' · '):`${names.slice(0,2).join(' · ')} + ${names.length-2} more`;}}return '';}
/* how long a run should take, and how the camera frames it: a plan or a selection counts by its size */
function scopeKind(scope,D){if(scope.t==='all')return 'all';if(scope.t==='ot'||scope.t==='nt')return 'testament';if(scope.t==='story')return 'story';
  if(scope.t==='plan'||scope.t==='set'){const books=(scope.b||[]).length,stories=scope.t==='plan'?(D&&D.plans&&D.plans[scope.p]?D.plans[scope.p].s.length:0):(scope.s||[]).length;
    if(books>=10||stories>=100)return 'testament';if(!books&&stories<=3)return 'story';}
  return 'book';}

/* ── timing ── */
const baseDuration=w=>Math.min(2.2,Math.max(0.35,0.35+0.12*Math.sqrt(w)));
function baseStarts(D,idx){const out=new Float64Array(idx.length+1);
  for(let k=0;k<idx.length;k++)out[k+1]=out[k]+baseDuration(D.spans[idx[k]][4]);return out;}
const defaultFactor=(total,kind)=>Math.max(1,total/TARGET[kind]);

/* ── spheres: the speech's own counts (see spheres.js for how ties are settled) ── */
let pairCache=null,pairCacheD=null;
function pairOf(D){if(pairCacheD!==D){pairCacheD=D;pairCache=new Map();D.pairs.forEach((p,e)=>{pairCache.set(p.a+'-'+p.b,e);pairCache.set(p.b+'-'+p.a,e);});}return pairCache;}
/* the sphere filter's test for one speech: any of its words tagged with a chosen sphere (a speech can count for
   several spheres, matching the explorer). A speech the research left untagged matches no sphere. */
function leansTo(D,si,set){const s=D.spans[si],a=s.length>7&&s[7]?s[7]:null;
  if(!a)return set.has(speechSphere(D,si));for(const j of set)if(a[j]>0)return true;return false;}
/* the speech's main sphere: its most-tagged one; a tie goes to the one its conversation, then its speaker, uses more,
   then to the sphere rarer across the Bible. -1 (shown grey) when the research tagged none of its words. */
function speechSphere(D,si){const s=D.spans[si];
  if(s.length>7&&s[7]){const o=others(D,si),e=o.length&&s[0]>=0?pairOf(D).get(s[0]+'-'+o[0]):undefined;
    return SL.main(D,s[7],[e!==undefined?D.pairs[e].sph:null,s[0]>=0?D.voices[s[0]].sph:null]);}
  /* older data with no counts on the speech: its conversation's, else its speaker's */
  const o=others(D,si);if(o.length){const e=pairOf(D).get(s[0]+'-'+o[0]);if(e!==undefined){const j=SL.main(D,D.pairs[e].sph);if(j>=0)return j;}}
  return s[0]>=0?SL.main(D,D.voices[s[0]].sph):-1;}

/* ── captions ── */
function caption(D,si,level){const out={who:'',ref:'',ex:''};if(!level)return out;const s=D.spans[si],V=D.voices,o=others(D,si);
  const sp=speakers(D,si),spk=sp.length?sp.map(i=>V[i].n).join(' & '):'Someone';
  /* a speech whose only listener is its speaker is self-address, not "no one named" */
  const self=s[0]>=0&&s[1].includes(s[0]),selfTo=self?({M:'to himself',F:'to herself'}[V[s[0]].g]||'to self'):'';
  out.who=o.length?`${spk} → ${o.slice(0,2).map(t=>V[t].n).join(', ')}${o.length>2?' +'+(o.length-2):''}`:`${spk} · ${selfTo||'to no one named'}`;
  if(level>=2)out.ref=`${D.books[s[2]].n} ${s[3]}`;
  if(level>=3)out.ex=s[6]||'';
  return out;}

/* ── the transport's density bar and ticks ── */
function density(D,idx,bins){const count=new Uint16Array(bins),acc=Array.from({length:bins},()=>new Float64Array(7)),n=idx.length;
  for(let k=0;k<n;k++){const b=Math.min(bins-1,Math.floor(k*bins/n)),s=D.spans[idx[k]];count[b]++;
    if(s.length>7&&s[7])for(let j=0;j<7;j++)acc[b][j]+=s[7][j];else{const j=speechSphere(D,idx[k]);if(j>=0)acc[b][j]+=1;}}
  return {count,sph:Int8Array.from(acc.map(a=>SL.main(D,a)))};}
function ticks(D,idx){const out=[];if(!idx.length)return out;const b0=D.spans[idx[0]][2];let multi=false;
  for(const si of idx)if(D.spans[si][2]!==b0){multi=true;break;}
  let last=null;for(let k=0;k<idx.length;k++){const s=D.spans[idx[k]],key=multi?s[2]:parseInt(s[3],10);
    if(key!==last){out.push({k,label:multi?D.books[s[2]].n:String(key)});last=key;}}
  return out;}

/* ── links: #play=all|ot|nt|book:GEN|story:S001|plan:<id>|set:GEN,S001,…|voice:<id>|pair:<id>.<id>&s=&g=&cap=&at= ── */
function snapSpeed(x){if(!(x>0))return 1;let best=1,bd=Infinity;for(const s of SPEEDS){const d=Math.abs(Math.log2(x)-Math.log2(s));if(d<bd-1e-9){bd=d;best=s;}}return best;}
function parseScope(D,str){if(str==='all'||str==='ot'||str==='nt')return {t:str};
  const m=/^(book|story|voice|pair|plan|set):(.+)$/.exec(str||'');if(!m)return null;const [,t,v]=m;
  if(t==='plan'){const p=(D.plans||[]).findIndex(x=>x.id===v);return p<0?null:{t,p};}
  if(t==='set'){const b=[],s=[];for(const x of v.split(',')){const bi=D.books.findIndex(y=>y.u===x.toUpperCase());if(bi>=0){if(!b.includes(bi))b.push(bi);continue;}
      const si=(D.stories||[]).findIndex(y=>y.id===x);if(si>=0&&!s.includes(si))s.push(si);}
    return b.length+s.length?normSet(b,s):null;}
  const vid=id=>D.voices.findIndex(x=>String(x.id)===id);
  if(t==='book'){const b=D.books.findIndex(x=>x.u===v.toUpperCase());return b<0?null:{t,b};}
  if(t==='story'){const s=(D.stories||[]).findIndex(x=>x.id===v);return s<0?null:{t,s};}
  if(t==='voice'){const i=vid(v);return i<0?null:{t,v:i};}
  const [a,b]=v.split('.'),i=vid(a),j=vid(b||'');return i<0||j<0?null:{t,v:i,w:j};}
function parsePlayHash(D,hashStr){const q=new URLSearchParams(String(hashStr||'').replace(/^#/,''));if(!q.has('play'))return null;
  const scope=parseScope(D,q.get('play'));if(!scope)return null;
  const num=(k,d)=>{const x=parseFloat(q.get(k));return Number.isFinite(x)?x:d;};
  const set={};for(const [k,key] of Object.entries(SET_KEYS)){const v=q.get(key);if(v&&SET_VALUES[k].includes(v))set[k]=v;}
  return {scope,s:snapSpeed(num('s',1)),g:(q.get('ga')==='1'||q.get('g')==='1')?1:0,cap:Math.max(0,Math.min(3,Math.round(num('cap',3)))),at:Math.max(0,Math.floor(num('at',0))),set};}
function playHash(D,scope,opts){const o=opts||{};let p;
  switch(scope.t){case 'book':p='book:'+D.books[scope.b].u;break;case 'story':p='story:'+D.stories[scope.s].id;break;
    case 'voice':p='voice:'+D.voices[scope.v].id;break;case 'pair':p='pair:'+D.voices[scope.v].id+'.'+D.voices[scope.w].id;break;
    case 'plan':p='plan:'+D.plans[scope.p].id;break;
    case 'set':p='set:'+[...scope.b.map(b=>D.books[b].u),...scope.s.map(s=>D.stories[s].id)].join(',');break;default:p=scope.t;}
  let h='play='+p;if(o.s&&o.s!==1)h+='&s='+o.s;if(o.g)h+='&ga=1';if(o.cap!==undefined&&o.cap!==3)h+='&cap='+o.cap;if(o.at)h+='&at='+o.at;
  if(o.set)for(const [k,key] of Object.entries(SET_KEYS))if(o.set[k]&&SET_VALUES[k].includes(o.set[k]))h+='&'+key+'='+o.set[k];
  return h;}
/* a selection of books and stories, sorted so the same picks always make the same scope (and link) */
function normSet(b,s){return {t:'set',b:[...new Set(b)].sort((x,y)=>x-y),s:[...new Set(s)].sort((x,y)=>x-y)};}
/* the look-and-feel settings a shared link carries (key in the link → allowed values) */
const SET_KEYS={style:'st',colour:'col',music:'mu',names:'nh',labels:'lb',glow:'ag'};
const SET_VALUES={style:['messages','neural','lightning'],colour:['voices','spheres','heat'],music:['auto','off','covenant','five-armies','heroic-age','majestic-hills','clash-defiant','long-road-ahead','ancient-rite','lost-time','eternal-hope','meditation-impromptu-02'],
  names:['short','medium','long'],labels:['off','speaking','cast'],glow:['short','medium','permanent']};

/* ── heat and memory: a strike sets heat to 1; heat decays (time constant tau, screen seconds) toward a
   memory floor that grows with how often a star or thread has fired. maxCount is taken over the whole
   scope, so floors never shift mid-run. ── */
function createMemory(D,idx){const N=D.voices.length,E=D.pairs.length,PO=pairOf(D);
  /* co-speakers fire with the first speaker: every speaker's thread to every listener lights */
  const hits=si=>{const s=D.spans[si],to=others(D,si),sp=speakers(D,si),edges=[];
    for(const f of sp)for(const t of to){const e=PO.get(f+'-'+t);if(e!==undefined&&!edges.includes(e))edges.push(e);}return {from:s[0],co:sp.slice(1),to,edges};};
  const nc=new Uint32Array(N),ec=new Uint32Array(E);let maxNode=0,maxEdge=0;
  for(const si of idx){const h=hits(si);if(h.from>=0)nc[h.from]++;for(const t of h.co)nc[t]++;for(const t of h.to)nc[t]++;for(const e of h.edges)ec[e]++;}
  for(const x of nc)if(x>maxNode)maxNode=x;for(const x of ec)if(x>maxEdge)maxEdge=x;
  const nCount=new Uint32Array(N),eCount=new Uint32Array(E),nh=new Float32Array(N),eh=new Float32Array(E);
  const M={maxNode,maxEdge,nodeHeat:new Float32Array(N),edgeHeat:new Float32Array(E),fired:new Uint8Array(N)};
  const floor=(c,max)=>c>0?0.12+0.28*Math.log1p(c)/Math.log1p(Math.max(1,max)):0;
  function count(k){const h=hits(idx[k]);if(h.from>=0){nCount[h.from]++;M.fired[h.from]=1;}for(const t of h.co){nCount[t]++;M.fired[t]=1;}
    for(const t of h.to){nCount[t]++;M.fired[t]=1;}for(const e of h.edges)eCount[e]++;return h;}
  M.fire=k=>{const h=count(k);if(h.from>=0)nh[h.from]=1;for(const t of h.co)nh[t]=1;for(const t of h.to)nh[t]=1;for(const e of h.edges)eh[e]=1;
    M.nodeHeat.set(nh);M.edgeHeat.set(eh);return {from:h.from,co:h.co,to:h.to,edges:h.edges,ripple:h.to.length===0};};
  M.step=(dt,tau,paused,tNow)=>{const decay=!paused&&Number.isFinite(tau),a=decay?Math.exp(-dt/tau):1,
      breath=paused?1+0.1*Math.sin(2*Math.PI*0.25*tNow):1;
    for(let i=0;i<N;i++){if(!nCount[i]){M.nodeHeat[i]=nh[i];continue;}const f=floor(nCount[i],maxNode);if(decay)nh[i]=f+(nh[i]-f)*a;M.nodeHeat[i]=nh[i]*breath;}
    for(let e=0;e<E;e++){if(!eCount[e]){M.edgeHeat[e]=eh[e];continue;}const f=floor(eCount[e],maxEdge);if(decay)eh[e]=f+(eh[e]-f)*a;M.edgeHeat[e]=eh[e]*breath;}};
  M.scrubTo=k=>{nCount.fill(0);eCount.fill(0);M.fired.fill(0);for(let j=0;j<Math.min(k,idx.length);j++)count(j);
    for(let i=0;i<N;i++)nh[i]=floor(nCount[i],maxNode);for(let e=0;e<E;e++)eh[e]=floor(eCount[e],maxEdge);
    M.nodeHeat.set(nh);M.edgeHeat.set(eh);};
  M.count=i=>nCount[i];
  return M;}

/* the position of speech si (or the next speech after it) in an ascending list of span indices */
function seekSpan(idx,si){let lo=0,hi=idx.length;while(lo<hi){const m=(lo+hi)>>1;if(idx[m]<si)lo=m+1;else hi=m;}return Math.max(0,Math.min(idx.length-1,lo));}

/* ── names that hold steady: seen maps a voice to {first, last} (screen seconds it first and last took part).
   A name stays at full strength for `hold` seconds after it last took part, fades over the last 0.8 s, and
   keeps the order it first appeared in, so names don't pulse or reshuffle. Over `max`, people who keep
   speaking (count) stay first, then the most recent. ── */
const NAME_HOLD={short:1.5,medium:4,long:10};
function labelsFrom(seen,now,hold,max){const out=[];
  for(const [i,e] of seen){const age=Math.max(0,now-e.last);if(age>hold)continue;out.push({i,first:e.first,last:e.last,n:e.count||1,op:Math.min(1,(hold-age)/.8)});}
  let keep=out;if(out.length>max)keep=out.sort((a,b)=>b.n-a.n||b.last-a.last).slice(0,max);
  return keep.sort((a,b)=>a.first-b.first||a.i-b.i).map(x=>({i:x.i,op:x.op}));}

const API={normSet,inPlanOrder,orderLabel,playable,SPEEDS,TARGET,AFTERGLOW,NAME_HOLD,labelsFrom,createMemory,seekSpan,scopeSpans,castOf,scopeTitle,scopeKind,baseDuration,baseStarts,defaultFactor,
  speechSphere,leansTo,others,speakers,caption,density,ticks,parsePlayHash,playHash};
if(typeof module==='object'&&module.exports)module.exports=API;else root.PLAY_CORE=API;
})(typeof window!=='undefined'?window:globalThis);
