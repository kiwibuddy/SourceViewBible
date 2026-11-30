/* ══════════ SourceView × YouVersion · deck engine ══════════
   Ported from the Kona DTS engine (sphere-worldview-corpus/presentations/decks/
   kona-dts-biblical-worldview-2026-11/_build/engine.py) so the live keys behave the same:
   → ← space · S start · F fullscreen · R replay · P presenter · O overview · N notes · G grid
   ? help · T timer · B/. blackout · C clean · 1–5 sections · #n deep link · Esc closes. */
(function(){
const QS=new URLSearchParams(location.search);
if(QS.has('export'))document.documentElement.classList.add('export');
const KEY='sv-youversion-deck';
const VIEW=(location.search.match(/[?&]view=(presenter|overview)\b/)||[])[1]||'';
const stage=document.getElementById('stage');
const slides=[...document.querySelectorAll('.slide')];
const prog=document.getElementById('prog');
let cur=0,p2=false;
function fit(){const s=Math.min(innerWidth/1920,innerHeight/1080);stage.style.transform='translate(-50%,-50%) scale('+s+')';}
addEventListener('resize',fit);fit();

/* footer numbers and brand marks */
const LOGO=(window.SV_IMG||{})['sourceview-logo'];
slides.forEach((s,i)=>{const n=s.querySelector('.foot .num');if(n)n.textContent=String(i+1).padStart(2,'0')+' / '+slides.length;});
document.querySelectorAll('img[data-img]').forEach(im=>{const u=(window.SV_IMG||{})[im.dataset.img];if(u)im.src=u;});
if(LOGO)document.querySelectorAll('img.logo').forEach(im=>{im.src=LOGO;});

/* word splitting for .words headings */
function split(el){let n=0;(function walk(node){[...node.childNodes].forEach(c=>{
  if(c.nodeType===3){const parts=c.textContent.split(/(\s+)/);const f=document.createDocumentFragment();
    parts.forEach(p=>{if(!p)return;if(/^\s+$/.test(p)){f.appendChild(document.createTextNode(p));return;}
      const w=document.createElement('span');w.className='w';w.style.setProperty('--w',n++);w.textContent=p;f.appendChild(w);});
    c.replaceWith(f);}
  else if(c.nodeType===1&&c.tagName!=='BR'&&!c.classList.contains('nosplit'))walk(c);});})(el);}
document.querySelectorAll('.words').forEach(split);
/* stagger index for .a / .pop children */
slides.forEach(s=>{let i=0;s.querySelectorAll('.a,.pop').forEach(el=>{if(!el.style.getPropertyValue('--i'))el.style.setProperty('--i',i++);});});

/* posters: flat phone screens for presenter/overview windows and any machine without WebGL */
function drawPosters(){
  if(!window.SVScreens)return;
  SVScreens.ready().then(()=>{document.querySelectorAll('canvas[data-screen]').forEach(cv=>{
    cv.width=SVScreens.W/3;cv.height=SVScreens.H/3;const g=cv.getContext('2d');g.save();g.scale(1/3,1/3);
    try{SVScreens.draw(cv.dataset.screen,g,99);}catch(e){}g.restore();});});
}

/* counters */
function countUp(el){const t=parseFloat(el.dataset.count),dec=+(el.dataset.dec||0),suf=el.dataset.suffix||'',pre=el.dataset.prefix||'';
  const fmt=v=>pre+(dec?v.toFixed(dec):Math.round(v).toLocaleString('en-US'))+suf;
  if(VIEW||document.documentElement.classList.contains('export')||matchMedia('(prefers-reduced-motion: reduce)').matches){el.textContent=fmt(t);return;}
  const t0=performance.now(),d=+(el.dataset.ms||1700);(function tick(now){const p=Math.min((now-t0)/d,1),e=1-Math.pow(1-p,3);el.textContent=fmt(t*e);if(p<1)requestAnimationFrame(tick);})(t0);}

/* timers (T) */
const timers=new Map();
function timerReset(t){const sec=+t.dataset.sec;timers.set(t,{left:sec,total:sec,run:false,iv:null});draw(t);t.classList.remove('running','done');}
function draw(t){const st=timers.get(t);const m=Math.floor(st.left/60),s=st.left%60;t.querySelector('.t-num').textContent=m+':'+String(s).padStart(2,'0');
  const fg=t.querySelector('.t-fg');if(fg)fg.style.strokeDashoffset=String(1-st.left/st.total);}
function timerToggle(t){const st=timers.get(t);if(!st)return;if(st.run){clearInterval(st.iv);st.run=false;t.classList.remove('running');return;}
  if(st.left<=0)timerReset(t);const s2=timers.get(t);s2.run=true;t.classList.add('running');
  s2.iv=setInterval(()=>{s2.left--;draw(t);if(s2.left<=0){clearInterval(s2.iv);s2.run=false;t.classList.remove('running');t.classList.add('done');}},1000);}
document.querySelectorAll('.timer').forEach(t=>{timerReset(t);t.addEventListener('click',()=>timerToggle(t));});

/* local clips play in #local-vid-stage over the deck (stays in presentation fullscreen) */
const localVidStage=document.createElement('div');localVidStage.id='local-vid-stage';localVidStage.setAttribute('aria-hidden','true');document.body.appendChild(localVidStage);
let vidParking=false;
function parkVideo(box){if(vidParking)return;vidParking=true;
  const v=(box&&box.querySelector&&box.querySelector('video'))||localVidStage.querySelector('video');
  if(v){v.pause();try{v.currentTime=0;}catch(e){}const home=v._home;if(home&&v.parentElement!==home)home.appendChild(v);}
  localVidStage.classList.remove('open');localVidStage.setAttribute('aria-hidden','true');
  document.querySelectorAll('.vid.playing,[data-video].playing').forEach(el=>el.classList.remove('playing'));vidParking=false;}
function playableVid(){const s=slides[cur];if(!s||s.dataset.layout!=='video')return null;const box=s.querySelector('.vid');
  if(!box||box.classList.contains('missing'))return null;const v=box.querySelector('video');return(v&&v.src)?box:null;}
function openLocal(box){const v=box._vid||box.querySelector('video');if(!v||box.classList.contains('missing'))return false;delete box.dataset.done;
  if(localVidStage.contains(v)&&localVidStage.classList.contains('open')&&!v.paused)return true;
  localVidStage.appendChild(v);localVidStage.classList.add('open');localVidStage.setAttribute('aria-hidden','false');box.classList.add('playing');
  const p=v.play();if(p&&p.catch)p.catch(()=>{box.classList.add('missing');parkVideo(box);toast('This clip needs the media/video folder beside the deck.');});return true;}
document.querySelectorAll('[data-video]').forEach(box=>{
  const v=document.createElement('video');v.preload='metadata';v.playsInline=true;v.setAttribute('playsinline','');
  v.src=encodeURI(box.dataset.video);v._home=box;box._vid=v;v.style.display='none';box.appendChild(v);
  v.addEventListener('error',()=>box.classList.add('missing'));v.addEventListener('loadedmetadata',()=>box.classList.remove('missing'));
  v.addEventListener('ended',()=>{box.dataset.done='1';parkVideo(box);});
  box.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(box.classList.contains('missing')){toast('Clip not found: '+box.dataset.video);return;}openLocal(box);});
});
function stopVideos(s){if(localVidStage.classList.contains('open')||localVidStage.querySelector('video'))parkVideo();
  (s||document).querySelectorAll('[data-video]').forEach(b=>{const v=b._vid;if(v)v.pause();b.classList.remove('playing');});}

/* linked windows: P presenter, O overview. Same file with ?view=…&still; BroadcastChannel + postMessage */
const LINK=(()=>{const ch='sv-link:'+location.pathname,me=Math.random().toString(36).slice(2),seen=new Set(),peers=new Set(),fns=[];let n=0,bc=null;
  try{bc=new BroadcastChannel(ch);}catch(e){}
  const post=(m,skip)=>peers.forEach(w=>{if(w===skip)return;try{if(w.closed)peers.delete(w);else w.postMessage(m,'*');}catch(e){peers.delete(w);}});
  const hear=(m,src)=>{if(!m||m.ch!==ch||typeof m.id!=='string'||seen.has(m.id))return;if(seen.size>4000)seen.clear();seen.add(m.id);
    if(src&&src!==window)peers.add(src);post(m,src);fns.forEach(f=>f(m));};
  if(bc)bc.onmessage=e=>hear(e.data);
  addEventListener('message',e=>hear(e.data,e.source));
  if(window.opener)peers.add(window.opener);
  return{peers,on:f=>fns.push(f),send(m){m.ch=ch;m.id=me+'.'+(n++);seen.add(m.id);if(bc)try{bc.postMessage(m);}catch(e){}post(m);}};})();
function toast(msg,ms){const t=document.createElement('div');t.className='toast';t.textContent=msg;document.body.appendChild(t);
  setTimeout(()=>t.classList.add('show'),20);setTimeout(()=>{t.classList.remove('show');setTimeout(()=>t.remove(),400);},ms||5000);}
const wins={};
function openView(v,scr,share){
  if(wins[v]&&!wins[v].closed){try{wins[v].focus();}catch(e){}return wins[v];}
  let f='popup';
  if(scr)f+=',left='+scr.availLeft+',top='+scr.availTop+',width='+Math.round(scr.availWidth*(share||1))+',height='+scr.availHeight;
  else f+=',width=1280,height=800';
  const w=window.open(location.href.split(/[?#]/)[0]+'?view='+v+'&still','sv-'+v,f);
  if(!w){toast('The browser blocked the new window. Allow pop-ups for this page, then press '+(v==='presenter'?'P':'O')+' again.',7000);return null;}
  wins[v]=w;LINK.peers.add(w);return w;}
const sectionAt=k=>slides.findIndex(s=>s.classList.contains('section')&&parseInt((s.querySelector('.bignum')||{}).textContent,10)===k);

if(VIEW){
  document.body.classList.add('pv','pv-'+VIEW);
  const N=slides.length,deckTitle=document.title;
  document.title=(VIEW==='presenter'?'Notes · ':'All slides · ')+deckTitle;
  document.querySelectorAll('[data-count]').forEach(countUp);
  slides.forEach(s=>s.classList.add('active'));drawPosters();
  let at=0,linked=false,blank=false,drawV=()=>{},size=()=>{};
  const root=document.createElement('div');root.id='pv';document.body.appendChild(root);
  const $=s=>root.querySelector(s);
  const ro=new ResizeObserver(es=>es.forEach(e=>e.target.style.setProperty('--k',e.contentRect.width/1920)));
  const mini=()=>{const m=document.createElement('div');m.className='mini';ro.observe(m);return m;};
  const store=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v);}catch(e){}return null;};
  const planOf=i=>{const b=slides[i].querySelector('.notes b'),m=b&&b.textContent.match(/^(\d{1,2}):(\d{2})/);return m?{h:+m[1],m:+m[2],text:m[0]}:null;};
  const lk=document.createElement('span');lk.className='pv-link';
  const setLinked=on=>{linked=on;lk.classList.toggle('on',on);lk.textContent=on?'Linked to the slides':'Not linked: moving on its own';};
  function cmd(m){
    if(linked){LINK.send(Object.assign({t:'cmd'},m));return;}
    if(m.c==='next'){if(at<N-1)at++;}else if(m.c==='prev'){if(at>0)at--;}else if(m.c==='go'){at=m.i;}
    else if(m.c==='clean')document.body.classList.toggle('clean');else return;
    drawV();}
  if(VIEW==='presenter'){
    root.innerHTML='<header class="pv-top"><span class="pv-deck"></span><span class="pv-blank" hidden>Screen is black</span><span class="pv-plan"></span><span class="pv-num"></span><span class="pv-clock"></span>'+
      '<button class="pv-el" type="button" title="Time since this window opened. Click to pause, double-click to reset."></button></header>'+
      '<div class="pv-main"><div class="pv-slides"><figure class="pv-cur"><figcaption>Now<span></span></figcaption></figure><figure class="pv-next"><figcaption>Next<span></span></figcaption></figure></div><div class="pv-notes"></div></div>'+
      '<footer class="pv-keys"><span><b>→ ←</b> move the slides</span><span><b>O</b> all slides</span><span><b>B</b> black screen</span><span><b>T</b> timer</span><span><b>R</b> replay</span><span><b>C</b> clean</span><span><b>− +</b> note size</span></footer>';
    $('.pv-deck').textContent=deckTitle;$('.pv-top').insertBefore(lk,$('.pv-blank'));
    const curBox=mini(),nextBox=mini();$('.pv-cur').appendChild(curBox);$('.pv-next').appendChild(nextBox);
    const put=(box,i,msg)=>{box.querySelectorAll('.slide').forEach(s=>stage.appendChild(s));box.querySelectorAll('.pv-empty').forEach(e=>e.remove());
      if(i!=null)box.appendChild(slides[i]);if(msg){const e=document.createElement('div');e.className='pv-empty';e.textContent=msg;box.appendChild(e);}};
    const notes=$('.pv-notes');let ns=+store('sv-notes-size')||24;
    size=d=>{ns=Math.max(14,Math.min(56,ns+d));notes.style.setProperty('--ns',ns+'px');store('sv-notes-size',ns);};size(0);
    const el=$('.pv-el');let t0=Date.now(),paused=0;
    el.onclick=()=>{if(paused){t0+=Date.now()-paused;paused=0;}else paused=Date.now();tick();};
    el.ondblclick=()=>{t0=Date.now();if(paused)paused=t0;tick();};
    const clock=s=>{s=Math.max(0,Math.floor(s));const h=Math.floor(s/3600),m=Math.floor(s/60)%60;return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(s%60).padStart(2,'0');};
    function tick(){const now=new Date();$('.pv-clock').textContent=now.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
      el.textContent=clock(((paused||Date.now())-t0)/1000);el.classList.toggle('paused',!!paused);
      const p=planOf(at),pe=$('.pv-plan');pe.textContent='';if(!p)return;pe.textContent='Notes say '+p.text;
      const d=Math.round((((paused||Date.now())-t0)/1000-(p.h*60+p.m))/60);
      if(Math.abs(d)<=90){const i=document.createElement('i');i.textContent=d>1?d+' min behind':d<-1?(-d)+' min ahead':'on time';i.className=d>1?'late':d<-1?'early':'';pe.appendChild(i);}}
    setInterval(tick,1000);
    drawV=()=>{const s=slides[at],nx=at+1<N?at+1:null,cap=(sel,t)=>{$(sel+' figcaption span').textContent=t;};
      $('.pv-num').innerHTML=(at+1)+' <small>/ '+N+'</small>';put(curBox,at);cap('.pv-cur',s.dataset.title||'');
      if(nx!==null){put(nextBox,nx);cap('.pv-next',slides[nx].dataset.title||'');}else{put(nextBox,null,'End of the deck');cap('.pv-next','');}
      const n=s.querySelector('.notes');notes.innerHTML='<h4></h4>'+(n?n.innerHTML:'<p>No notes for this slide.</p>');
      notes.querySelector('h4').textContent=(at+1)+' · '+(s.dataset.title||'');notes.scrollTop=0;$('.pv-blank').hidden=!blank;tick();};
  }else{
    root.innerHTML='<header class="pvo-top"><h1></h1><span class="hint">Click a slide to show it on the screen</span><label>Size <input type="range" min="180" max="640" step="10"></label></header><main class="pvo-grid"></main>';
    $('h1').textContent=deckTitle;$('.pvo-top').insertBefore(lk,$('.pvo-top label'));
    const grid=$('.pvo-grid'),range=$('.pvo-top input'),cards=[];
    range.value=+store('sv-overview-size')||300;range.oninput=()=>{grid.style.setProperty('--w',range.value+'px');store('sv-overview-size',range.value);};range.oninput();
    const heading=t=>{const h=document.createElement('h2');h.className='pvo-sec';h.textContent=t;grid.appendChild(h);};
    if(!slides[0].classList.contains('section'))heading('Opening');
    slides.forEach((s,i)=>{
      if(s.classList.contains('section')){const b=s.querySelector('.bignum');heading((b?b.textContent.trim()+' · ':'')+(s.dataset.title||''));}
      const card=document.createElement('button');card.type='button';card.className='pvo-card';
      const m=mini();m.appendChild(s);card.appendChild(m);
      const cap=document.createElement('span');cap.className='cap';cap.innerHTML='<b></b><span></span><em></em>';
      const p=planOf(i);cap.children[0].textContent=i+1;cap.children[1].textContent=s.dataset.title||'';cap.children[2].textContent=p?p.text:'';
      card.appendChild(cap);const n=s.querySelector('.notes');if(n)card.title=n.textContent.trim().replace(/\s+/g,' ').slice(0,400);
      card.onmousedown=e=>e.preventDefault();card.onclick=()=>cmd({c:'go',i});cards.push(card);grid.appendChild(card);});
    let shown=-1;drawV=()=>{cards.forEach((c,i)=>c.classList.toggle('cur',i===at));if(at!==shown){cards[at].scrollIntoView({block:'nearest',behavior:shown<0?'auto':'smooth'});shown=at;}};
  }
  addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return;const k=e.key;let m=null;
    if(['ArrowRight','ArrowDown','PageDown',' '].includes(k))m={c:'next'};
    else if(['ArrowLeft','ArrowUp','PageUp'].includes(k))m={c:'prev'};
    else if(k==='Home')m={c:'go',i:0};else if(k==='End')m={c:'go',i:N-1};
    else if(k>='1'&&k<='9'&&k.length===1){const i=sectionAt(+k);if(i>=0)m={c:'go',i};}
    else if(k==='b'||k==='B'||k==='.')m={c:'blank'};else if(k==='t'||k==='T')m={c:'timer'};
    else if(k==='r'||k==='R')m={c:'replay'};else if(k==='c'||k==='C')m={c:'clean'};
    else if(k==='o'||k==='O'){if(VIEW!=='overview')openView('overview');}
    else if(k==='p'||k==='P'){if(VIEW!=='presenter')openView('presenter');}
    else if(k==='-'||k==='_')size(-2);else if(k==='='||k==='+')size(2);
    else if(k==='f'||k==='F'){if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen().catch(()=>{});}
    if(m){e.preventDefault();cmd(m);}});
  LINK.on(m=>{if(m.t==='state'){at=Math.max(0,Math.min(N-1,m.i|0));blank=!!m.blank;document.body.classList.toggle('clean',!!m.clean);setLinked(true);drawV();}
    else if(m.t==='bye')setLinked(false);});
  setLinked(false);drawV();LINK.send({t:'hello'});
  setInterval(()=>{if(!linked)LINK.send({t:'hello'});},3000);
  return;
}

/* show */
function show(i){if(i<0||i>=slides.length)return;
  const old=slides[cur];if(old&&i!==cur){old.classList.remove('active');stopVideos(old);}
  cur=i;const s=slides[cur];void s.offsetWidth;s.classList.add('active');
  document.body.classList.toggle('on-dark',s.classList.contains('night')||s.classList.contains('green'));
  prog.style.width=((cur+1)/slides.length*100)+'%';
  s.querySelectorAll('[data-count]').forEach(el=>{el.textContent=(el.dataset.prefix||'')+'0'+(el.dataset.suffix||'');setTimeout(()=>countUp(el),+(el.dataset.delay||520));});
  s.querySelectorAll('.timer').forEach(timerReset);
  try{sessionStorage.setItem(KEY,String(cur));}catch(e){}
  try{history.replaceState(null,'','#'+(cur+1));}catch(e){}
  if(notesEl.classList.contains('open'))renderNotes();
  p2=false;tell();
}
function next(){if(localVidStage.classList.contains('open')){parkVideo();show(cur+1);return;}
  const box=playableVid();if(box&&box.dataset.done!=='1'&&openLocal(box))return;
  const s=slides[cur];if(s&&!s.dispatchEvent(new CustomEvent('step',{cancelable:true}))){p2=true;tell();return;}show(cur+1);}
function replay(s){s.classList.remove('active');void s.offsetWidth;s.classList.add('active');
  s.querySelectorAll('[data-count]').forEach(el=>{el.textContent='0';setTimeout(()=>countUp(el),+(el.dataset.delay||520));});
  (window.__sceneReplays||[]).forEach(f=>{try{f();}catch(e){}});s.dispatchEvent(new CustomEvent('replay'));p2=false;}
window.replayScenes=()=>replay(slides[cur]);

/* overlays */
const notesEl=document.getElementById('notes'),gridEl=document.getElementById('grid'),helpEl=document.getElementById('help'),modalEl=document.getElementById('modal'),blankEl=document.getElementById('blank');
function renderNotes(){const n=slides[cur].querySelector('.notes');notesEl.querySelector('.inner').innerHTML='<h4>'+(cur+1)+' · '+slides[cur].dataset.title+'</h4>'+(n?n.innerHTML:'<p>No notes for this slide.</p>');}
function toggle(el){el.classList.toggle('open');}
function openGrid(){const w=gridEl.querySelector('.gwrap');w.innerHTML='';slides.forEach((s,i)=>{const b=document.createElement('button');if(i===cur)b.className='cur';
  b.innerHTML='<span class="n">'+(i+1)+'</span><span class="t"></span><span class="l">'+(s.dataset.layout||'')+'</span>';b.querySelector('.t').textContent=s.dataset.title;
  b.onclick=()=>{gridEl.classList.remove('open');show(i);};w.appendChild(b);});gridEl.classList.add('open');}
const SRC=JSON.parse(document.getElementById('sources').textContent);
function openSrc(k){const d=SRC[k];if(!d)return;const b=modalEl.querySelector('.box');
  b.querySelector('.stat').textContent=d.stat||'';b.querySelector('h3').textContent=d.title||'';b.querySelector('.body').textContent=d.body||'';
  const c=b.querySelector('.cite');c.replaceChildren();if(d.source)c.appendChild(document.createTextNode('Source: '+d.source));
  (d.links||[]).forEach(l=>{const a=document.createElement('a');a.href=l.href;a.target='_blank';a.rel='noopener';a.textContent=l.label+' ↗';c.appendChild(document.createElement('br'));c.appendChild(a);});
  modalEl.classList.add('open');}
function srcClick(e){const t=e.target.closest('[data-src]');if(!t)return;e.preventDefault();e.stopPropagation();openSrc(t.dataset.src);}
document.addEventListener('click',srcClick,true);
modalEl.addEventListener('click',e=>{if(e.target===modalEl||e.target.classList.contains('x'))modalEl.classList.remove('open');});
helpEl.addEventListener('click',()=>helpEl.classList.remove('open'));
gridEl.addEventListener('click',e=>{if(e.target===gridEl)gridEl.classList.remove('open');});

/* passage videos (David's teaching): YouTube overlay; from file:// it opens a new tab */
const ytm=document.createElement('div');ytm.id='ytm';ytm.tabIndex=-1;ytm.className='ov';ytm.style.zIndex='75';ytm.style.alignItems='center';ytm.style.justifyContent='center';
ytm.innerHTML='<div style="position:absolute;top:18px;right:18px;display:flex;gap:10px"><a class="src ytm-ext" target="_blank" rel="noopener">YouTube</a><button class="src" type="button">Close ✕</button></div>';
document.body.appendChild(ytm);
const ytId=u=>{const m=String(u).match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/)([\w-]{11})/);return m?m[1]:null;};
function ytOpen(href){const id=ytId(href);if(!id){window.open(href,'_blank','noopener');return;}
  if(location.protocol==='file:'){window.open(href,'_blank','noopener');toast('Opened on YouTube in a new tab. To play it inside the deck, open it with present.command.',6500);return;}
  stopVideos(slides[cur]);const f=document.createElement('iframe');f.src='https://www.youtube.com/embed/'+id+'?autoplay=1&rel=0&playsinline=1';
  f.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';f.allowFullscreen=true;f.referrerPolicy='strict-origin-when-cross-origin';f.title='Passage video';
  f.style.cssText='width:min(92vw,160vh);aspect-ratio:16/9;border:0;border-radius:14px;background:#000';
  ytm.querySelector('.ytm-ext').href=href;ytm.prepend(f);ytm.classList.add('open');ytm.focus({preventScroll:true});}
function ytClose(){const f=ytm.querySelector('iframe');if(f)f.remove();ytm.classList.remove('open');}
const ytIsOpen=()=>ytm.classList.contains('open');
document.addEventListener('click',e=>{const a=e.target.closest('a.yt');if(!a||e.button||e.metaKey||e.ctrlKey||e.shiftKey)return;e.preventDefault();e.stopPropagation();ytOpen(a.href);},true);
ytm.addEventListener('click',e=>{if(e.target.closest('button'))ytClose();});
addEventListener('keydown',e=>{if(!ytIsOpen())return;if(['Escape','ArrowRight','ArrowDown','PageDown',' ','ArrowLeft','ArrowUp','PageUp','Home','End','Enter'].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();ytClose();}},true);
addEventListener('blur',()=>{if(ytIsOpen())setTimeout(()=>{const a=document.activeElement;if(a&&a.tagName==='IFRAME')ytm.focus({preventScroll:true});},0);});

document.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;const k=e.key;
  if(k==='Escape'){if(localVidStage.classList.contains('open')){e.preventDefault();parkVideo();return;}[notesEl,gridEl,helpEl,modalEl,blankEl].forEach(o=>o.classList.remove('open'));return;}
  if(modalEl.classList.contains('open')||helpEl.classList.contains('open'))return;
  if(gridEl.classList.contains('open')){if(k==='g'||k==='G')gridEl.classList.remove('open');return;}
  if(blankEl.classList.contains('open')){blankEl.classList.remove('open');e.preventDefault();tell();return;}
  if(localVidStage.classList.contains('open')&&(k===' '||k==='Spacebar')){e.preventDefault();const v=localVidStage.querySelector('video');if(v){if(v.paused)v.play().catch(()=>{});else v.pause();}return;}
  if(['ArrowRight','ArrowDown','PageDown',' '].includes(k)){e.preventDefault();next();}
  else if(['ArrowLeft','ArrowUp','PageUp'].includes(k)){e.preventDefault();if(localVidStage.classList.contains('open'))parkVideo();show(cur-1);}
  else if(k==='Home')show(0);else if(k==='End')show(slides.length-1);
  else if(k==='f'||k==='F'){if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen().catch(()=>{});}
  else if(k==='s'||k==='S'){e.preventDefault();show(0);if(!document.fullscreenElement)document.documentElement.requestFullscreen().catch(()=>{});}
  else if(k>='1'&&k<='9'&&k.length===1){const i=sectionAt(+k);if(i>=0){e.preventDefault();show(i);}}
  else if(k==='n'||k==='N'){toggle(notesEl);if(notesEl.classList.contains('open'))renderNotes();}
  else if(k==='g'||k==='G')openGrid();
  else if(k==='p'||k==='P')present();
  else if(k==='o'||k==='O')openView('overview',laptop(),.62);
  else if(k==='?')toggle(helpEl);
  else if(k==='t'||k==='T'){const t=slides[cur].querySelector('.timer');if(t)timerToggle(t);}
  else if(k==='b'||k==='B'||k==='.')blankEl.classList.add('open');
  else if(k==='r'||k==='R')replay(slides[cur]);
  else if(k==='c'||k==='C')document.body.classList.toggle('clean');
});
addEventListener('hashchange',()=>{const h=parseInt(location.hash.slice(1),10);if(h>=1&&h<=slides.length&&h-1!==cur)show(h-1);});
document.getElementById('prev').onclick=()=>show(cur-1);document.getElementById('next').onclick=next;
let mt;addEventListener('mousemove',()=>{document.body.classList.add('mouse');clearTimeout(mt);mt=setTimeout(()=>document.body.classList.remove('mouse'),1800);});
let tx=null;addEventListener('touchstart',e=>{tx=e.touches[0].clientX;},{passive:true});
addEventListener('touchend',e=>{if(tx===null)return;const dx=e.changedTouches[0].clientX-tx;if(Math.abs(dx)>60){if(dx<0)next();else show(cur-1);}tx=null;});
const hint=document.querySelector('.hint-rot');if(hint)hint.querySelector('button').onclick=()=>hint.classList.add('gone');

/* projector side of the linked windows */
function tell(){LINK.send({t:'state',i:cur,n:slides.length,blank:blankEl.classList.contains('open'),clean:document.body.classList.contains('clean')});}
LINK.on(m=>{
  if(m.t==='hello'){tell();return;}if(m.t!=='cmd')return;
  if(ytIsOpen()&&m.c!=='go'){ytClose();tell();return;}
  if(blankEl.classList.contains('open')&&m.c!=='blank'){blankEl.classList.remove('open');if(m.c!=='go'){tell();return;}}
  if(m.c==='next')next();else if(m.c==='prev')show(cur-1);
  else if(m.c==='go'){ytClose();show(Math.max(0,Math.min(slides.length-1,m.i|0)));}
  else if(m.c==='blank')blankEl.classList.toggle('open');
  else if(m.c==='timer'){const t=slides[cur].querySelector('.timer');if(t)timerToggle(t);}
  else if(m.c==='replay')replay(slides[cur]);else if(m.c==='clean')document.body.classList.toggle('clean');
  tell();});
addEventListener('keyup',()=>tell());
addEventListener('pagehide',()=>LINK.send({t:'bye'}));

/* P on two screens (Chrome window placement): slides full screen on the projector, notes on the laptop */
const canPlace='getScreenDetails' in window;let screens=null,askedScreens=false;
function findScreens(ask){if(!canPlace||!screen.isExtended)return Promise.resolve(null);
  const q=ask?Promise.resolve('granted'):navigator.permissions.query({name:'window-management'}).then(p=>p.state,()=>'');
  return q.then(st=>st==='granted'?getScreenDetails():null).then(d=>(screens=d&&d.screens.length>1?d:null),()=>null);}
findScreens(false);
function laptop(){return screens?(screens.screens.find(s=>s.isInternal)||screens.currentScreen):null;}
function present(){
  if(canPlace&&screen.isExtended&&!screens&&!askedScreens){askedScreens=true;
    findScreens(true).then(d=>{if(!d){openView('presenter');return;}
      if(navigator.userActivation&&navigator.userActivation.isActive)present();else toast('Thanks. Press P again: the slides go to the projector and the notes open on this screen.',7000);});return;}
  const lap=laptop();
  if(lap){const proj=screens.screens.find(s=>s!==lap);if(!(document.fullscreenElement&&screens.currentScreen===proj))document.documentElement.requestFullscreen({screen:proj}).catch(()=>{});}
  openView('presenter',lap);}

/* go */
drawPosters();
let start=0;const h=parseInt(location.hash.slice(1),10);
if(h>=1&&h<=slides.length)start=h-1;else{try{const r=+sessionStorage.getItem(KEY);if(r>0&&r<slides.length)start=r;}catch(e){}}
show(start);
if(window.SV3D&&!/[?&]view=/.test(location.search)){try{SV3D.start();}catch(e){console.warn('3D unavailable',e);}}
})();
