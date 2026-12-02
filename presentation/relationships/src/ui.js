/* SourceView Relationships · interface: filters, search, focus, voice and conversation panels, list view, links */
(function(){
'use strict';
const D=window.REL_DATA,S=window.REL_SCENE||{},V=D.voices,P=D.pairs,SP=D.spans,B=D.books,EV=D.eras;
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmt=n=>Math.round(n).toLocaleString('en-US');
const ROLES=[['god','God','#FF5A45'],['lead','Main characters','#46D9A0'],['support','Everyone else','#6BA9FF'],['narrator','Narrator','#AEBACB'],['listener','Spoken to only','#7E8C98']];
const RC=Object.fromEntries(ROLES.map(r=>[r[0],r[2]]));
const R1={god:'God',lead:'Main character',support:'Everyone else',narrator:'Narrator',listener:'Spoken to, never speaks'};
const SPH=D.spheres,SPHN=SPH.map(s=>s[0].toUpperCase()+s.slice(1)),SPHC=['#FF3A2E','#FF9700','#FECB01','#88C807','#25B8D7','#5A5AD3','#C44DF8'];
const GEN=[['F','Women'],['M','Men'],['U','Unspecified']],G1={F:'Woman',M:'Man',U:'Gender unspecified'};
const NATS=['Divine','Human','Angelic','Demonic','Other'];
const MINW=[0,10,50,100,500,1000,5000];
const NT0=B.findIndex(b=>b.t===1||b.t==='1');
const argmax=a=>{let j=-1,m=0;a.forEach((x,k)=>{if(x>m){m=x;j=k;}});return j;};
/* Sphere filter: a voice or thread counts for every sphere any of its words is tagged with, so one conversation can
   be both Family and Education. (Counting only its largest sphere left Communication and Celebration almost empty.) */
const leans=(a,set)=>{for(const j of set)if(a[j]>0)return true;return false;};

/* adjacency and lookups */
const adj=V.map(()=>[]);P.forEach((p,e)=>{adj[p.a].push(e);adj[p.b].push(e);});
const vBooks=V.map((v,i)=>{const s=new Set(v.books.map(b=>b[0]));adj[i].forEach(e=>P[e].books.forEach(b=>s.add(b)));return s;});
const byId=new Map(V.map((v,i)=>[String(v.id),i]));
const other=(e,i)=>P[e].a===i?P[e].b:P[e].a;
const pw=e=>P[e].ab+P[e].ba;
const bibleUrl=(si)=>{const s=SP[si],m=String(s[3]).match(/^(\d+):(\d+)/),b=B[s[2]];return m?`https://www.bible.com/bible/116/${b.u}.${m[1]}.${m[2]}.NLT`:`https://www.bible.com/bible/116/${b.u}.1.NLT`;};
const refText=si=>`${B[SP[si][2]].n} ${SP[si][3]}`;
document.querySelectorAll('img[data-logo]').forEach(im=>im.src=window.REL_LOGO||'');

/* ── state ── */
const fresh=()=>({roles:new Set(ROLES.map(r=>r[0])),g:new Set(GEN.map(g=>g[0])),nat:new Set(NATS),sph:new Set(),books:new Set(),test:'all',voc:new Set(),era:[0,EV.length-1],min:0,sc:false,focus:-1});
let st=fresh();
let WD=null;   // the active word lens, if any
const pairOf=new Map(P.map((p,e)=>[p.a+'-'+p.b,e]));
const okV=new Uint8Array(V.length),okE=new Uint8Array(P.length);
function bookScope(){if(st.books.size)return st.books;if(st.test==='all')return null;const s=new Set();B.forEach((b,i)=>{if((st.test==='nt')===(i>=NT0))s.add(i);});return s;}
function apply(push=true){
  const bs=bookScope(),fullEra=st.era[0]===0&&st.era[1]===EV.length-1;
  V.forEach((v,i)=>{let ok=st.roles.has(v.r)&&st.g.has(v.g)&&v.nat.some(n=>st.nat.has(n))&&v.w>=MINW[st.min];
    if(ok&&st.voc.size)ok=v.voc.some(x=>st.voc.has(x));
    if(ok&&!fullEra)ok=v.era.some(x=>x>=st.era[0]&&x<=st.era[1]);
    if(ok&&st.sph.size)ok=leans(v.sph,st.sph);
    if(ok&&bs){ok=false;for(const b of vBooks[i])if(bs.has(b)){ok=true;break;}}
    okV[i]=ok?1:0;});
  /* a thread shows when either voice matches, so "Women" shows every conversation a woman is part of; partners stay lit but dimmer */
  const partner=new Uint8Array(V.length);
  P.forEach((p,e)=>{let ok=okV[p.a]||okV[p.b];if(ok&&bs)ok=p.books.some(b=>bs.has(b));if(ok&&st.sph.size)ok=leans(p.sph,st.sph);okE[e]=ok?1:0;
    if(ok){if(!okV[p.a])partner[p.a]=1;if(!okV[p.b])partner[p.b]=1;}});
  const f=st.focus,inF=new Uint8Array(V.length);if(f>=0){inF[f]=1;adj[f].forEach(e=>{inF[other(e,f)]=1;});}
  const nt=new Float32Array(V.length),et=new Float32Array(P.length);
  V.forEach((v,i)=>{nt[i]=f>=0?(inF[i]?1:(okV[i]?.06:.015)):(okV[i]?1:partner[i]?.42:.03);});
  P.forEach((p,e)=>{et[e]=f>=0?((p.a===f||p.b===f)?1:(okE[e]?.04:0)):(okE[e]?(okV[p.a]&&okV[p.b]?1:.7):0);});
  /* word lens: stars sized by how often each voice says the word, threads by how often it passed between two voices */
  let raw=false,sizes=null,pulse=null;
  if(WD){raw=true;sizes=new Float32Array(V.length);
    V.forEach((v,i)=>{const c=WD.cnt[i],h=WD.heard[i];nt[i]=okV[i]?(c>0?1:h>0?.4:.02):(c>0?.14:.01);if(i===f)nt[i]=1;sizes[i]=c>0?8+52*Math.sqrt(c/WD.maxCnt):h>0?6:4;});
    P.forEach((p,e)=>{const c=WD.pc.get(e)||0;et[e]=c&&(okV[p.a]||okV[p.b])?.3+.7*Math.sqrt(c/WD.maxPc):0;});
    pulse=[...WD.pc.keys()].filter(e=>et[e]>0).sort((a,b)=>WD.pc.get(b)-WD.pc.get(a));}
  if(S.setNodeTargets){S.setNodeTargets(nt);S.setEdgeTargets(et,raw);if(S.setSizeOverride)S.setSizeOverride(sizes);S.setFocus(f);S.setEdgeColorMode(st.sc?'sphere':'role',st.sph);
    S.setPulseEdges(pulse||P.map((p,e)=>e).filter(e=>f>=0?(P[e].a===f||P[e].b===f):okE[e]).sort((a,b)=>pw(b)-pw(a)));}
  let nv=0,ne=0,nw=0;V.forEach((v,i)=>{if(okV[i]){nv++;nw+=v.w;}});okE.forEach(x=>ne+=x);
  if(WD){let vs=0,es=0;V.forEach((v,i)=>{if(okV[i]&&WD.cnt[i]>0)vs++;});WD.pc.forEach((c,e)=>{if(et[e]>0)es++;});
    $('#count').innerHTML=`“${esc(WD.base)}” · ${fmt(WD.total)} times<small>${fmt(vs)} voices say it · ${fmt(es)} conversations · ${fmt(WD.role[0])} in narration</small>`;}
  else $('#count').innerHTML=`${fmt(nv)} voices<small>${fmt(ne)} relationships · ${fmt(nw)} words spoken</small>`;
  const chip=$('#focus-chip');if(WD){chip.style.color='#F2EAE0';chip.querySelector('span').textContent=`Word: “${WD.base}”${WD.forms.length>1?' +'+(WD.forms.length-1):''} · ${fmt(WD.total)}`;chip.classList.add('on');}
  else if(f>=0){chip.style.color=RC[V[f].r];chip.querySelector('span').textContent=innerWidth<900?`${V[f].n} · ${adj[f].length}`:`${V[f].n} · ${adj[f].length} conversation partners`;chip.classList.add('on');}else chip.classList.remove('on');
  if($('#sheet').classList.contains('open'))renderList();
  if(push)writeHash();
}
if(S.labelsFor)S.labelsFor(h=>{const out=[];if(h&&h.t==='v')out.push({i:h.i,hi:1});if(h&&h.t==='e'){out.push({i:P[h.i].a,hi:1},{i:P[h.i].b,hi:1});}
  if(WD){if(st.focus>=0)out.push({i:st.focus,hi:1});let n=0;for(const i of WD.top){if(okV[i]){out.push(i);if(++n>=18)break;}}return out;}
  if(st.focus>=0){out.push({i:st.focus,hi:1});adj[st.focus].slice().sort((a,b)=>pw(b)-pw(a)).slice(0,16).forEach(e=>out.push(other(e,st.focus)));}
  else{let n=0;for(const i of topWords){if(okV[i]){out.push(i);if(++n>=16)break;}}}return out;});
const topWords=V.map((v,i)=>i).sort((a,b)=>V[b].w-V[a].w);

/* ── filter rail ── */
function chips(key,items,opts={}){return `<div class="chips">${items.map(([k,l,c,n])=>`<button class="chip${st[key].has(k)?' on':''}" data-f="${key}" data-k="${k}" style="--c:${c||'#EEF3EF'}"><i></i>${esc(l)}${n!==undefined?` <span class="n">${fmt(n)}</span>`:''}</button>`).join('')}</div>`;}
const count=(fn)=>V.reduce((s,v)=>s+(fn(v)?1:0),0);
function renderFilters(){
  const vq=($('#voc-input')||{}).value||'';
  const vocs=D.vocations.map((n,i)=>[i,n,'#F2EAE0',count(v=>v.voc.includes(i))]).filter(x=>st.voc.has(x[0])||!vq||x[1].toLowerCase().includes(vq.toLowerCase()));
  $('#filters').innerHTML=`
  <div class="fsec"><h4>Voices <button data-all="roles">All</button></h4>${chips('roles',ROLES.map(r=>[r[0],r[1],r[2],count(v=>v.r===r[0])]))}</div>
  <div class="fsec"><h4>Gender</h4>${chips('g',GEN.map(g=>[g[0],g[1],g[0]==='F'?'#F2A7C3':g[0]==='M'?'#9CC3FF':'#B9C4BF',count(v=>v.g===g[0])]))}</div>
  <div class="fsec"><h4>Nature</h4>${chips('nat',NATS.map(n=>[n,n,{Divine:'#FF5A45',Human:'#46D9A0',Angelic:'#F2EAE0',Demonic:'#B48CFF',Other:'#B9C4BF'}[n],count(v=>v.nat.includes(n))]))}</div>
  <div class="fsec"><h4>Sphere of life <button data-clear="sph">Clear</button></h4>${chips('sph',SPH.map((s,i)=>[i,SPHN[i],SPHC[i]]))}
    <label class="toggle">Colour threads by sphere<input type="checkbox" id="sc" ${st.sc?'checked':''}><span class="sw"></span></label></div>
  <div class="fsec"><h4>Books <button data-clear="books">Clear</button></h4>
    <div class="seg">${[['all','Whole Bible'],['ot','Old Testament'],['nt','New Testament']].map(([k,l])=>`<button data-test="${k}" class="${st.test===k?'on':''}">${l}</button>`).join('')}</div>
    <div class="books">${B.map((b,i)=>`<button class="bk${i>=NT0?' nt':''}${st.books.has(i)?' on':''}" data-book="${i}" title="${esc(b.n)}">${esc(b.c)}</button>`).join('')}</div></div>
  <div class="fsec"><h4>Vocation <button data-clear="voc">Clear</button></h4><input id="voc-input" placeholder="Find a vocation: king, shepherd…" value="${esc(vq)}">${chips('voc',vocs)}</div>
  <div class="fsec"><h4>Era</h4><div class="range"><div class="track"></div><div class="fill" id="era-fill"></div>
    <input type="range" id="era-a" min="0" max="${EV.length-1}" value="${st.era[0]}"><input type="range" id="era-b" min="0" max="${EV.length-1}" value="${st.era[1]}"></div>
    <div class="rlab"><span>${esc(EV[st.era[0]].label)}</span><span>${esc(EV[st.era[1]].label)}</span></div></div>
  <div class="fsec"><h4>Words spoken</h4><div class="range"><div class="track"></div><div class="fill" style="left:0;width:${st.min/(MINW.length-1)*100}%"></div>
    <input type="range" id="minw" min="0" max="${MINW.length-1}" value="${st.min}"></div><div class="rlab"><span>At least ${fmt(MINW[st.min])} words</span><span></span></div></div>`;
  const fa=$('#era-fill');fa.style.left=(st.era[0]/(EV.length-1)*100)+'%';fa.style.width=((st.era[1]-st.era[0])/(EV.length-1)*100)+'%';
  const vi=$('#voc-input');if(document.activeElement===document.body&&vq)vi.focus();
}
$('#filters').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.f){const set=st[b.dataset.f],k=b.dataset.f==='roles'||b.dataset.f==='g'||b.dataset.f==='nat'?b.dataset.k:+b.dataset.k;
    if(['roles','g','nat'].includes(b.dataset.f)&&e.altKey){set.clear();set.add(k);}else if(set.has(k))set.delete(k);else set.add(k);}
  else if(b.dataset.all){st.roles=new Set(ROLES.map(r=>r[0]));}
  else if(b.dataset.clear){st[b.dataset.clear]=new Set();}
  else if(b.dataset.test){st.test=b.dataset.test;st.books=new Set();}
  else if(b.dataset.book!==undefined){const i=+b.dataset.book;if(st.books.has(i))st.books.delete(i);else st.books.add(i);}
  renderFilters();apply();});
$('#filters').addEventListener('input',e=>{const t=e.target;
  if(t.id==='voc-input'){const pos=t.selectionStart;renderFilters();const n=$('#voc-input');n.focus();n.setSelectionRange(pos,pos);return;}
  if(t.id==='era-a'||t.id==='era-b'){let a=+$('#era-a').value,b=+$('#era-b').value;if(a>b)[a,b]=[b,a];st.era=[a,b];}
  if(t.id==='minw')st.min=+t.value;
  if(t.id==='sc')st.sc=t.checked;
  apply();if(t.type==='range'){const lab=t.closest('.fsec');lab.querySelector('.rlab').innerHTML=t.id==='minw'?`<span>At least ${fmt(MINW[st.min])} words</span><span></span>`:`<span>${esc(EV[st.era[0]].label)}</span><span>${esc(EV[st.era[1]].label)}</span>`;
    const fill=lab.querySelector('.fill');if(t.id==='minw')fill.style.width=(st.min/(MINW.length-1)*100)+'%';else{fill.style.left=(st.era[0]/(EV.length-1)*100)+'%';fill.style.width=((st.era[1]-st.era[0])/(EV.length-1)*100)+'%';}}});
$('#reset').onclick=()=>{const f=st.focus;st=fresh();st.focus=f;renderFilters();apply();};
$('#rail-hide').onclick=()=>{$('#rail').classList.add('closed');insets();};
$('#rail-toggle').onclick=()=>{$('#rail').classList.toggle('closed');insets();};
if(innerWidth<900)$('#rail').classList.add('closed');

/* ── focus ── */
function focus(i,fly=true){st.focus=i;apply();if(S.flyTo){if(i>=0&&fly)S.flyTo(i,(V[i].w>20000?1.9:1.35)*(mobile()?1.25:1));if(i<0)S.home();}}
$('#focus-chip button').onclick=()=>{if(WD){exitWord();return;}focus(-1);closePanel();};
$('#focus-chip span').onclick=()=>{if(WD)openWord();};

/* ── search ── */
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const IDX=[...V.map((v,i)=>({t:'v',i,n:v.n,k:norm(v.n),w:v.w+v.heard})),...D.vocations.map((n,i)=>({t:'voc',i,n,k:norm(n),w:5e5})),...B.map((b,i)=>({t:'book',i,n:b.n,k:norm(b.n),w:4e5}))];
let sel=0,hits=[];
const whereOf=i=>{let si=V[i].first;if(si==null)for(const e of adj[i]){const x=P[e].spans[0];if(x!=null&&(si==null||x<si))si=x;}return si!=null?B[SP[si][2]].n:'';};
function score(q,e){if(e.k===q)return 1000;if(e.k.startsWith(q))return 700-e.k.length;if((' '+e.k).includes(' '+q))return 500-e.k.length;if(e.k.includes(q))return 300-e.k.length;
  let j=0;for(const c of e.k){if(c===q[j])j++;if(j===q.length)return 100-e.k.length;}return -1;}
function search(){const q=norm($('#search').value);const box=$('#results');if(!q){box.classList.remove('open');return;}
  const scored=IDX.map(e=>[score(q,e),e]).filter(x=>x[0]>-1).map(x=>[x[0]+Math.log10(1+x[1].w)*8,x[1],x[0]]).sort((a,b)=>b[0]-a[0]);
  hits=scored.slice(0,8).map(x=>x[1]);sel=0;
  /* words: an exact word goes first unless a voice has exactly that name; the index loads on the first query */
  if(q.length>=2&&/^[a-z]+$/.test(q)){
    if(window.REL_WORDS){const I=wordIndex(),wh=[];if(I.map.has(q))wh.push({t:'w',f:q,n:I.W.words[I.map.get(q)][1],exact:1});
      for(const w of I.W.words){if(wh.length>=3)break;if(w[0]!==q&&w[0].startsWith(q))wh.push({t:'w',f:w[0],n:w[1],exact:0});}
      if(wh.length)hits=scored.filter(x=>x[2]>=300).slice(0,8).map(x=>x[1]);   // a real word beats loose fuzzy name matches
      const exactVoice=hits.length&&hits[0].t==='v'&&norm(hits[0].n)===q,at=wh.length&&wh[0].exact?(exactVoice?1:0):Math.min(2,hits.length);
      hits.splice(at,0,...wh);hits=hits.slice(0,9);}
    else loadWords().then(()=>{if(norm($('#search').value)===q)search();}).catch(()=>{});}
  if(window.REL_PLAY&&REL_PLAY.hits){const ph=REL_PLAY.hits(q);if(ph.length)hits=hits.slice(0,9-ph.length).concat(ph);}
  box.innerHTML=hits.length?hits.map((h,k)=>h.t==='play'?`<button class="res${k===sel?' sel':''}" data-k="${k}"><span class="kind">Play</span><span class="nm">${esc(h.n)}</span><span class="meta">${fmt(h.c)} conversations</span></button>`:h.t==='w'?`<button class="res${k===sel?' sel':''}" data-k="${k}"><span class="kind">Word</span><span class="nm read">${esc(h.f)}</span><span class="meta">${fmt(h.n)} times</span></button>`:h.t==='v'?`<button class="res${k===sel?' sel':''}" data-k="${k}"><span class="dot" style="color:${RC[V[h.i].r]}"></span><span class="nm">${esc(h.n)}</span><span class="meta">${hits.filter(x=>x.t==='v'&&x.n===h.n).length>1?esc(whereOf(h.i))+' · ':''}${V[h.i].w?fmt(V[h.i].w)+' words':'spoken to '+V[h.i].heard+'×'}</span></button>`
    :`<button class="res${k===sel?' sel':''}" data-k="${k}"><span class="kind">${h.t==='voc'?'Vocation':'Book'}</span><span class="nm">${esc(h.n)}</span><span class="meta">filter</span></button>`).join(''):'<div class="res"><span class="meta">No voice matches. Try a shorter name.</span></div>';
  box.classList.add('open');}
function choose(h){if(!h)return;$('#results').classList.remove('open');$('#search').value='';$('#search').blur();
  if(h.t==='play'){if(!REL_PLAY.start(h.scope,{paused:true}))REL_PLAY.openPicker();return;}
  if(h.t==='w'){enterWord([h.f],true,h.f);}else if(h.t==='v'){openVoice(h.i);}else if(h.t==='voc'){st.voc=new Set([h.i]);renderFilters();apply();$('#rail').classList.remove('closed');}
  else{st.books=new Set([h.i]);st.test='all';renderFilters();apply();$('#rail').classList.remove('closed');}}
$('#search').addEventListener('input',search);
$('#search').addEventListener('keydown',e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();sel=(sel+(e.key==='ArrowDown'?1:-1)+hits.length)%Math.max(1,hits.length);
    document.querySelectorAll('.res').forEach((r,k)=>r.classList.toggle('sel',k===sel));}
  else if(e.key==='Enter'){e.preventDefault();choose(hits[sel]);}else if(e.key==='Escape'){$('#search').value='';search();$('#search').blur();}});
$('#results').addEventListener('mousedown',e=>{const b=e.target.closest('[data-k]');if(b){e.preventDefault();choose(hits[+b.dataset.k]);}});
$('#search').addEventListener('blur',()=>setTimeout(()=>$('#results').classList.remove('open'),150));

/* ── word search: the index (words.js) loads on the first word query ── */
let WI=null,wLoad=null;
function loadWords(){if(window.REL_WORDS)return Promise.resolve();if(wLoad)return wLoad;
  wLoad=new Promise((res,rej)=>{window.__relWordsReady=res;const sc=document.createElement('script');sc.src='words.js';sc.onerror=()=>{wLoad=null;rej(new Error('words.js missing'));};document.head.appendChild(sc);});return wLoad;}
function wordIndex(){if(WI)return WI;const W=window.REL_WORDS,vb=[],vc=[],vv=[];
  W.verses.forEach(([b,chs])=>chs.forEach(([c,runs])=>runs.split(',').forEach(r=>{const [a,z]=r.split('-').map(Number),end=isNaN(z)?a:z;for(let v=a;v<=end;v++){vb.push(b);vc.push(c);vv.push(v);}})));
  const ov=new Map();let prev=0;W.spanVerses.split(',').forEach((t,si)=>{if(t==='x')return;const [d,l]=t.split('.');const lo=prev+parseInt(d,36),hi=lo+parseInt(l,36);prev=lo;
    for(let v=lo;v<=hi;v++){let a=ov.get(v);if(!a)ov.set(v,a=[]);a.push(si);}});
  WI={W,vb,vc,vv,ov,map:new Map(W.words.map((w,k)=>[w[0],k])),cache:new Map()};return WI;}
function postings(form){const I=wordIndex(),k=I.map.get(form);if(k===undefined)return [];if(I.cache.has(form))return I.cache.get(form);
  const out=[];let v=0;I.W.words[k][3].split(',').forEach(t=>{const m=t.match(/^([0-9a-z]+)(?:\.([0-9a-z]+))?(?::([0-9a-z]+))?$/);if(!m)return;v+=parseInt(m[1],36);
    const slot=m[2]?parseInt(m[2],36):0,n=m[3]?parseInt(m[3],36):1,si=slot?((I.ov.get(v)||[])[slot-1]??-1):-1;out.push([v,si,n]);});
  I.cache.set(form,out);return out;}
function computeWord(forms,base){const I=wordIndex(),cnt=new Float32Array(V.length),heard=new Float32Array(V.length),pc=new Map(),books=new Map(),div=new Map(),role=[0,0,0,0],gen={F:0,M:0,U:0},sph=[0,0,0,0,0,0,0],occ=[];let total=0;
  forms.forEach(f=>{const k=I.map.get(f);if(k===undefined)return;I.W.words[k][2].forEach((x,j)=>sph[j]+=x);
    postings(f).forEach(([vi,si,n])=>{total+=n;occ.push([vi,si,n]);books.set(I.vb[vi],(books.get(I.vb[vi])||0)+n);
      if(si<0){role[0]+=n;return;}const sp=SP[si],spk=sp[0];role[sp[5]]+=n;if(sp[5]===1&&spk>=0)div.set(spk,(div.get(spk)||0)+n);
      if(spk>=0){cnt[spk]+=n;gen[V[spk].g]+=n;}
      sp[1].forEach(t=>{heard[t]+=n;if(spk>=0&&t!==spk){const e=pairOf.get(Math.min(spk,t)+'-'+Math.max(spk,t));if(e!==undefined)pc.set(e,(pc.get(e)||0)+n);}});});});
  occ.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const top=V.map((v,i)=>i).filter(i=>cnt[i]>0).sort((a,b)=>cnt[b]-cnt[a]);
  return {forms,base:base||forms[0],cnt,heard,pc,books,div,role,gen,sph,occ,total,top,maxCnt:Math.max(1,...cnt),maxPc:Math.max(1,...pc.values()),verses:new Set(occ.map(o=>o[0])).size};}
function enterWord(forms,open=true,base){return loadWords().then(()=>{const I=wordIndex(),fs=forms.filter(f=>I.map.has(f));if(!fs.length)return;
    WD=computeWord(fs,base||fs[0]);st.focus=-1;apply();if(S.home)S.home();if(open)openWord();})
  .catch(()=>{const box=$('#results');box.innerHTML='<div class="res"><span class="meta">Word search needs words.js beside this page.</span></div>';box.classList.add('open');});}
function exitWord(){WD=null;st.focus=-1;closePanel();apply();if(S.home)S.home();}
const verseRef=vi=>{const I=wordIndex(),v=I.vv[vi];return `${B[I.vb[vi]].n} ${I.vc[vi]}${v?':'+v:' (title)'}`;};
const verseUrl=vi=>{const I=wordIndex();return `https://www.bible.com/bible/116/${B[I.vb[vi]].u}.${I.vc[vi]}.${Math.max(1,I.vv[vi])}.NLT`;};
function occHTML(list,limit){const I=wordIndex();let lastB=-1;const key=vlist(occList(list));
  const rows=list.slice(0,limit).map(([vi,si,n],k)=>{const b=I.vb[vi],hd=b!==lastB?`<div class="bookhd">${esc(B[b].n)}</div>`:'';lastB=b;
    const spk=si>=0?SP[si][0]:-1,c=spk>=0?RC[V[spk].r]:'#AEBACB',aud=si>=0?SP[si][1].filter(t=>t!==spk).slice(0,2).map(t=>V[t].n).join(', '):'';
    return `${hd}<a class="occ" href="${verseUrl(vi)}" target="_blank" rel="noopener" data-vl="${key}" data-vi="${k}" style="--c:${c}"><b>${esc(verseRef(vi))}</b><span><i></i>${esc(spk>=0?V[spk].n:'Narration')}${aud?` <em>→ ${esc(aud)}</em>`:''}</span><small>${n>1?n+'× ':''}›</small></a>`;}).join('');
  return `<div class="occs">${rows}${list.length>limit?`<button class="btn more" data-word-all="1">Show all ${fmt(list.length)}</button>`:''}</div>`;}
function wordList(ids,val,mx){return `<div class="plist">${ids.map(i=>`<button class="pr" data-voice="${i}"><span class="nm" style="color:${RC[V[i].r]}"><i></i><span style="color:#EEF3EF">${esc(V[i].n)}</span></span><span class="ct">${fmt(val[i])}</span><span class="bars"><span style="width:${val[i]/mx*100}%;background:${RC[V[i].r]}"></span></span></button>`).join('')}</div>`;}
function openWord(showAll=false){if(!WD)return;const I=wordIndex();openState={t:'w'};
  const cands=I.W.words.filter(w=>w[0].startsWith(WD.base)).slice(0,12),t=Math.max(1,WD.total),r=WD.role;
  const top=WD.top.slice(0,12),hearers=V.map((v,i)=>i).filter(i=>WD.heard[i]>0).sort((a,b)=>WD.heard[b]-WD.heard[a]).slice(0,8);
  const women=WD.top.filter(i=>V[i].g==='F'),pairs=[...WD.pc.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8),sj=window.SPHERES_LOGIC.main(D,WD.sph),sphT=Math.max(1,WD.sph.reduce((a,b)=>a+b,0));
  const ins=[];if(top[0]!==undefined)ins.push(`${V[top[0]].n} says it most: ${fmt(WD.cnt[top[0]])} times (${Math.round(100*WD.cnt[top[0]]/t)}%)`);
  // the red (God) colour is several voices (God, Jesus…): name them so the figure matches the list below
  const dv=[...WD.div.entries()].sort((a,b)=>b[1]-a[1]),dn=dv.map(([i,n])=>`${V[i].n} ${fmt(n)}`);
  const godTxt=!r[1]?'God never says it':dv.length<2?`${dv.length?V[dv[0][0]].n:'God'} says it ${fmt(r[1])} time${r[1]>1?'s':''}`:`${dn.slice(0,-1).join(', ')} and ${dn[dn.length-1]} say it`;
  ins.push(`${godTxt} · people ${fmt(r[2]+r[3])} · the narrator ${fmt(r[0])}`);
  ins.push(women.length?`Women say it ${fmt(WD.gen.F)} time${WD.gen.F>1?'s':''}: ${women.slice(0,4).map(i=>V[i].n).join(', ')}`:'No woman in the Bible says it');
  if(hearers[0]!==undefined)ins.push(`Most often said to ${V[hearers[0]].n} (${fmt(WD.heard[hearers[0]])} times)`);
  if(sj>=0)ins.push(`${Math.round(100*WD.sph[sj]/t)}% of its uses touch ${SPHN[sj].toLowerCase()}`);
  const roles=[[r[0],'#AEBACB','Narration'],[r[1],'#FF5A45','God'],[r[2],'#46D9A0','Main characters'],[r[3],'#6BA9FF','Everyone else']],gt=Math.max(1,WD.gen.F+WD.gen.M+WD.gen.U);
  const gens=[[WD.gen.F,'#F2A7C3','Women'],[WD.gen.M,'#9CC3FF','Men'],[WD.gen.U,'#B9C4BF','Unspecified (God, groups, angels)']];
  const seg=(arr,tot)=>`<div class="sphbar">${arr.map(([x,c,l])=>x?`<span style="flex:${x};background:${c}" title="${l}"></span>`:'').join('')}</div><div class="sphkey">${arr.filter(a=>a[0]).map(([x,c,l])=>`<span><i style="background:${c}"></i>${l} ${Math.round(100*x/tot)}%</span>`).join('')}</div>`;
  const html=`<div class="p-kicker" style="--c:#F2EAE0"><i></i>Word</div><h2 class="p-name">“${esc(WD.base)}”</h2>
    ${cands.length>1?`<div class="chips fchips">${cands.map(w=>`<button class="chip${WD.forms.includes(w[0])?' on':''}" data-form="${esc(w[0])}" style="--c:#F2EAE0"><i></i>${esc(w[0])} <span class="n">${fmt(w[1])}</span></button>`).join('')}</div><p class="hint-s">Tap a form to include it</p>`:''}
    ${statHTML([[WD.total,'times'],[WD.top.length,'voices say it'],[WD.verses,'verses'],[WD.books.size,'books']])}
    <div class="ins" style="--c:#F2EAE0">${ins.map(x=>`<div class="in">${esc(x)}</div>`).join('')}</div>
    ${top.length?`<div class="sec"><h5>Who says it <em>times</em></h5>${wordList(top,WD.cnt,WD.cnt[top[0]])}</div>`:''}
    ${hearers.length?`<div class="sec"><h5>Who hears it <em>times</em></h5>${wordList(hearers,WD.heard,WD.heard[hearers[0]])}</div>`:''}
    <div class="sec"><h5>Who is speaking</h5>${seg(roles,t)}</div>
    ${WD.gen.F+WD.gen.M+WD.gen.U?`<div class="sec"><h5>Women and men <em>of the speakers</em></h5>${seg(gens,gt)}</div>`:''}
    <div class="sec"><h5>Spheres of life <em>share of its uses</em></h5>${sphBar(WD.sph,WD.total)}</div>
    <div class="sec"><h5>Where it appears</h5>${bookStrip([...WD.books.entries()],'#F2EAE0')}</div>
    ${pairs.length?`<div class="sec"><h5>Said from one to another</h5><div class="plist">${pairs.map(([e,n])=>{const p=P[e];return `<button class="pr" data-pair="${e}"><span class="nm"><span style="color:${RC[V[p.a].r]}">${esc(V[p.a].n)}</span>&nbsp;⇄&nbsp;<span style="color:${RC[V[p.b].r]}">${esc(V[p.b].n)}</span></span><span class="ct">${n}</span></button>`;}).join('')}</div></div>`:''}
    <div class="sec"><h5>Every time it appears <em>tap to read the verse</em></h5>${occHTML(WD.occ,showAll?1e9:60)}</div>
    <div class="actions"><button class="btn" data-act="clearword">Clear the word</button><button class="btn" data-act="link">Copy link</button></div>`;
  openPanel(html,'#F2EAE0');animateCounts();writeHash();}
function wordSectionVoice(i){const mine=WD.occ.filter(o=>o[1]>=0&&SP[o[1]][0]===i),said=mine.reduce((a,o)=>a+o[2],0),hl=WD.occ.filter(o=>o[1]>=0&&SP[o[1]][1].includes(i)),hd=hl.reduce((a,o)=>a+o[2],0);
  if(!said&&!hd)return `<div class="sec wordsec"><h5>“${esc(WD.base)}”</h5><div class="empty">${esc(V[i].n)} never says or hears it.</div></div>`;
  const to=new Map();mine.forEach(([vi,si,n])=>SP[si][1].forEach(t=>{if(t!==i)to.set(t,(to.get(t)||0)+n);}));
  return `<div class="sec wordsec"><h5>“${esc(WD.base)}” in their words <em>${fmt(said)} said · ${fmt(hd)} heard</em></h5>
    ${to.size?`<div class="tags">${[...to.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([t,n])=>`<span class="tag">to ${esc(V[t].n)} · ${n}</span>`).join('')}</div>`:''}${occHTML(mine.length?mine:hl,20)}</div>`;}
function wordSectionPair(e){const p=P[e],l=WD.occ.filter(o=>{if(o[1]<0)return false;const sp=SP[o[1]];return (sp[0]===p.a&&sp[1].includes(p.b))||(sp[0]===p.b&&sp[1].includes(p.a));});
  return `<div class="sec wordsec"><h5>“${esc(WD.base)}” between them <em>${fmt(l.reduce((a,o)=>a+o[2],0))} times</em></h5>${l.length?occHTML(l,20):'<div class="empty">They never use it with each other.</div>'}</div>`;}

/* ── hover tooltip and clicks from the scene ── */
const tip=$('#tip');
if(S.onHover)S.onHover((h,m)=>{if(!h||!m){tip.classList.remove('on');return;}
  if(h.t==='v'){const v=V[h.i],top=adj[h.i].slice().sort((a,b)=>pw(b)-pw(a))[0];
    tip.innerHTML=`<b style="color:${RC[v.r]}">${esc(v.n)}</b>${R1[v.r]} · ${v.w?fmt(v.w)+' words':'spoken to '+v.heard+' times'}${top!==undefined?`<br><em>Most with ${esc(V[other(top,h.i)].n)} (${pw(top)})</em>`:''}`;}
  else{const p=P[h.i],j=window.SPHERES_LOGIC.main(D,p.sph),pw=p.wab+p.wba;tip.innerHTML=`<b>${esc(V[p.a].n)} ⇄ ${esc(V[p.b].n)}</b>${p.ab+p.ba} speeches · ${fmt(pw)} words${j>=0?`<br><em>Most tagged: ${SPHN[j].toLowerCase()} (${Math.round(100*Math.min(1,p.sph[j]/Math.max(1,pw)))}% of words)</em>`:''}`;}
  const x=Math.min(innerWidth-300,m.x+16),y=Math.min(innerHeight-90,m.y+16);tip.style.transform=`translate(${x}px,${y}px)`;tip.classList.add('on');});
const clickFn=h=>{if(!h){if(mobile()&&panel.classList.contains('open'))closePanel();return;}if(h.t==='v')openVoice(h.i);else openPair(h.i);};
if(S.onClick)S.onClick(clickFn);

/* ── panel helpers ── */
const panel=$('#panel'),pb=$('#pbody');
const mobile=()=>innerWidth<900;
function insets(){if(!S.setInsets)return;const desk=!mobile(),open=panel.classList.contains('open');
  const top=$('#top').getBoundingClientRect().bottom;
  S.setInsets(desk&&!$('#rail').classList.contains('closed')?346:0,desk&&open&&!panel.classList.contains('wide')?Math.min(596,innerWidth*.45):0,!desk&&open?Math.max(0,innerHeight-panel.getBoundingClientRect().top):0,top);}
/* the phone's Back gesture (and the browser's back button) closes the panel instead of leaving the page */
function openPanel(html,c){pb.innerHTML=html;pb.scrollTop=0;panel.style.setProperty('--c',c||'#46D9A0');
  if(!panel.classList.contains('open')&&!(history.state&&history.state.svp)){try{history.pushState({svp:1},'',location.href);}catch(e){}}
  panel.classList.add('open');$('#intro').classList.add('gone');$('#tip').classList.remove('on');setTimeout(insets,60);setTimeout(insets,520);}
function closePanel(fromPop){if(!panel.classList.contains('open'))return;panel.classList.remove('open','full');openState=null;syncExp();
  if(!fromPop&&history.state&&history.state.svp){try{history.back();}catch(e){}}else writeHash();insets();}
addEventListener('popstate',()=>{if(vidSkipPop){vidSkipPop=false;return;}if(vidEl.classList.contains('open')){closeVideo(true);return;}if(vSkipPop){vSkipPop=false;return;}if(vEl.classList.contains('open')){closeVerse(true);return;}if(panel.classList.contains('open'))closePanel(true);});
/* grab handle: tap to expand or shrink, swipe down to close */
(()=>{const g=panel.querySelector('.grab');let y0=null;
  g.addEventListener('pointerdown',e=>{y0=e.clientY;g.setPointerCapture(e.pointerId);});
  g.addEventListener('pointerup',e=>{if(y0===null)return;const dy=e.clientY-y0;y0=null;
    if(dy>60){if(panel.classList.contains('full'))panel.classList.remove('full');else closePanel();}
    else if(dy<-40)panel.classList.add('full');else panel.classList.toggle('full');syncExp();setTimeout(insets,480);});})();
panel.querySelector('.x').onclick=()=>{closePanel();if(mobile()&&st.focus>=0)S.flyTo&&S.flyTo(st.focus,2.2);};
/* ── verse pop-up: the verse in place, every voice in its colour ──
   Words: Tyndale's NLT API, fetched as a verse opens (anonymous use: up to 50 verses a request and 500
   requests a day per visitor; Tyndale closes the API on 1 January 2027). Colours: runs.js, SourceView's
   speaker runs per verse, matched to the words (it holds no text). If the API can't be reached, the
   pop-up shows the speech excerpt the page already holds and a Bible.com link. */
const NLT_KEY='TEST',NLT_END=Date.UTC(2027,0,1);
const OSIS={Gen:'Gen',Exo:'Exod',Lev:'Lev',Num:'Num',Deu:'Deut',Jos:'Josh',Jdg:'Judg',Rut:'Ruth','1Sa':'1Sam','2Sa':'2Sam','1Ki':'1Kgs','2Ki':'2Kgs','1Ch':'1Chr','2Ch':'2Chr',Ezr:'Ezra',Neh:'Neh',Est:'Esth',Job:'Job',Psa:'Ps',Pro:'Prov',Ecc:'Eccl',SoS:'Song',Isa:'Isa',Jer:'Jer',Lam:'Lam',Eze:'Ezek',Dan:'Dan',Hos:'Hos',Joe:'Joel',Amo:'Amos',Oba:'Obad',Jon:'Jonah',Mic:'Mic',Nah:'Nah',Hab:'Hab',Zep:'Zeph',Hag:'Hag',Zec:'Zech',Mal:'Mal',
  Mat:'Matt',Mar:'Mark',Luk:'Luke',Joh:'John',Act:'Acts',Rom:'Rom','1Co':'1Cor','2Co':'2Cor',Gal:'Gal',Eph:'Eph',Php:'Phil',Col:'Col','1Th':'1Thes','2Th':'2Thes','1Ti':'1Tim','2Ti':'2Tim',Tit:'Titus',Phm:'Phlm',Heb:'Heb',Jam:'Jas','1Pe':'1Pet','2Pe':'2Pet','1Jn':'1Jn','2Jn':'2Jn','3Jn':'3Jn',Jud:'Jude',Rev:'Rev'};
const vEl=$('#verse'),vScroll=vEl.querySelector('.vscroll'),VLS=new Map(),RP=[],NLTC=new Map();
let vlN=0,VL=null,VI=0,vTok=0,vSkipPop=false,vRet=null,rLoad=null;
/* lists the pop-up can step through: each link carries data-vl (its list) and data-vi (its place in it) */
const vlist=o=>{const k='L'+(++vlN);VLS.set(k,o);if(VLS.size>80)VLS.delete(VLS.keys().next().value);return k;};
const spanItem=(si,hl)=>{const s=SP[si],m=s&&String(s[3]).match(/^(\d+):(\d+)(?:\s*[-–]\s*(\d+))?/);return m?{b:s[2],c:+m[1],v1:+m[2],v2:Math.max(+m[2],+(m[3]||m[2])),si,hl}:null;};
const occList=list=>{const hl=WD?new Set(WD.forms):null;return {label:WD?`“${WD.base}”`:'Verses',n:list.length,item:k=>{const I=wordIndex(),[vi,si]=list[k];return {b:I.vb[vi],c:I.vc[vi],v1:I.vv[vi],v2:I.vv[vi],si,hl};}};};
const spanList=(sis,label)=>{const hl=WD?new Set(WD.forms):null;return {label,n:sis.length,item:k=>spanItem(sis[k],hl)};};
const bookByName=n=>{const f=x=>x.toLowerCase().replace(/[^a-z0-9]/g,'').replace(/s$/,''),t=f(n);return B.findIndex(b=>{const u=f(b.n);return u===t||u.startsWith(t)||t.startsWith(u);});};
const devItem=d=>{const si=d.spans&&d.spans.length?d.spans[0]:-1,m=String(d.r).match(/^(.+?)\s+(\d+)[:.](?:(\d+)|title)[a-z]?(?:\s*[-–]\s*(\d+))?/i);if(!m)return null;
  const b=si>=0?SP[si][2]:bookByName(m[1]);if(b<0)return null;const v1=m[3]?+m[3]:0;return {b,c:+m[2],v1,v2:m[4]?Math.max(v1,+m[4]):v1,si,hl:null,dev:d};};
const devList=ds=>({label:'Sphere key passages',n:ds.length,item:k=>devItem(ds[k])});
const bcUrl=it=>`https://www.bible.com/bible/116/${B[it.b].u}.${it.c}.${Math.max(1,it.v1)}.NLT`;

/* speaker runs: per verse, [speech or -1 for narration, word count, first two letters of the run's first word] */
function loadRuns(){if(window.REL_RUNS)return Promise.resolve();if(rLoad)return rLoad;
  rLoad=new Promise((res,rej)=>{window.__relRunsReady=res;const sc=document.createElement('script');sc.src='runs.js';sc.onerror=()=>{rLoad=null;rej(new Error('runs.js missing'));};document.head.appendChild(sc);});return rLoad;}
function runsFor(b,c,v){const R=window.REL_RUNS;if(!R)return null;
  if(!RP[b]){const m=new Map();let ch=0;(R.b[b]||'').split(';').forEach(t=>{if(!t)return;if(t[0]==='@'){ch=parseInt(t.slice(1),36);return;}
      const q=t.indexOf('='),r=t.slice(q+1);
      m.set(ch+'.'+parseInt(t.slice(0,q),36),r.includes('.')?r.split(',').map(x=>{const d=x.indexOf('.'),sl=x.indexOf('/');return [d>0?parseInt(x.slice(0,d),36):-1,parseInt(x.slice(d+1,sl<0?x.length:sl),36),sl<0?'':x.slice(sl+1)];}):[[parseInt(r,36),0,'']]);});
    RP[b]=m;}
  return RP[b].get(c+'.'+v)||null;}

/* Tyndale's passage HTML -> Map("chapter.verse" -> text); poetry lines kept as \n, a psalm's title as verse 0 */
function flatText(el){let s='';(function walk(n){n.childNodes.forEach(k=>{if(k.nodeType===3){s+=k.nodeValue.replace(/\s+/g,' ');return;}if(k.nodeType!==1)return;
    const blk=/^(P|DIV|LI)$/.test(k.tagName),line=blk&&/poet|selah/.test(k.className);s+=line?'\n':blk?' ':'';walk(k);s+=line?'\n':blk?' ':'';});})(el);
  return s.split('\n').map(l=>l.replace(/ +/g,' ').trim()).filter(Boolean).join('\n');}
/* split at the verse markers first: Tyndale's paragraphs stay open across verses, and parsed as one
   document the browser would nest each verse inside the one before it */
function parseNLT(html){const out=new Map(),re=/<verse_export\b([^>]*)>([\s\S]*?)<\/verse_export>/g;let m;
  while((m=re.exec(html))){const c=+((m[1].match(/\bch="(\d+)"/)||[])[1]),v=+((m[1].match(/\bvn="(\d+)"/)||[])[1]);if(!c||isNaN(v))continue;
    const tp=document.createElement('template');tp.innerHTML=m[2];const ve=tp.content;
    ve.querySelectorAll('.tn,.a-tn,.vn,h1,h2,h3,h4,h5,.chapter-number,.subhead').forEach(n=>n.remove());
    ve.querySelectorAll('.sc,.red-sc').forEach(n=>{n.textContent=n.textContent.toUpperCase();});
    const t=ve.querySelector('.psa-title');if(t){out.set(c+'.0',flatText(t));t.remove();}
    out.set(c+'.'+v,flatText(ve));}
  return out;}
function fetchNLT(b,c,a,z){const o=OSIS[B[b].c];if(!o||Date.now()>=NLT_END)return Promise.reject(new Error('unavailable'));
  const ref=`${o}.${c}.${a}-${z}`;if(NLTC.has(ref))return NLTC.get(ref);
  const ctl=typeof AbortController==='function'?new AbortController():null,tm=setTimeout(()=>ctl&&ctl.abort(),9000);
  const p=fetch(`https://api.nlt.to/api/passages?ref=${encodeURIComponent(ref)}&version=NLT&key=${NLT_KEY}`,ctl?{signal:ctl.signal}:{})
    .then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.text();}).then(parseNLT)
    .then(m=>{if(!m.size)throw new Error('no verses');return m;}).catch(e=>{NLTC.delete(ref);throw e;}).finally(()=>clearTimeout(tm));
  NLTC.set(ref,p);return p;}

/* paint one verse: tokens split like the dataset (apostrophes and dashes split words), runs placed by
   word count, or re-anchored on each run's first two letters where Tyndale's wording has changed */
const TOK=/[\p{L}\p{N}]+(?:[.,:]\p{N}+)*/gu,normW=w=>w.toLowerCase().replace(/[^0-9a-z]/g,'');
function colourVerse(text,runs,hl,st8){const toks=[...text.matchAll(TOK)].map(m=>({s:m.index,e:m.index+m[0].length,w:m[0]})),M=toks.length;
  const starts=[{si:runs?runs[0][0]:-1,t:0}];
  if(runs&&runs.length>1){const N=runs.reduce((a,r)=>a+r[1],0);let acc=0,shift=0;
    for(let k=1;k<runs.length;k++){acc+=runs[k-1][1];const prev=starts[starts.length-1].t;let pos=-1;
      if(M===N)pos=acc;
      else{const g=acc+shift,fp=runs[k][2];for(let d=0;d<=4&&pos<0;d++)for(const j of d?[g-d,g+d]:[g])if(j>prev&&j<M&&normW(toks[j].w).startsWith(fp)){pos=j;break;}
        if(pos<0)pos=Math.min(M,Math.max(prev+1,Math.round(acc*M/N)));shift=pos-acc;}
      starts.push({si:runs[k][0],t:pos});}}
  /* where each run starts in the text: an opening quote goes with the new speaker, closing punctuation stays behind */
  const cuts=starts.map((r,k)=>{if(!k)return 0;const t=toks[r.t];if(!t)return text.length;const pe=r.t>0?toks[r.t-1].e:0,ws=text.slice(pe,t.s).search(/\s/);return ws<0?t.s:pe+ws+1;});
  let html='';
  starts.forEach((r,k)=>{const a=cuts[k],z=k+1<cuts.length?cuts[k+1]:text.length;if(z<=a)return;
    const spk=r.si>=0?SP[r.si][0]:-1,v=spk>=0?V[spk]:null;let seg='',p=a;
    if(v&&spk!==st8.last){seg+=`<span class="vlab">${esc(v.n)}</span>`;st8.last=spk;}
    for(const t of toks){if(t.s<a)continue;if(t.s>=z)break;seg+=esc(text.slice(p,t.s));
      const caps=t.w.length>1&&/[A-Z]/.test(t.w)&&t.w===t.w.toUpperCase(),w=caps?`<span class="sc">${esc(t.w[0]+t.w.slice(1).toLowerCase())}</span>`:esc(t.w);
      seg+=hl&&hl.has(t.w.toLowerCase())?`<mark>${w}</mark>`:w;p=t.e;}
    seg+=esc(text.slice(p,z));
    html+=`<span class="r${v?'':' n'}" style="--c:${v?RC[v.r]:'var(--narr)'}"${v?` title="${esc(v.n)}"`:''}>${seg.replace(/\n/g,'<br>')}</span>`;});
  return html;}

function whoHTML(it){let h='';if(it.dev)h+=`<span class="dvt">${esc(it.dev.t)}${it.dev.yt?`<a class="btn wbtn" href="${esc(it.dev.yt)}" target="_blank" rel="noopener" data-yt="${esc(it.dev.yt)}" data-ytt="${esc(it.dev.t)}" data-yts="${esc(it.dev.r)}">▶ Watch the teaching</a>`:''}</span>`;
  if(it.si>=0){const s=SP[it.si],spk=s[0],v=V[spk],aud=s[1].filter(t=>t!==spk).slice(0,3).map(t=>V[t].n);
    if(v)h+=`<span style="--c:${RC[v.r]}"><i></i><b>${esc(v.n)}</b>${aud.length?`&nbsp;→ ${esc(aud.join(', '))}`:''}</span>`;}
  else if(!it.dev)h+=`<span style="--c:var(--narr)"><i></i><b>Narration</b></span>`;
  return h;}
function renderVerse(){const L=VL,k=VI,n=L.n,it=L.item(k),tok=++vTok,tx=$('#vtext');
  $('#vpos').textContent=n>1?`${L.label} · ${fmt(k+1)} of ${fmt(n)}`:L.label;
  $('#vprev').disabled=k<=0;$('#vnext').disabled=k>=n-1;vScroll.scrollTop=0;
  if(!it){$('#vref').textContent='';$('#vwho').innerHTML='';tx.innerHTML='<div class="vnote">This reference can’t be shown here.</div>';return;}
  const bn=B[it.b].n==='Psalms'?'Psalm':B[it.b].n,bc=bcUrl(it),spk=it.si>=0?SP[it.si][0]:-1;
  $('#vref').textContent=`${bn} ${it.c}${it.v1?`:${it.v1}${it.v2>it.v1?'–'+it.v2:''}`:' (title)'}`;
  vEl.querySelector('.vbox').style.setProperty('--c',spk>=0&&V[spk]?RC[V[spk].r]:'#F2EAE0');
  $('#vkick').innerHTML=`<i></i>${it.dev?'Sphere key passage':it.si>=0&&it.v2>it.v1?'Speech':'Verse'}`;
  $('#vwho').innerHTML=whoHTML(it);$('#vbc').href=bc;
  tx.innerHTML='<div class="vload" aria-label="Loading the verse"><i></i><i></i><i></i></div>';
  const a=Math.max(1,it.v1-1),cap=it.v2-a+2>45,z=cap?a+44:it.v2+1;
  Promise.all([fetchNLT(it.b,it.c,a,z),loadRuns().catch(()=>null)]).then(([m])=>{if(tok!==vTok)return;
    const st8={last:-1};let h='';
    m.forEach((text,key)=>{const v=+key.split('.')[1],tg=v>=it.v1&&v<=it.v2;
      h+=`<div class="vv${tg?' tg':' ctx'}${v?'':' ttl'}">${v?`<sup>${v}</sup>`:''}${colourVerse(text,runsFor(it.b,it.c,v),tg?it.hl:null,st8)}</div>`;});
    if(cap)h+=`<div class="vnote">This speech runs on to verse ${it.v2}. <a href="${bc}" target="_blank" rel="noopener">Keep reading on Bible.com ↗</a></div>`;
    tx.innerHTML=h;const t=tx.querySelector('.tg');if(t&&t.offsetTop>vScroll.clientHeight*.55)vScroll.scrollTop=t.offsetTop-70;})
  .catch(()=>{if(tok!==vTok)return;const s=it.si>=0?SP[it.si]:null,v=s?V[s[0]]:null;
    tx.innerHTML=`${s&&s[6]?`<div class="vv tg"><span class="r" style="--c:${v?RC[v.r]:'var(--narr)'}">“${esc(s[6])}”</span></div>`:''}<div class="vnote">${Date.now()>=NLT_END?'Tyndale closed its NLT API on 1 January 2027, so this shows the start of the speech only.':'Tyndale’s NLT service didn’t answer just now, so this shows the start of the speech only.'} <a href="${bc}" target="_blank" rel="noopener">Read the whole verse on Bible.com ↗</a></div>`;});}

function openVerse(key,k){const L=VLS.get(key);if(!L||!L.n)return;VL=L;VI=Math.max(0,Math.min(L.n-1,k));
  if(!vEl.classList.contains('open')){vRet=document.activeElement;vEl.classList.add('open');vEl.setAttribute('aria-hidden','false');$('#tip').classList.remove('on');
    try{history.pushState({svv:1},'',location.href);}catch(e){}}
  renderVerse();setTimeout(()=>{try{vEl.querySelector('.x').focus({preventScroll:true});}catch(e){}},40);}
/* closing goes back one step in history, so the phone's Back gesture and the ✕ do the same thing */
function closeVerse(fromPop){if(!vEl.classList.contains('open'))return;vEl.classList.remove('open');vEl.setAttribute('aria-hidden','true');vTok++;
  if(!fromPop&&history.state&&history.state.svv){vSkipPop=true;try{history.back();}catch(e){vSkipPop=false;}}
  if(vRet&&document.contains(vRet))try{vRet.focus({preventScroll:true});}catch(e){}}
const vStep=d=>{if(!VL)return;const k=VI+d;if(k<0||k>=VL.n)return;VI=k;renderVerse();};
$('#vprev').onclick=()=>vStep(-1);$('#vnext').onclick=()=>vStep(1);
vEl.querySelectorAll('[data-vclose]').forEach(b=>b.addEventListener('click',()=>closeVerse()));
/* a plain click opens the pop-up; Cmd/Ctrl/Shift-click still opens Bible.com in a new tab */
/* ── sphere teaching videos: a pop-up player at two-thirds of the window. Full screen is ours, on the
   player's frame (YouTube's own button is off), so the ✕ stays on screen: in full screen ✕ returns to
   the window, in the window ✕ closes. Back and Esc do the same. ── */
const vidEl=$('#video'),vidBox=vidEl.querySelector('.vidbox');let vidSkipPop=false,vidRet=null;
const ytId=u=>{const m=String(u||'').match(/(?:youtu\.be\/|[?&]v=|embed\/)([A-Za-z0-9_-]{11})/);return m?m[1]:null;};
const fsEl=()=>document.fullscreenElement||document.webkitFullscreenElement;
const vidIsFull=()=>!!fsEl()||vidBox.classList.contains('max');
function syncVid(){const on=vidIsFull();vidBox.classList.toggle('isfull',on);$('#vidfs').textContent=on?'⤡ Exit full screen':'⤢ Full screen';
  vidEl.querySelector('.vx').setAttribute('aria-label',on?'Exit full screen':'Close the video');}
function vidFull(on){if(on){const r=vidBox.requestFullscreen||vidBox.webkitRequestFullscreen;let p=null;
    try{p=r?r.call(vidBox):null;}catch(e){p=null;}if(!r)vidBox.classList.add('max');else if(p&&p.catch)p.catch(()=>{vidBox.classList.add('max');syncVid();});}
  else{vidBox.classList.remove('max');if(fsEl()){const x=document.exitFullscreen||document.webkitExitFullscreen;try{const q=x&&x.call(document);if(q&&q.catch)q.catch(()=>{});}catch(e){}}}
  syncVid();}
document.addEventListener('fullscreenchange',syncVid);document.addEventListener('webkitfullscreenchange',syncVid);
function openVideo(url,title,sub){const id=ytId(url);if(!id){window.open(url,'_blank','noopener');return;}
  $('#vidttl').textContent=title||'';$('#vidsub').textContent=sub||'';$('#vidyt').href=url;
  $('#vidframe').innerHTML=`<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1&fs=0" title="${esc(title||'Video')}" allow="autoplay; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  if(!vidEl.classList.contains('open')){vidRet=document.activeElement;vidEl.classList.add('open');vidEl.setAttribute('aria-hidden','false');$('#tip').classList.remove('on');
    try{history.pushState({svid:1},'',location.href);}catch(e){}}
  syncVid();setTimeout(()=>{try{vidEl.querySelector('.vx').focus({preventScroll:true});}catch(e){}},40);}
function closeVideo(fromPop){if(!vidEl.classList.contains('open'))return;if(vidIsFull())vidFull(false);
  vidEl.classList.remove('open');vidEl.setAttribute('aria-hidden','true');$('#vidframe').innerHTML='';
  if(!fromPop&&history.state&&history.state.svid){vidSkipPop=true;try{history.back();}catch(e){vidSkipPop=false;}}
  if(vidRet&&document.contains(vidRet))try{vidRet.focus({preventScroll:true});}catch(e){}}
$('#vidfs').onclick=()=>vidFull(!vidIsFull());
vidEl.querySelector('.vx').onclick=()=>{if(vidIsFull())vidFull(false);else closeVideo();};
vidEl.querySelectorAll('[data-vidclose]').forEach(b=>b.addEventListener('click',()=>closeVideo()));
/* a plain click plays in the pop-up; Cmd/Ctrl/Shift-click still opens YouTube */
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('[data-yt]');if(!a||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button)return;e.preventDefault();openVideo(a.dataset.yt,a.dataset.ytt,a.dataset.yts);});

/* ── the panel's expand button: full window or side panel on desktop, full or half height on a phone ── */
const expBtn=panel.querySelector('.exp');
const panelBig=()=>mobile()?panel.classList.contains('full'):panel.classList.contains('wide');
function syncExp(){const on=panelBig();expBtn.classList.toggle('on',on);expBtn.setAttribute('aria-label',on?'Shrink the panel':'Expand the panel to the full window');
  expBtn.title=on?(mobile()?'Back to half height (E)':'Back to the side panel (E)'):(mobile()?'Expand to full height (E)':'Expand to the full window (E)');}
expBtn.onclick=()=>{panel.classList.toggle(mobile()?'full':'wide',!panelBig());syncExp();setTimeout(insets,60);setTimeout(insets,560);};
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('[data-vl]');if(!a||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button)return;e.preventDefault();openVerse(a.dataset.vl,+a.dataset.vi);});
let openState=null;
function statHTML(items){return `<div class="stats">${items.map(([n,l])=>`<div class="st"><b data-count="${n}">0</b><span>${l}</span></div>`).join('')}</div>`;}
function animateCounts(){pb.querySelectorAll('[data-count]').forEach(el=>{const t=+el.dataset.count,t0=performance.now();(function f(now){const p=Math.min(1,(now-t0)/1100),e=1-Math.pow(1-p,3);el.textContent=fmt(t*e);if(p<1)requestAnimationFrame(f);})(t0);});}
function cloudHTML(words,color){if(!words||!words.length)return '<div class="empty">Too few words for a word cloud.</div>';
  const max=words[0][1],min=words[words.length-1][1];const list=words.slice(0,26).map((w,k)=>[w,k]).sort((a,b)=>((a[1]*7919)%13)-((b[1]*7919)%13));
  return `<div class="cloud">${list.map(([w,k])=>{const s=max===min?1:(Math.sqrt(w[1])-Math.sqrt(min))/(Math.sqrt(max)-Math.sqrt(min));
    return `<span style="font-size:${(15+s*25).toFixed(1)}px;color:${color};opacity:0;filter:saturate(${.5+s*.8});animation-delay:${(k*35)}ms;--o:${(.55+s*.45).toFixed(2)}">${esc(w[0])}</span>`;}).join('')}</div>`;}
function roseSVG(sph,total,c){const tot=Math.max(1,total),R0=18,R1=92;let s='';
  sph.forEach((x,k)=>{const share=Math.min(1,x/tot),r=R0+(R1-R0)*Math.sqrt(share),a0=(k/7)*Math.PI*2-Math.PI/2-.36,a1=a0+.72,am=(a0+a1)/2;
    const P1=[100+R0*Math.cos(a0),100+R0*Math.sin(a0)],P2=[100+r*Math.cos(a0+.08),100+r*Math.sin(a0+.08)],P3=[100+r*Math.cos(a1-.08),100+r*Math.sin(a1-.08)],P4=[100+R0*Math.cos(a1),100+R0*Math.sin(a1)];
    s+=`<path d="M${P1} L${P2} A${r} ${r} 0 0 1 ${P3} L${P4} Z" fill="${SPHC[k]}" opacity="${.25+.7*share}" style="transform-origin:100px 100px;animation:wpop .8s ${k*70}ms var(--out) both"><title>${SPHN[k]}: ${Math.round(share*100)}%</title></path>`;
    const lr=R1+14;s+=`<text x="${100+lr*Math.cos(am)}" y="${100+lr*Math.sin(am)+4}" text-anchor="middle" style="font:700 9.5px Manrope,sans-serif;fill:#B9C4BF">${SPHN[k].slice(0,4)}</text>`;});
  return `<svg viewBox="-12 -12 224 224" width="200" height="200" aria-label="Sphere fingerprint">${s}<circle cx="100" cy="100" r="${R0-3}" fill="${c}" opacity=".9"/></svg>`;}
function bookStrip(books,c){const m=new Map(books),max=Math.max(1,...books.map(b=>b[1]));
  return `<div class="bookstrip" style="--c:${c}">${B.map((b,i)=>{const w=m.get(i)||0,h=w?Math.max(6,Math.sqrt(w/max)*100):0;return `<span class="${i>=NT0?'nt':''}" title="${esc(b.n)}${w?': '+fmt(w)+' words':''}" style="height:100%">${w?`<b style="height:${h}%;animation-delay:${i*8}ms"></b>`:''}</span>`;}).join('')}</div><div class="bsl"><span>Genesis</span><span>Malachi · Matthew</span><span>Revelation</span></div>`;}
function quote(si,c,label){if(si===null||si===undefined)return '';const s=SP[si],k=vlist(spanList([si],label));
  return `<div class="quote" style="--c:${c}">“${esc(s[6]||'…')}”<div class="ref"><span>${esc(label)} · ${esc(refText(si))} · ${fmt(s[4])} words</span><a href="${bibleUrl(si)}" target="_blank" rel="noopener" data-vl="${k}" data-vi="0">Read ›</a></div></div>`;}
function egoSVG(i,list){const c=RC[V[i].r],n=list.length;if(!n)return '';const mx=Math.max(...list.map(pw));let s='';
  list.forEach((e,k)=>{const j=other(e,i),a=(k/n)*Math.PI*2-Math.PI/2,x=100+78*Math.cos(a),y=100+78*Math.sin(a),w=.8+5*Math.sqrt(pw(e)/mx);
    s+=`<line x1="100" y1="100" x2="${x}" y2="${y}" stroke="${RC[V[j].r]}" stroke-opacity=".55" stroke-width="${w}" style="stroke-dasharray:120;stroke-dashoffset:120;animation:dash .9s ${k*45}ms var(--out) forwards"/>`;});
  list.forEach((e,k)=>{const j=other(e,i),a=(k/n)*Math.PI*2-Math.PI/2,x=100+78*Math.cos(a),y=100+78*Math.sin(a),r=4+7*Math.sqrt((V[j].w||1)/Math.max(1,V[i].w,V[j].w));
    s+=`<circle cx="${x}" cy="${y}" r="${Math.min(11,r)}" fill="${RC[V[j].r]}" style="cursor:pointer" data-pair="${e}"><title>${esc(V[j].n)}: ${pw(e)} speeches</title></circle>`;});
  return `<svg viewBox="0 0 200 200" width="200" height="200"><style>@keyframes dash{to{stroke-dashoffset:0}}</style>${s}<circle cx="100" cy="100" r="15" fill="${c}"/><circle cx="100" cy="100" r="24" fill="none" stroke="${c}" stroke-opacity=".35"/></svg>`;}
/* each sphere's share of the words (or uses): one bar per sphere, out of the same total as the rose and the insight
   lines. The research tags phrases and a phrase can touch several spheres, so the shares overlap and can add past 100%. */
function sphBar(sph,words){if(!sph.some(x=>x>0))return '<div class="empty">No sphere tags on these words.</div>';
  const sh=window.SPHERES_LOGIC.share(sph,words),ord=sh.map((x,k)=>[x,k]).filter(([x])=>x>0).sort((a,b)=>b[0]-a[0]);
  return `<div class="sphrows">${ord.map(([x,k])=>`<div class="sphrow"><span class="l">${SPHN[k]}</span><span class="b"><i style="width:${(100*x).toFixed(1)}%;background:${SPHC[k]}"></i></span><span class="v">${Math.max(1,Math.round(100*x))}%</span></div>`).join('')}</div>
    <p class="hint-s">Share of words touching each sphere. A phrase can speak to several spheres, so these add up to more than 100%.</p>`;}

/* ── voice panel ── */
function openVoice(i,fly=true){const v=V[i],c=RC[v.r];openState={t:'v',i};focus(i,fly);
  const eras=v.era.length?(v.era.length>1?`${EV[v.era[0]].label} – ${EV[v.era[v.era.length-1]].label}`:EV[v.era[0]].label):'';
  const tags=[G1[v.g],...v.nat,...v.voc.map(x=>D.vocations[x]),eras].filter(Boolean);
  /* every book they speak in, by name and in Bible order (a voice that never speaks: the books where they're spoken to) */
  const heardIn=v.books.length?[]:[...vBooks[i]].sort((x,y)=>x-y),bl=v.books.length?v.books:heardIn.map(b=>[b,0]);
  const booksHTML=bl.length?`<div class="vbooks"><b>${v.books.length?'Speaks in':'Spoken to in'} ${bl.length} book${bl.length>1?'s':''}</b>${bl.map(([b,w])=>`<span${w?` title="${fmt(w)} words"`:''}>${esc(B[b].n)}</span>`).join(' <i>·</i> ')}</div>`:'';
  const partners=adj[i].slice().sort((a,b)=>pw(b)-pw(a)),top=partners.slice(0,12),mx=Math.max(1,...top.map(pw));
  const plist=top.map(e=>{const j=other(e,i),p=P[e],out=p.a===i?p.ab:p.ba,inn=p.a===i?p.ba:p.ab;
    return `<button class="pr" data-pair="${e}"><span class="nm" style="color:${RC[V[j].r]}"><i></i><span style="color:#EEF3EF">${esc(V[j].n)}</span></span><span class="ct">${out}→ ←${inn}</span>
      <span class="bars"><span style="width:${out/mx*100}%;background:${c}"></span><span style="width:${inn/mx*100}%;background:${RC[V[j].r]};opacity:.6"></span></span></button>`;}).join('');
  const devs=(v.dev||[]).map(d=>D.devotions[d]).filter((d,k,a)=>a.findIndex(x=>x.id===d.id)===k).slice(0,8),dk=devs.length?vlist(devList(devs)):'';
  const html=`<div class="p-kicker" style="--c:${c}"><i></i>${R1[v.r]}${v.rank?` · #${v.rank} by words`:''}</div>
    <h2 class="p-name${v.n.length>22?' sm':''}">${esc(v.n)}</h2><div class="tags">${tags.map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</div>${booksHTML}
    ${statHTML([[v.w,'words spoken'],[v.sp,'speeches'],[v.heard,'times spoken to'],[adj[i].length,'conversation partners']])}
    <div class="playrow">${window.REL_PLAY&&REL_PLAY.canPlay({t:'voice',v:i})?`<button class="btn play-link" data-play="voice:${i}">▶ Play their conversations</button>`:''}<button class="btn" data-stand="${i}">Stand beside them</button></div>
    ${WD?wordSectionVoice(i):''}
    ${v.ins.length?`<div class="ins${WD?' sec':''}" style="--c:${c}">${v.ins.map(t=>`<div class="in">${esc(t)}</div>`).join('')}</div>`:''}
    ${top.length?`<div class="sec"><h5>Who they spoke with <em>speeches out → ← in</em></h5><div class="two"><div>${egoSVG(i,top)}</div><div class="plist">${plist}</div></div></div>`:''}
    ${v.w?`<div class="sec"><h5>Signature words</h5>${cloudHTML(v.cloud,c)}</div>
    <div class="sec"><h5>Sphere fingerprint <em>share of their words touching each sphere</em></h5><div class="two"><div>${roseSVG(v.sph,v.w,c)}</div><div>${sphBar(v.sph,v.w)}</div></div></div>
    <div class="sec"><h5>Where they speak</h5>${bookStrip(v.books,c)}</div>
    <div class="sec"><h5>First words</h5>${quote(v.first,c,'First heard')}</div>
    ${v.longest!==v.first?`<div class="sec"><h5>Longest speech</h5>${quote(v.longest,c,'Longest')}</div>`:''}`
    :`<div class="sec"><h5>Spoken to, never speaks</h5><div class="empty">${esc(v.n)} never speaks in the text, but is addressed ${v.heard} times by ${adj[i].length} voices.</div></div>`}
    ${devs.length?`<div class="sec"><h5>Sphere key passages <em>teaching by David Joel Hamilton</em></h5>${devs.map((d,j)=>{const k=SPH.indexOf(d.s),it=devItem(d);
      return `<div class="dev"><span class="sp" style="background:${k>=0?SPHC[k]:'#B9C4BF'}">${esc(d.s.slice(0,3).toUpperCase())}</span>${it?`<a class="tt" href="${bcUrl(it)}" target="_blank" rel="noopener" data-vl="${dk}" data-vi="${j}">${esc(d.t)}<small>${esc(d.r)} ›</small></a>`:`<span class="tt">${esc(d.t)}<small>${esc(d.r)}</small></span>`}${d.yt?`<a href="${esc(d.yt)}" target="_blank" rel="noopener" data-yt="${esc(d.yt)}" data-ytt="${esc(d.t)}" data-yts="${esc(SPHN[k]||d.s)} · ${esc(d.r)}">Watch ▶</a>`:''}</div>`;}).join('')}</div>`:''}
    <div class="actions"><button class="btn pri" data-act="focus">Focus in the constellation</button><button class="btn" data-act="link">Copy link</button></div>`;
  openPanel(html,c);animateCounts();writeHash();}

/* ── conversation panel ── */
function openPair(e,showAll=false){const p=P[e],A=V[p.a],Bv=V[p.b],ca=RC[A.r],cb=RC[Bv.r];openState={t:'e',i:e};
  if(st.focus!==p.a&&st.focus!==p.b)focus(p.a,false);
  const tot=Math.max(1,p.wab+p.wba),list=showAll?p.spans:p.spans.slice(0,36),pk=vlist(spanList(p.spans,`${A.n} ⇄ ${Bv.n}`));let lastBook=-1;
  const tl=list.map((si,k)=>{const s=SP[si],spk=s[0],isA=spk===p.a,c=isA?ca:cb,hd=s[2]!==lastBook?`<div class="bookhd">${esc(B[s[2]].n)}</div>`:'';lastBook=s[2];
    return `${hd}<div class="ln${isA?'':' r'}" style="--c:${c}"><div class="who">${esc(V[spk]?V[spk].n:'')} → ${esc(isA?Bv.n:A.n)}</div><div class="bub">${esc(s[6]||'…')}</div><div class="rf"><a href="${bibleUrl(si)}" target="_blank" rel="noopener" data-vl="${pk}" data-vi="${k}">${esc(refText(si))} ›</a> · ${fmt(s[4])} words</div></div>`;}).join('');
  const html=`<div class="p-kicker" style="--c:#F2EAE0"><i></i>Conversation</div>
    <div class="duo"><div class="who" style="--c:${ca}"><small>${R1[A.r]}</small><button data-voice="${p.a}"><b>${esc(A.n)}</b></button></div><div class="arr">⇄</div>
      <div class="who" style="--c:${cb}"><small>${R1[Bv.r]}</small><button data-voice="${p.b}"><b>${esc(Bv.n)}</b></button></div></div>
    ${statHTML([[p.ab,`${A.n.split(' ')[0]} → ${Bv.n.split(' ')[0]}`],[p.ba,`${Bv.n.split(' ')[0]} → ${A.n.split(' ')[0]}`],[p.wab+p.wba,'words between them'],[p.books.length,'books']])}
    ${window.REL_PLAY&&REL_PLAY.canPlay({t:'pair',v:p.a,w:p.b})?`<div class="playrow"><button class="btn play-link" data-play="pair:${p.a}.${p.b}">▶ Play their conversations</button></div>`:''}
    <div class="sec"><h5>Who does the talking</h5><div class="balance"><span style="flex:${p.wab||0.001};background:${ca}"></span><span style="flex:${p.wba||0.001};background:${cb}"></span></div>
      <div class="blab"><span>${esc(A.n)} ${Math.round(100*p.wab/tot)}%</span><span>${esc(Bv.n)} ${Math.round(100*p.wba/tot)}%</span></div></div>
    ${WD?wordSectionPair(e):''}
    ${p.ins.length?`<div class="ins sec" style="--c:${ca}">${p.ins.map(t=>`<div class="in">${esc(t)}</div>`).join('')}</div>`:''}
    <div class="sec"><h5>Spheres of life in this relationship <em>share of their words</em></h5>${sphBar(p.sph,p.wab+p.wba)}</div>
    <div class="sec"><h5>Words that define it</h5>${cloudHTML(p.cloud,ca)}</div>
    <div class="sec"><h5>The conversation <em>${p.spans.length} speeches, in Bible order</em></h5><div class="tl">${tl}
      ${!showAll&&p.spans.length>36?`<button class="btn more" data-more="${e}">Show all ${p.spans.length}</button>`:''}</div></div>
    <div class="actions"><button class="btn pri" data-voice="${p.a}">Open ${esc(A.n)}</button><button class="btn" data-voice="${p.b}">Open ${esc(Bv.n)}</button><button class="btn" data-act="link">Copy link</button></div>`;
  openPanel(html,ca);animateCounts();writeHash();}
pb.addEventListener('click',e=>{const t=e.target.closest('[data-pair],[data-voice],[data-act],[data-more],[data-form],[data-word-all]');if(!t)return;
  if(t.dataset.form!==undefined){const f=t.dataset.form,fs=WD.forms.includes(f)?WD.forms.filter(x=>x!==f):[...WD.forms,f];if(!fs.length)return;WD=computeWord(fs,WD.base);apply();openWord();return;}
  if(t.dataset.wordAll!==undefined){openWord(true);return;}
  if(t.dataset.act==='clearword'){exitWord();return;}
  if(t.dataset.pair!==undefined)openPair(+t.dataset.pair);else if(t.dataset.voice!==undefined)openVoice(+t.dataset.voice);
  else if(t.dataset.more!==undefined)openPair(+t.dataset.more,true);
  else if(t.dataset.act==='focus'&&openState&&openState.t==='v'){focus(openState.i);}
  else if(t.dataset.act==='link'){writeHash();navigator.clipboard&&navigator.clipboard.writeText(location.href).then(()=>{t.textContent='Link copied ✓';});}});

/* ── list view ── */
let sortKey='w',sortDir=-1;
function renderList(){const rows=V.map((v,i)=>i).filter(i=>okV[i]).sort((a,b)=>{const x=sortKey==='n'?V[a].n.localeCompare(V[b].n):sortKey==='pn'?adj[a].length-adj[b].length:V[a][sortKey]-V[b][sortKey];return x*sortDir;});
  $('#sheet-body').innerHTML=`<table><thead><tr>${[['n','Voice'],['r','Colour'],['g','Gender'],['w','Words'],['sp','Speeches'],['heard','Spoken to'],['pn','Partners']].map(([k,l])=>`<th data-sort="${k}">${l}${sortKey===k?(sortDir<0?' ↓':' ↑'):''}</th>`).join('')}</tr></thead>
    <tbody>${rows.slice(0,600).map(i=>{const v=V[i];return `<tr data-i="${i}"><td class="nm"><i style="color:${RC[v.r]}"></i>${esc(v.n)}</td><td>${R1[v.r]}</td><td>${G1[v.g]}</td><td>${fmt(v.w)}</td><td>${v.sp}</td><td>${v.heard}</td><td>${adj[i].length}</td></tr>`;}).join('')}</tbody></table>`;}
$('#sheet-body').addEventListener('click',e=>{const th=e.target.closest('th');if(th){const k=th.dataset.sort;if(k==='r'||k==='g')return;sortDir=sortKey===k?-sortDir:-1;sortKey=k;renderList();return;}
  const tr=e.target.closest('tr[data-i]');if(tr)openVoice(+tr.dataset.i);});
$('#btn-list').onclick=()=>{const s=$('#sheet');s.classList.toggle('open');$('#btn-list').classList.toggle('on',s.classList.contains('open'));if(s.classList.contains('open'))renderList();};
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{b.closest('section').classList.remove('open');b.closest('section').style.display=b.closest('#about')?'none':'';$('#btn-list').classList.remove('on');});

/* ── about ── */
const M=D.meta;
$('#about-body').innerHTML=`<h3>What you're looking at</h3><p>Every voice in the Bible as a star, and every pair of voices that speak to each other as a thread. A star's size is the number of words that voice speaks. Its colour is its role, as in SourceView Together: God (God, Jesus and the Spirit), the main characters, everyone else, and the narrator. Rings are people who are spoken to but never speak.</p>
  <h3>The numbers</h3><ul><li><b>${fmt(M.voices)}</b> voices: ${fmt(M.speakers)} who speak and ${fmt(M.voices-M.speakers)} who are only spoken to.</li><li><b>${fmt(M.speeches)}</b> speeches, each with a speaker and, for most, an audience.</li><li><b>${fmt(M.pairs)}</b> relationships between voices who speak to each other.</li><li><b>${fmt(M.words)}</b> words, each tagged to the spheres of life it speaks to.</li></ul>
  <h3>How it was made</h3><p>From the SourceView research: about 40,000 hours by 200+ researchers in 50 nations, who attributed every word of the New Living Translation to its speaker and audience and tagged it to seven spheres of society. The sphere key passages and their video teaching are by Nathaniel Baldock and David Joel Hamilton.</p>
  <h3>Word search</h3><p>Type any word (very common ones like "the" and "and" are left out) to light up who says it, who they say it to, where it appears and which spheres of life it touches. Tap a form such as "joyful" to fold it in. The word index records which words appear in which verse and speech, not their order, so it can't be used to rebuild the text. Words in book titles and introductions without a verse number aren't indexed.</p>
  <h3>Worth knowing</h3><ul><li>A quotation inside a speech stays with the speaker. Psalm 91 is the psalmist throughout, even where it quotes God.</li><li>Groups such as "The Disciples" and "The Crowd" count as voices.</li><li>SourceView Together counts 774 voices across its 365 stories; this page counts every speaker in the full dataset.</li><li>Quotations in the panels are short excerpts. Tap any reference to read the whole verse in place, every voice in its colour: the words come from Tyndale's NLT API, the colours from SourceView's word-level tags. Cmd- or Ctrl-click opens Bible.com instead.</li></ul>
  <p style="margin-top:18px;font-size:12.5px;color:var(--ink-3)">Scripture quotations are taken from the Holy Bible, New Living Translation, copyright © 1996, 2004, 2015 by Tyndale House Foundation. Used by permission of Tyndale House Publishers, Carol Stream, Illinois 60188. All rights reserved. Verse text in the pop-up is fetched from Tyndale's NLT API at api.nlt.to. Source: ${esc(M.source)}.</p>`;
$('#btn-about').onclick=()=>{const a=$('#about');a.style.display=a.style.display==='flex'?'none':'flex';};

/* ── links: #v=<id> or #p=<idA>.<idB>, plus filters ── */
/* the current filters as link parameters (Play's Share adds them so the shared run plays the same) */
function filterQuery(){const q=new URLSearchParams(),f0=fresh(),ser=(k,s)=>{const a=[...s].sort().join(',');if(a!==[...f0[k]].sort().join(','))q.set(k,a||'none');};
  ['roles','g','nat','sph','books','voc'].forEach(k=>ser(k,st[k]));if(st.test!=='all')q.set('test',st.test);if(st.era[0]||st.era[1]!==EV.length-1)q.set('era',st.era.join('-'));if(st.min)q.set('min',st.min);
  return q.toString();}
function writeHash(){const q=new URLSearchParams();if(openState&&openState.t==='v')q.set('v',V[openState.i].id);else if(openState&&openState.t==='e')q.set('p',V[P[openState.i].a].id+'.'+V[P[openState.i].b].id);
  else if(st.focus>=0)q.set('f',V[st.focus].id);
  const f0=fresh();const ser=(k,s)=>{const a=[...s].sort().join(',');if(a!==[...f0[k]].sort().join(','))q.set(k,a||'none');};
  ['roles','g','nat','sph','books','voc'].forEach(k=>ser(k,st[k]));if(WD){q.set('w',WD.forms.join(','));if(WD.base!==WD.forms[0])q.set('wb',WD.base);}if(st.test!=='all')q.set('test',st.test);if(st.era[0]||st.era[1]!==EV.length-1)q.set('era',st.era.join('-'));if(st.min)q.set('min',st.min);if(st.sc)q.set('sc',1);
  const h=q.toString();try{history.replaceState(history.state,'',h?'#'+h:location.pathname+location.search);}catch(e){}}
function readHash(){const q=new URLSearchParams(location.hash.slice(1));const num=['sph','books','voc'];
  ['roles','g','nat','sph','books','voc'].forEach(k=>{if(q.has(k)){const v=q.get(k);st[k]=new Set(v==='none'?[]:v.split(',').map(x=>num.includes(k)?+x:x));}});
  if(q.has('test'))st.test=q.get('test');if(q.has('era'))st.era=q.get('era').split('-').map(Number);if(q.has('min'))st.min=+q.get('min');if(q.has('sc'))st.sc=true;
  return q;}

/* ── keys ── */
document.addEventListener('keydown',e=>{if(window.REL_PLAY&&REL_PLAY.active())return;const typing=/INPUT|TEXTAREA/.test(document.activeElement.tagName);
  if(vidEl.classList.contains('open')){if(e.key==='Escape'){e.preventDefault();if(vidIsFull())vidFull(false);else closeVideo();}return;}
  if(vEl.classList.contains('open')){if(e.key==='Escape'){e.preventDefault();closeVerse();}else if(e.key==='ArrowLeft')vStep(-1);else if(e.key==='ArrowRight')vStep(1);return;}
  if(e.key==='/'&&!typing){e.preventDefault();$('#search').focus();return;}
  if(e.key==='Escape'){if(panel.classList.contains('open')){closePanel();return;}if($('#about').style.display==='flex'){$('#about').style.display='none';return;}
    if($('#sheet').classList.contains('open')){$('#sheet').classList.remove('open');return;}if(st.focus>=0)focus(-1);return;}
  if(typing)return;
  if(e.key==='f'||e.key==='F'){if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen().catch(()=>{});}
  if(e.key==='l'||e.key==='L')$('#btn-list').click();
  if((e.key==='e'||e.key==='E')&&panel.classList.contains('open'))expBtn.click();});
$('#btn-full').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen().catch(()=>{});};

/* ── bridge for Play mode (play-ui.js): filter state, apply, and "Explore" leaving the played cast lit ── */
function showCast(mask){const nt=new Float32Array(V.length),et=new Float32Array(P.length),pulse=[];
  V.forEach((v,i)=>{nt[i]=mask[i]?1:.03;});P.forEach((p,e)=>{if(mask[p.a]&&mask[p.b]){et[e]=1;pulse.push(e);}});
  if(S.setNodeTargets){S.setFocus(-1);S.setNodeTargets(nt);S.setEdgeTargets(et);S.setPulseEdges(pulse.sort((a,b)=>pw(b)-pw(a)));}}
window.REL_UI={filterQuery,get st(){return st;},okV,okE,apply,closePanel,showCast,writeHash,readHash,bookScope,openVoice,get onClick(){return clickFn;}};

/* ── start ── */
$('#intro-sub').textContent=`${fmt(M.speakers)} speakers · ${fmt(M.pairs)} relationships · ${fmt(M.speeches)} speeches`;
const q=readHash();renderFilters();apply(false);insets();addEventListener('resize',insets);
const goIntro=()=>$('#intro').classList.add('gone');setTimeout(goIntro,3600);addEventListener('pointerdown',goIntro,{once:true});
setTimeout(()=>{if(q.get('v')&&byId.has(q.get('v')))openVoice(byId.get(q.get('v')));
  else if(q.get('p')){const [a,b]=q.get('p').split('.').map(x=>byId.get(x));const e=P.findIndex(p=>(p.a===a&&p.b===b)||(p.a===b&&p.b===a));if(e>=0)openPair(e);}
  else if(q.get('f')&&byId.has(q.get('f'))&&!q.get('w'))focus(byId.get(q.get('f')));},q.toString()?2600:0);
if(q.get('w'))setTimeout(()=>enterWord(q.get('w').split(','),!q.get('v')&&!q.get('p'),q.get('wb')||undefined),q.get('v')||q.get('p')?1200:2400);
if(S.failed){document.body.insertAdjacentHTML('beforeend','<div class="glass" style="position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);padding:20px 24px;border-radius:16px;z-index:30;max-width:420px;font:600 14px/1.5 Manrope,sans-serif">This browser can\'t show the 3D view. Use the List button to explore every voice.</div>');}
})();
