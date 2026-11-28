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
const okV=new Uint8Array(V.length),okE=new Uint8Array(P.length);
function bookScope(){if(st.books.size)return st.books;if(st.test==='all')return null;const s=new Set();B.forEach((b,i)=>{if((st.test==='nt')===(i>=NT0))s.add(i);});return s;}
function apply(push=true){
  const bs=bookScope(),fullEra=st.era[0]===0&&st.era[1]===EV.length-1;
  V.forEach((v,i)=>{let ok=st.roles.has(v.r)&&st.g.has(v.g)&&v.nat.some(n=>st.nat.has(n))&&v.w>=MINW[st.min];
    if(ok&&st.voc.size)ok=v.voc.some(x=>st.voc.has(x));
    if(ok&&!fullEra)ok=v.era.some(x=>x>=st.era[0]&&x<=st.era[1]);
    if(ok&&st.sph.size){const j=argmax(v.sph);ok=j>=0&&st.sph.has(j);}
    if(ok&&bs){ok=false;for(const b of vBooks[i])if(bs.has(b)){ok=true;break;}}
    okV[i]=ok?1:0;});
  /* a thread shows when either voice matches, so "Women" shows every conversation a woman is part of; partners stay lit but dimmer */
  const partner=new Uint8Array(V.length);
  P.forEach((p,e)=>{let ok=okV[p.a]||okV[p.b];if(ok&&bs)ok=p.books.some(b=>bs.has(b));if(ok&&st.sph.size)ok=st.sph.has(argmax(p.sph));okE[e]=ok?1:0;
    if(ok){if(!okV[p.a])partner[p.a]=1;if(!okV[p.b])partner[p.b]=1;}});
  const f=st.focus,inF=new Uint8Array(V.length);if(f>=0){inF[f]=1;adj[f].forEach(e=>{inF[other(e,f)]=1;});}
  const nt=new Float32Array(V.length),et=new Float32Array(P.length);
  V.forEach((v,i)=>{nt[i]=f>=0?(inF[i]?1:(okV[i]?.06:.015)):(okV[i]?1:partner[i]?.42:.03);});
  P.forEach((p,e)=>{et[e]=f>=0?((p.a===f||p.b===f)?1:(okE[e]?.04:0)):(okE[e]?(okV[p.a]&&okV[p.b]?1:.7):0);});
  if(S.setNodeTargets){S.setNodeTargets(nt);S.setEdgeTargets(et);S.setFocus(f);S.setEdgeColorMode(st.sc?'sphere':'role');
    S.setPulseEdges(P.map((p,e)=>e).filter(e=>f>=0?(P[e].a===f||P[e].b===f):okE[e]).sort((a,b)=>pw(b)-pw(a)));}
  let nv=0,ne=0,nw=0;V.forEach((v,i)=>{if(okV[i]){nv++;nw+=v.w;}});okE.forEach(x=>ne+=x);
  $('#count').innerHTML=`${fmt(nv)} voices<small>${fmt(ne)} relationships · ${fmt(nw)} words spoken</small>`;
  const chip=$('#focus-chip');if(f>=0){chip.style.color=RC[V[f].r];chip.querySelector('span').textContent=`${V[f].n} · ${adj[f].length} conversation partners`;chip.classList.add('on');}else chip.classList.remove('on');
  if($('#sheet').classList.contains('open'))renderList();
  if(push)writeHash();
}
if(S.labelsFor)S.labelsFor(h=>{const out=[];if(h&&h.t==='v')out.push({i:h.i,hi:1});if(h&&h.t==='e'){out.push({i:P[h.i].a,hi:1},{i:P[h.i].b,hi:1});}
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
function focus(i,fly=true){st.focus=i;apply();if(S.flyTo){if(i>=0&&fly)S.flyTo(i,V[i].w>20000?1.9:1.35);if(i<0)S.home();}}
$('#focus-chip button').onclick=()=>{focus(-1);closePanel();};

/* ── search ── */
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const IDX=[...V.map((v,i)=>({t:'v',i,n:v.n,k:norm(v.n),w:v.w+v.heard})),...D.vocations.map((n,i)=>({t:'voc',i,n,k:norm(n),w:5e5})),...B.map((b,i)=>({t:'book',i,n:b.n,k:norm(b.n),w:4e5}))];
let sel=0,hits=[];
function score(q,e){if(e.k===q)return 1000;if(e.k.startsWith(q))return 700-e.k.length;if((' '+e.k).includes(' '+q))return 500-e.k.length;if(e.k.includes(q))return 300-e.k.length;
  let j=0;for(const c of e.k){if(c===q[j])j++;if(j===q.length)return 100-e.k.length;}return -1;}
function search(){const q=norm($('#search').value);const box=$('#results');if(!q){box.classList.remove('open');return;}
  hits=IDX.map(e=>[score(q,e)+Math.log10(1+e.w)*8,e]).filter(x=>x[0]>-1+8).sort((a,b)=>b[0]-a[0]).slice(0,8).map(x=>x[1]);sel=0;
  box.innerHTML=hits.length?hits.map((h,k)=>h.t==='v'?`<button class="res${k===sel?' sel':''}" data-k="${k}"><span class="dot" style="color:${RC[V[h.i].r]}"></span><span class="nm">${esc(h.n)}</span><span class="meta">${V[h.i].w?fmt(V[h.i].w)+' words':'spoken to '+V[h.i].heard+'×'}</span></button>`
    :`<button class="res${k===sel?' sel':''}" data-k="${k}"><span class="kind">${h.t==='voc'?'Vocation':'Book'}</span><span class="nm">${esc(h.n)}</span><span class="meta">filter</span></button>`).join(''):'<div class="res"><span class="meta">No voice matches. Try a shorter name.</span></div>';
  box.classList.add('open');}
function choose(h){if(!h)return;$('#results').classList.remove('open');$('#search').value='';$('#search').blur();
  if(h.t==='v'){openVoice(h.i);}else if(h.t==='voc'){st.voc=new Set([h.i]);renderFilters();apply();$('#rail').classList.remove('closed');}
  else{st.books=new Set([h.i]);st.test='all';renderFilters();apply();$('#rail').classList.remove('closed');}}
$('#search').addEventListener('input',search);
$('#search').addEventListener('keydown',e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();sel=(sel+(e.key==='ArrowDown'?1:-1)+hits.length)%Math.max(1,hits.length);
    document.querySelectorAll('.res').forEach((r,k)=>r.classList.toggle('sel',k===sel));}
  else if(e.key==='Enter'){e.preventDefault();choose(hits[sel]);}else if(e.key==='Escape'){$('#search').value='';search();$('#search').blur();}});
$('#results').addEventListener('mousedown',e=>{const b=e.target.closest('[data-k]');if(b){e.preventDefault();choose(hits[+b.dataset.k]);}});
$('#search').addEventListener('blur',()=>setTimeout(()=>$('#results').classList.remove('open'),150));

/* ── hover tooltip and clicks from the scene ── */
const tip=$('#tip');
if(S.onHover)S.onHover((h,m)=>{if(!h||!m){tip.classList.remove('on');return;}
  if(h.t==='v'){const v=V[h.i],top=adj[h.i].slice().sort((a,b)=>pw(b)-pw(a))[0];
    tip.innerHTML=`<b style="color:${RC[v.r]}">${esc(v.n)}</b>${R1[v.r]} · ${v.w?fmt(v.w)+' words':'spoken to '+v.heard+' times'}${top!==undefined?`<br><em>Most with ${esc(V[other(top,h.i)].n)} (${pw(top)})</em>`:''}`;}
  else{const p=P[h.i],j=argmax(p.sph);tip.innerHTML=`<b>${esc(V[p.a].n)} ⇄ ${esc(V[p.b].n)}</b>${p.ab+p.ba} speeches · ${fmt(p.wab+p.wba)} words${j>=0?`<br><em>Mostly ${SPHN[j].toLowerCase()}</em>`:''}`;}
  const x=Math.min(innerWidth-300,m.x+16),y=Math.min(innerHeight-90,m.y+16);tip.style.transform=`translate(${x}px,${y}px)`;tip.classList.add('on');});
if(S.onClick)S.onClick(h=>{if(!h)return;if(h.t==='v')openVoice(h.i);else openPair(h.i);});

/* ── panel helpers ── */
const panel=$('#panel'),pb=$('#pbody');
function insets(){if(!S.setInsets)return;const desk=innerWidth>=900;S.setInsets(desk&&!$('#rail').classList.contains('closed')?346:0,desk&&panel.classList.contains('open')?Math.min(596,innerWidth*.45):0);}
function openPanel(html,c){pb.innerHTML=html;pb.scrollTop=0;panel.style.setProperty('--c',c||'#46D9A0');panel.classList.add('open');$('#intro').classList.add('gone');insets();}
function closePanel(){panel.classList.remove('open');openState=null;writeHash();insets();}
panel.querySelector('.x').onclick=()=>{closePanel();};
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
function quote(si,c,label){if(si===null||si===undefined)return '';const s=SP[si];
  return `<div class="quote" style="--c:${c}">“${esc(s[6]||'…')}”<div class="ref"><span>${esc(label)} · ${esc(refText(si))} · ${fmt(s[4])} words</span><a href="${bibleUrl(si)}" target="_blank" rel="noopener">Read ↗</a></div></div>`;}
function egoSVG(i,list){const c=RC[V[i].r],n=list.length;if(!n)return '';const mx=Math.max(...list.map(pw));let s='';
  list.forEach((e,k)=>{const j=other(e,i),a=(k/n)*Math.PI*2-Math.PI/2,x=100+78*Math.cos(a),y=100+78*Math.sin(a),w=.8+5*Math.sqrt(pw(e)/mx);
    s+=`<line x1="100" y1="100" x2="${x}" y2="${y}" stroke="${RC[V[j].r]}" stroke-opacity=".55" stroke-width="${w}" style="stroke-dasharray:120;stroke-dashoffset:120;animation:dash .9s ${k*45}ms var(--out) forwards"/>`;});
  list.forEach((e,k)=>{const j=other(e,i),a=(k/n)*Math.PI*2-Math.PI/2,x=100+78*Math.cos(a),y=100+78*Math.sin(a),r=4+7*Math.sqrt((V[j].w||1)/Math.max(1,V[i].w,V[j].w));
    s+=`<circle cx="${x}" cy="${y}" r="${Math.min(11,r)}" fill="${RC[V[j].r]}" style="cursor:pointer" data-pair="${e}"><title>${esc(V[j].n)}: ${pw(e)} speeches</title></circle>`;});
  return `<svg viewBox="0 0 200 200" width="200" height="200"><style>@keyframes dash{to{stroke-dashoffset:0}}</style>${s}<circle cx="100" cy="100" r="15" fill="${c}"/><circle cx="100" cy="100" r="24" fill="none" stroke="${c}" stroke-opacity=".35"/></svg>`;}
function sphBar(sph){const t=sph.reduce((a,b)=>a+b,0);if(!t)return '<div class="empty">No sphere tags on these words.</div>';
  return `<div class="sphbar">${sph.map((x,k)=>x?`<span style="flex:${x};background:${SPHC[k]}" title="${SPHN[k]} ${Math.round(100*x/t)}%"></span>`:'').join('')}</div>
    <div class="sphkey">${sph.map((x,k)=>x?[x,k]:null).filter(Boolean).sort((a,b)=>b[0]-a[0]).map(([x,k])=>`<span><i style="background:${SPHC[k]}"></i>${SPHN[k]} ${Math.round(100*x/t)}%</span>`).join('')}</div>`;}

/* ── voice panel ── */
function openVoice(i,fly=true){const v=V[i],c=RC[v.r];openState={t:'v',i};focus(i,fly);
  const eras=v.era.length?(v.era.length>1?`${EV[v.era[0]].label} – ${EV[v.era[v.era.length-1]].label}`:EV[v.era[0]].label):'';
  const tags=[G1[v.g],...v.nat,...v.voc.map(x=>D.vocations[x]),eras,v.books.length?`Speaks in ${v.books.length} book${v.books.length>1?'s':''}`:''].filter(Boolean);
  const partners=adj[i].slice().sort((a,b)=>pw(b)-pw(a)),top=partners.slice(0,12),mx=Math.max(1,...top.map(pw));
  const plist=top.map(e=>{const j=other(e,i),p=P[e],out=p.a===i?p.ab:p.ba,inn=p.a===i?p.ba:p.ab;
    return `<button class="pr" data-pair="${e}"><span class="nm" style="color:${RC[V[j].r]}"><i></i><span style="color:#EEF3EF">${esc(V[j].n)}</span></span><span class="ct">${out}→ ←${inn}</span>
      <span class="bars"><span style="width:${out/mx*100}%;background:${c}"></span><span style="width:${inn/mx*100}%;background:${RC[V[j].r]};opacity:.6"></span></span></button>`;}).join('');
  const devs=(v.dev||[]).map(d=>D.devotions[d]).filter((d,k,a)=>a.findIndex(x=>x.id===d.id)===k).slice(0,8);
  const html=`<div class="p-kicker" style="--c:${c}"><i></i>${R1[v.r]}${v.rank?` · #${v.rank} by words`:''}</div>
    <h2 class="p-name${v.n.length>22?' sm':''}">${esc(v.n)}</h2><div class="tags">${tags.map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</div>
    ${statHTML([[v.w,'words spoken'],[v.sp,'speeches'],[v.heard,'times spoken to'],[adj[i].length,'conversation partners']])}
    ${v.ins.length?`<div class="ins" style="--c:${c}">${v.ins.map(t=>`<div class="in">${esc(t)}</div>`).join('')}</div>`:''}
    ${top.length?`<div class="sec"><h5>Who they spoke with <em>speeches out → ← in</em></h5><div class="two"><div>${egoSVG(i,top)}</div><div class="plist">${plist}</div></div></div>`:''}
    ${v.w?`<div class="sec"><h5>Signature words</h5>${cloudHTML(v.cloud,c)}</div>
    <div class="sec"><h5>Sphere fingerprint <em>words touching each sphere</em></h5><div class="two"><div>${roseSVG(v.sph,v.w,c)}</div><div>${sphBar(v.sph)}</div></div></div>
    <div class="sec"><h5>Where they speak</h5>${bookStrip(v.books,c)}</div>
    <div class="sec"><h5>First words</h5>${quote(v.first,c,'First heard')}</div>
    ${v.longest!==v.first?`<div class="sec"><h5>Longest speech</h5>${quote(v.longest,c,'Longest')}</div>`:''}`
    :`<div class="sec"><h5>Spoken to, never speaks</h5><div class="empty">${esc(v.n)} never speaks in the text, but is addressed ${v.heard} times by ${adj[i].length} voices.</div></div>`}
    ${devs.length?`<div class="sec"><h5>Sphere key passages <em>teaching by David Joel Hamilton</em></h5>${devs.map(d=>{const k=SPH.indexOf(d.s);
      return `<div class="dev"><span class="sp" style="background:${k>=0?SPHC[k]:'#B9C4BF'}">${esc(d.s.slice(0,3).toUpperCase())}</span><span class="tt">${esc(d.t)}<small>${esc(d.r)}</small></span>${d.yt?`<a href="${esc(d.yt)}" target="_blank" rel="noopener">Watch ▶</a>`:''}</div>`;}).join('')}</div>`:''}
    <div class="actions"><button class="btn pri" data-act="focus">Focus in the constellation</button><button class="btn" data-act="link">Copy link</button></div>`;
  openPanel(html,c);animateCounts();writeHash();}

/* ── conversation panel ── */
function openPair(e,showAll=false){const p=P[e],A=V[p.a],Bv=V[p.b],ca=RC[A.r],cb=RC[Bv.r];openState={t:'e',i:e};
  if(st.focus!==p.a&&st.focus!==p.b)focus(p.a,false);
  const tot=Math.max(1,p.wab+p.wba),list=showAll?p.spans:p.spans.slice(0,36);let lastBook=-1;
  const tl=list.map(si=>{const s=SP[si],spk=s[0],isA=spk===p.a,c=isA?ca:cb,hd=s[2]!==lastBook?`<div class="bookhd">${esc(B[s[2]].n)}</div>`:'';lastBook=s[2];
    return `${hd}<div class="ln${isA?'':' r'}" style="--c:${c}"><div class="who">${esc(V[spk]?V[spk].n:'')} → ${esc(isA?Bv.n:A.n)}</div><div class="bub">${esc(s[6]||'…')}</div><div class="rf"><a href="${bibleUrl(si)}" target="_blank" rel="noopener">${esc(refText(si))} ↗</a> · ${fmt(s[4])} words</div></div>`;}).join('');
  const html=`<div class="p-kicker" style="--c:#F2EAE0"><i></i>Conversation</div>
    <div class="duo"><div class="who" style="--c:${ca}"><small>${R1[A.r]}</small><button data-voice="${p.a}"><b>${esc(A.n)}</b></button></div><div class="arr">⇄</div>
      <div class="who" style="--c:${cb}"><small>${R1[Bv.r]}</small><button data-voice="${p.b}"><b>${esc(Bv.n)}</b></button></div></div>
    ${statHTML([[p.ab,`${A.n.split(' ')[0]} → ${Bv.n.split(' ')[0]}`],[p.ba,`${Bv.n.split(' ')[0]} → ${A.n.split(' ')[0]}`],[p.wab+p.wba,'words between them'],[p.books.length,'books']])}
    <div class="sec"><h5>Who does the talking</h5><div class="balance"><span style="flex:${p.wab||0.001};background:${ca}"></span><span style="flex:${p.wba||0.001};background:${cb}"></span></div>
      <div class="blab"><span>${esc(A.n)} ${Math.round(100*p.wab/tot)}%</span><span>${esc(Bv.n)} ${Math.round(100*p.wba/tot)}%</span></div></div>
    ${p.ins.length?`<div class="ins sec" style="--c:${ca}">${p.ins.map(t=>`<div class="in">${esc(t)}</div>`).join('')}</div>`:''}
    <div class="sec"><h5>Spheres of life in this relationship <em>mix of sphere tags</em></h5>${sphBar(p.sph)}</div>
    <div class="sec"><h5>Words that define it</h5>${cloudHTML(p.cloud,ca)}</div>
    <div class="sec"><h5>The conversation <em>${p.spans.length} speeches, in Bible order</em></h5><div class="tl">${tl}
      ${!showAll&&p.spans.length>36?`<button class="btn more" data-more="${e}">Show all ${p.spans.length}</button>`:''}</div></div>
    <div class="actions"><button class="btn pri" data-voice="${p.a}">Open ${esc(A.n)}</button><button class="btn" data-voice="${p.b}">Open ${esc(Bv.n)}</button><button class="btn" data-act="link">Copy link</button></div>`;
  openPanel(html,ca);animateCounts();writeHash();}
pb.addEventListener('click',e=>{const t=e.target.closest('[data-pair],[data-voice],[data-act],[data-more]');if(!t)return;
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
  <h3>Worth knowing</h3><ul><li>A quotation inside a speech stays with the speaker. Psalm 91 is the psalmist throughout, even where it quotes God.</li><li>Groups such as "The Disciples" and "The Crowd" count as voices.</li><li>SourceView Together counts 774 voices across its 365 stories; this page counts every speaker in the full dataset.</li><li>Quotations are short excerpts. Use the Read links for the full passage on Bible.com.</li></ul>
  <p style="margin-top:18px;font-size:12.5px;color:var(--ink-3)">Scripture quotations are taken from the Holy Bible, New Living Translation, copyright © 1996, 2004, 2015 by Tyndale House Foundation. Used by permission of Tyndale House Publishers, Carol Stream, Illinois 60188. All rights reserved. Source: ${esc(M.source)}.</p>`;
$('#btn-about').onclick=()=>{const a=$('#about');a.style.display=a.style.display==='flex'?'none':'flex';};

/* ── links: #v=<id> or #p=<idA>.<idB>, plus filters ── */
function writeHash(){const q=new URLSearchParams();if(openState&&openState.t==='v')q.set('v',V[openState.i].id);else if(openState&&openState.t==='e')q.set('p',V[P[openState.i].a].id+'.'+V[P[openState.i].b].id);
  else if(st.focus>=0)q.set('f',V[st.focus].id);
  const f0=fresh();const ser=(k,s)=>{const a=[...s].sort().join(',');if(a!==[...f0[k]].sort().join(','))q.set(k,a||'none');};
  ['roles','g','nat','sph','books','voc'].forEach(k=>ser(k,st[k]));if(st.test!=='all')q.set('test',st.test);if(st.era[0]||st.era[1]!==EV.length-1)q.set('era',st.era.join('-'));if(st.min)q.set('min',st.min);if(st.sc)q.set('sc',1);
  const h=q.toString();try{history.replaceState(null,'',h?'#'+h:location.pathname+location.search);}catch(e){}}
function readHash(){const q=new URLSearchParams(location.hash.slice(1));const num=['sph','books','voc'];
  ['roles','g','nat','sph','books','voc'].forEach(k=>{if(q.has(k)){const v=q.get(k);st[k]=new Set(v==='none'?[]:v.split(',').map(x=>num.includes(k)?+x:x));}});
  if(q.has('test'))st.test=q.get('test');if(q.has('era'))st.era=q.get('era').split('-').map(Number);if(q.has('min'))st.min=+q.get('min');if(q.has('sc'))st.sc=true;
  return q;}

/* ── keys ── */
document.addEventListener('keydown',e=>{const typing=/INPUT|TEXTAREA/.test(document.activeElement.tagName);
  if(e.key==='/'&&!typing){e.preventDefault();$('#search').focus();return;}
  if(e.key==='Escape'){if(panel.classList.contains('open')){closePanel();return;}if($('#about').style.display==='flex'){$('#about').style.display='none';return;}
    if($('#sheet').classList.contains('open')){$('#sheet').classList.remove('open');return;}if(st.focus>=0)focus(-1);return;}
  if(typing)return;
  if(e.key==='f'||e.key==='F'){if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen().catch(()=>{});}
  if(e.key==='l'||e.key==='L')$('#btn-list').click();});
$('#btn-full').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen().catch(()=>{});};

/* ── start ── */
$('#intro-sub').textContent=`${fmt(M.speakers)} speakers · ${fmt(M.pairs)} relationships · ${fmt(M.speeches)} speeches`;
const q=readHash();renderFilters();apply(false);insets();addEventListener('resize',insets);
const goIntro=()=>$('#intro').classList.add('gone');setTimeout(goIntro,3600);addEventListener('pointerdown',goIntro,{once:true});
setTimeout(()=>{if(q.get('v')&&byId.has(q.get('v')))openVoice(byId.get(q.get('v')));
  else if(q.get('p')){const [a,b]=q.get('p').split('.').map(x=>byId.get(x));const e=P.findIndex(p=>(p.a===a&&p.b===b)||(p.a===b&&p.b===a));if(e>=0)openPair(e);}
  else if(q.get('f')&&byId.has(q.get('f')))focus(byId.get(q.get('f')));},q.toString()?2600:0);
if(S.failed){document.body.insertAdjacentHTML('beforeend','<div class="glass" style="position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);padding:20px 24px;border-radius:16px;z-index:30;max-width:420px;font:600 14px/1.5 Manrope,sans-serif">This browser can\'t show the 3D view. Use the List button to explore every voice.</div>');}
})();
