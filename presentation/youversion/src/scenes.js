/* ══════════ SourceView × YouVersion · animated chart scenes ══════════
   Built on the NB scene engine (SCN.register): every frame is a pure function of t,
   so R replays, ?scene=id:T scrubs and ?export shows the still frame.
   Every number comes from window.SV_DATA (data/stats.json, data/passages.json). */
(function(){
if(typeof SCN==='undefined')return;   // scenes-engine.js declares SCN with const, so it is global but not on window
const {clamp,ss,inQ,outC,inOut,outBack,spring,rnd,set,mk,f}=SCN.h;
const D=window.SV_DATA||{}, S=D.stats||{}, P=D.passages||{};
const C={narr:'#3A4550',god:'#C0261A',main:'#0E6B4C',else:'#1D46A8',grey:'#CDD5D1'};
const fmt=n=>Math.round(n).toLocaleString('en-US');
const seg=(t,a,b)=>clamp((t-a)/(b-a));
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const mix=(a,b,k)=>{const A=hex(a),B=hex(b);return 'rgb('+A.map((v,i)=>Math.round(v+(B[i]-v)*k)).join(',')+')';};
const txt=(parent,attrs,str)=>{const e=mk('text',attrs,parent);e.textContent=str;return e;};
/* wrap a label into tspans by an approximate character width */
function wrap(el,str,maxW,lh,px){const cw=px*.56,max=Math.max(4,Math.floor(maxW/cw));const words=str.split(' ');let line='',lines=[];
  words.forEach(w=>{if((line+' '+w).trim().length>max&&line){lines.push(line);line=w;}else line=(line+' '+w).trim();});if(line)lines.push(line);
  el.textContent='';lines.forEach((l,i)=>{const ts=mk('tspan',{x:el.getAttribute('x'),dy:i?lh:0},el);ts.textContent=l;});return lines.length;}

/* ─── 02 · red letters → every voice (Matthew 4:1-11 as word bars) ─── */
SCN.register('scRed',{dur:6.4,loop:false,still:6.4,init(root,$){
  const words=[];
  (P.mat4||[]).forEach(b=>{const col=b.color==='red'?'god':b.color==='blue'?'else':b.color==='green'?'main':'narr';
    b.text.replace(/⁽\d+⁾/g,' ').split(/\s+/).filter(Boolean).forEach(w=>words.push({len:(w.replace(/[^A-Za-z0-9’']/g,'')||'x').length,col}));});
  const X0=84,X1=896,Y0=128,Y1=600;let cw=11,lh=44,bh=21,gap=9;
  const lay=()=>{let x=X0,y=Y0;const out=[];for(const w of words){const wd=Math.max(9,w.len*cw);if(x+wd>X1){x=X0;y+=lh;}out.push({x,y,wd,col:w.col});x+=wd+gap;}return{out,h:y+bh-Y0};};
  let L=lay();while(L.h>Y1-Y0&&cw>3){cw*=.94;lh*=.95;bh*=.96;gap*=.96;L=lay();}
  const g=$('rdWords');const R=L.out.map(w=>Object.assign(w,{el:mk('rect',{x:f(w.x,1),y:f(w.y,1),width:f(w.wd,1),height:f(bh,1),rx:f(bh/2,1),fill:C.grey,opacity:0},g)}));
  return{$,R,n:R.length};
},render(c,t){const {$,R,n}=c;
  const redT=seg(t,1.4,2.6),allT=seg(t,3.2,4.6);
  R.forEach((w,i)=>{const k=i/n,ap=outC(seg(t,.1+k*.8,.45+k*.8));
    const fill=w.col==='god'?mix(C.grey,C.god,ss(0,1,clamp(redT*1.5-k*.5))):mix(C.grey,C[w.col],ss(0,1,clamp(allT*1.5-k*.5)));
    set(w.el,{opacity:f(ap,3),fill,transform:'translate(0 '+f((1-ap)*10,2)+')'});});
  const mode=$('rdMode'),bg=$('rdModeBg');
  const st=t<1.4?['PLAIN TEXT','#3A4550','#F3F5F2']:t<3.2?['RED LETTERS','#C0261A','#FBEDEB']:['EVERY VOICE','#0E6B4C','#E9F4EF'];
  if(mode.textContent!==st[0])mode.textContent=st[0];set(mode,{fill:st[1]});set(bg,{fill:st[2]});
  $('rdC1').textContent=fmt(41866*outC(seg(t,1.4,2.8)));
  $('rdC2').textContent=fmt(755205*outC(seg(t,3.2,5.1)));
  set($('rdBar'),{width:f(900*.0554*outC(seg(t,1.4,2.6)),1)});
  set($('rdBar2'),{width:f(900*outC(seg(t,3.2,5.3)),1)});
  set($('rdAmb'),{opacity:f(.9*ss(1.3,2.1,t)*(1-ss(3.1,4.1,t)),3)});
}});

/* ─── 08 · who does the talking: role split + top voices ─── */
SCN.register('scRoles',{dur:6.2,loop:false,still:6.2,init(root,$){
  const W=S.words||755205,rw=S.role_words||{};
  const parts=[{k:'narr',label:'The Narrator',v:(rw.narrator_span||71665)+(rw.unspanned||279043)},{k:'god',label:'God',v:rw.god||183432},{k:'main',label:'Main characters',v:rw.lead||117174},{k:'else',label:'Everyone else',v:rw.support||103891}];
  const g=$('roStack');const cp=mk('clipPath',{id:'roClip'},g);mk('rect',{x:0,y:0,width:1000,height:96,rx:24},cp);
  const inner=mk('g',{'clip-path':'url(#roClip)'},g);mk('rect',{x:0,y:0,width:1000,height:96,fill:'#E4E9E6'},inner);
  let x=0;parts.forEach(p=>{p.x=x;p.w=1000*p.v/W;x+=p.w;p.rect=mk('rect',{x:f(p.x,2),y:0,width:0,height:96,fill:C[p.k]},inner);
    p.pct=txt(g,{x:f(p.x+20,1),y:60,style:'font:800 30px var(--sans);fill:#fff',opacity:0},(100*p.v/W).toFixed(1)+'%');});
  const lg=$('roLegend');parts.forEach((p,i)=>{const it=mk('g',{transform:`translate(${(i%2)*500},${Math.floor(i/2)*66})`,opacity:0},lg);
    mk('circle',{cx:12,cy:12,r:11,fill:C[p.k]},it);txt(it,{x:36,y:20,style:'font:800 25px var(--sans);fill:#101619'},p.label);
    txt(it,{x:36,y:50,style:'font:500 21px var(--sans);fill:#5E6B70'},fmt(p.v)+' words');p.leg=it;});
  const tv=(S.top_voices||[]).slice(0,7),max=tv.length?tv[0].words:1;const bg=$('roBars');
  const bars=tv.map((v,i)=>{const y=i*62,col=v.role==='god'?C.god:v.role==='lead'?C.main:C.else;
    const name=txt(bg,{x:0,y:y+31,style:'font:700 23px var(--sans);fill:#101619',opacity:0},v.name==='An Unnamed Psalmist'?'An unnamed psalmist':v.name);
    mk('rect',{x:280,y:y+8,width:600,height:30,rx:15,fill:'#E4E9E6'},bg);
    const r=mk('rect',{x:280,y:y+8,width:0,height:30,rx:15,fill:col},bg);
    const val=txt(bg,{x:290,y:y+31,style:'font:700 20px var(--sans);fill:#101619',opacity:0},'0');
    return{name,r,val,v:v.words,w:Math.max(30,600*v.words/max)};});
  return{$,parts,bars};
},render(c,t){
  c.parts.forEach((p,i)=>{const t0=.2+i*.32,k=t<t0?0:clamp(spring(0,1,t-t0,6,9),0,1);
    set(p.rect,{width:f(p.w*k+(k>0?1:0),2)});set(p.pct,{opacity:f(ss(t0+.35,t0+.7,t),3)});set(p.leg,{opacity:f(ss(t0+.2,t0+.6,t),3)});});
  c.bars.forEach((b,i)=>{const t0=2+i*.17,dt=Math.max(0,t-t0),k=t<t0?0:clamp(spring(0,1,dt,5,10),0,1.06);
    set(b.r,{width:f(b.w*k,2)});set(b.name,{opacity:f(ss(t0-.25,t0+.2,t),3)});
    b.val.textContent=fmt(b.v*outC(seg(t,t0,t0+1.1)));set(b.val,{x:f(280+b.w*Math.min(k,1)+14,1),opacity:f(ss(t0,t0+.3,t),3)});});
}});

/* ─── 10 · seven research gatherings on a thread + the hours counter ─── */
SCN.register('scIntensives',{dur:5,loop:true,still:5,init(root,$){
  const path=$('inThread'),L=path.getTotalLength();
  const sph=[['Government','South Africa','#FECB01'],['Economics','London','#FF9700'],['Religion','Singapore','#88C807'],['Celebration','Perth','#C44DF8'],['Family','New Zealand','#FF3A2E'],['Education','Kona','#25B8D7'],['Communication','Hollywood','#5A5AD3']];
  const nodes=sph.map((s,i)=>{const fr=.02+i*(.96/6),p=path.getPointAtLength(L*fr);
    const grp=mk('g',{transform:`translate(${f(p.x,1)} ${f(p.y,1)})`,opacity:0},$('inNodes'));
    const halo=mk('circle',{r:30,fill:s[2],opacity:.2},grp);const dot=mk('g',{},grp);
    mk('circle',{r:18,fill:s[2],stroke:'#fff','stroke-width':5,filter:'url(#inShadow)'},dot);
    txt(grp,{x:42,y:-3,style:'font:800 25px var(--sans);fill:#101619'},s[0]);txt(grp,{x:42,y:27,style:'font:500 21px var(--sans);fill:#5E6B70'},s[1]);
    return{grp,halo,dot,fr};});
  return{$,nodes};
},render(c,t){
  set(c.$('inThread'),{'stroke-dashoffset':f(1-outC(seg(t,.2,3.2)),4)});
  c.nodes.forEach((n,i)=>{const at=.2+3*n.fr,a=seg(t,at,at+.5),s=outBack(clamp(a));
    set(n.grp,{opacity:f(clamp(a*2.5),3)});set(n.dot,{transform:'scale('+f(Math.max(.01,s),3)+')'});
    set(n.halo,{r:f(30*s+(t>3.6?4*Math.sin((t-3.6)*1.7+i*.9):0),2)});});
  c.$('inHours').textContent='~'+fmt(40000*outC(seg(t,.4,3.8)));
}});

/* ─── 11 · seven spheres of life ─── */
SCN.register('scSpheres',{dur:4.6,loop:false,still:4.6,init(root,$){
  const sw=S.sphere_words||{};
  const list=[['religion','Religion','#88C807'],['government','Government','#E2B400'],['education','Education','#25B8D7'],['communication','Communication','#5A5AD3'],['economics','Economics','#FF9700'],['family','Family','#FF3A2E'],['celebration','Celebration','#C44DF8']]
    .map(a=>({name:a[1],col:a[2],v:sw[a[0]]||0})).sort((a,b)=>b.v-a.v);
  const max=list[0].v||1,g=$('spBars');
  const rows=list.map((s,i)=>{const grp=mk('g',{transform:`translate(0 ${16+i*104})`,opacity:0},g);
    mk('circle',{cx:30,cy:40,r:24,fill:s.col},grp);
    txt(grp,{x:74,y:32,style:'font:800 26px var(--sans);fill:#101619'},s.name);
    mk('rect',{x:74,y:50,width:600,height:22,rx:11,fill:'#E4E9E6'},grp);
    const bar=mk('rect',{x:74,y:50,width:0,height:22,rx:11,fill:s.col},grp);
    const val=txt(grp,{x:674,y:32,'text-anchor':'end',style:'font:700 21px var(--sans);fill:#5E6B70'},'0');
    return{grp,bar,val,w:600*s.v/max,v:s.v};});
  return{$,rows};
},render(c,t){
  c.rows.forEach((r,i)=>{const t0=.25+i*.2,k=t<t0?0:clamp(spring(0,1,t-t0,5,9),0,1.05);
    set(r.grp,{opacity:f(ss(t0-.15,t0+.25,t),3)});set(r.bar,{width:f(r.w*k,1)});r.val.textContent=fmt(r.v*outC(seg(t,t0,t0+1.3)))+' words';});
}});

/* ─── 19 · how often AI misquotes, and the error nobody measures ─── */
SCN.register('scMisquote',{dur:4.2,loop:true,still:4.2,init(root,$){
  const tk=$('mqTicks');[0,25,50,75,100].forEach(p=>{mk('rect',{x:p*10-1,y:70,width:2,height:12,fill:'rgba(238,243,239,.35)'},tk);
    if(p===0||p===100)txt(tk,{x:p*10,y:104,'text-anchor':p?'end':'start',style:'font:600 18px var(--sans);fill:rgba(238,243,239,.45)'},p+'%');});
  return{$};
},render(c,t){const $=c.$,k=outC(seg(t,.5,2));
  set($('mqFill'),{width:f(450*k,1)});set($('mqGlowR'),{width:f(450*k,1),opacity:f(.4+.12*Math.sin(t*2),3)});
  ['mqLo','mqLbl1'].forEach(id=>set($(id),{opacity:f(ss(.5,1,t),3)}));['mqHi','mqLbl2'].forEach(id=>set($(id),{opacity:f(ss(1.7,2.2,t),3)}));
  set($('mqRow2'),{opacity:f(ss(2.6,3.3,t),3),transform:'translate(0 '+f(420+24*(1-outC(seg(t,2.6,3.6))),1)+')'});
  set($('mqRow2').querySelector('rect'),{'stroke-dashoffset':f(-t*14,1)});
}});

/* ─── 21 · a ground truth for who said it ─── */
SCN.register('scBench',{dur:5,loop:true,still:5,init(root,$){
  const st=[{x:170,y:180,big:'6,485',l1:'speech spans',l2:'speaker and audience',col:C.main},{x:500,y:430,big:'?',l1:'test questions',l2:'who says this, to whom?',col:C.else},{x:830,y:680,big:'',l1:'any AI model',l2:'scored on the speaker',col:C.god}];
  st.forEach((s,i)=>{const grp=mk('g',{transform:`translate(${s.x} ${s.y})`,opacity:0},$('bnStages'));
    mk('circle',{r:94,fill:s.col,opacity:.1},grp);mk('circle',{r:70,fill:'#fff',stroke:s.col,'stroke-width':5,filter:'url(#bnShadow)'},grp);
    if(i<2)txt(grp,{y:i?24:13,'text-anchor':'middle',style:`font:400 ${i?66:40}px var(--display);fill:${s.col}`},s.big);
    else{mk('circle',{r:44,fill:'none',stroke:'#E4E9E6','stroke-width':12},grp);s.arc=mk('circle',{r:44,fill:'none',stroke:s.col,'stroke-width':12,'stroke-linecap':'round',pathLength:1,'stroke-dasharray':'0.28 0.72'},grp);}
    txt(grp,{y:130,'text-anchor':'middle',style:'font:800 26px var(--sans);fill:#101619'},s.l1);txt(grp,{y:162,'text-anchor':'middle',style:'font:500 22px var(--sans);fill:#5E6B70'},s.l2);
    s.grp=grp;});
  const path=$('bnFlow'),L=path.getTotalLength();
  const dots=[...Array(16)].map((_,i)=>mk('circle',{r:7,fill:[C.narr,C.god,C.main,C.else][i%4],opacity:0},$('bnDots')));
  return{$,st,path,L,dots};
},render(c,t){
  c.st.forEach((s,i)=>{const a=seg(t,.2+i*.45,.7+i*.45);set(s.grp,{opacity:f(a,3),transform:`translate(${s.x} ${f(s.y+16*(1-outC(a)),1)})`});
    if(s.arc)set(s.arc,{transform:'rotate('+f(-90+t*140,1)+')'});});
  set(c.$('bnFlow'),{'stroke-dashoffset':f(1-outC(seg(t,.5,2.2)),4)});
  c.dots.forEach((d,i)=>{const on=ss(2.2,2.8,t),u=((t-2.2)*.16+i/16)%1;if(t<2.2){set(d,{opacity:0});return;}
    const p=c.path.getPointAtLength(c.L*u);set(d,{cx:f(p.x,1),cy:f(p.y,1),opacity:f(on*Math.sin(u*Math.PI)*.95,3)});});
  const card=c.$('bnCard');set(card,{opacity:f(ss(2.4,3,t),3),transform:'translate(470 '+f(60+18*(1-outC(seg(t,2.4,3.2))),1)+')'});
  set(c.$('bnAns'),{opacity:f(ss(3.6,4,t),3)});set(c.$('bnAnsT'),{opacity:f(ss(3.7,4.1,t),3)});
}});

/* ─── 23 · seven ways, one at a time ─── */
SCN.register('scLadder',{dur:5.6,loop:false,still:5.6,init(root,$){
  const steps=[['SourceView plans in YouVersion','This month',C.main],['Together joins your Platform','This month',C.main],['A Voices pilot on the Gospels','90 days',C.god],['A data licence for the Bible App','6 months',C.else],['An attribution test for AI','6 to 12 months',C.else],['Voices in more translations','12 months +',C.narr],['A long-term home for the dataset','Long term',C.narr]];
  const W=220,G=20,base=660;
  const cols=steps.map((s,i)=>{const x=i*(W+G),h=270+i*52,y=base-h,ask=i<3;
    const grp=mk('g',{},$('ldSteps'));
    const col=mk('rect',{x,y:base,width:W,height:0,rx:22,fill:ask?'#E9F4EF':'#FFFFFF',stroke:ask?'#0E6B4C':'#DFE5E0','stroke-width':ask?3:2,filter:'url(#ldShadow)'},grp);
    const num=txt(grp,{x:x+24,y:y+72,style:`font:400 64px var(--display);fill:${s[2]}`,opacity:0},String(i+1));
    const ttl=mk('text',{x:x+24,y:y+118,style:'font:800 27px var(--sans);fill:#101619',opacity:0},grp);wrap(ttl,s[0],W-38,33,27);
    const hz=txt(grp,{x:x+24,y:base-26,style:'font:700 17px var(--sans);letter-spacing:.14em;fill:#5E6B70',opacity:0},s[1].toUpperCase());
    return{col,num,ttl,hz,x,y,h};});
  $('ldPath').setAttribute('d','M'+cols.map(k=>(k.x+W/2)+' '+(k.y-18)).join(' L'));
  const by=cols[2].y-92,bx1=2*(W+G)+W,hzG=$('ldHorizon');
  const br=mk('path',{d:`M2 ${by+16} L2 ${by} L${bx1-2} ${by} L${bx1-2} ${by+16}`,fill:'none',stroke:'#0E6B4C','stroke-width':3,opacity:0},hzG);
  const bt=txt(hzG,{x:bx1/2,y:by-16,'text-anchor':'middle',style:'font:800 20px var(--sans);letter-spacing:.18em;fill:#0E6B4C',opacity:0},"TODAY'S ASK");
  return{$,cols,br,bt,base};
},render(c,t){
  c.cols.forEach((k,i)=>{const t0=.2+i*.2,s=t<t0?0:clamp(spring(0,1,t-t0,6,10),0,1.04),h=k.h*s;
    set(k.col,{y:f(c.base-h,1),height:f(Math.max(0,h),1)});const o=ss(t0+.35,t0+.7,t);[k.num,k.ttl,k.hz].forEach(e=>set(e,{opacity:f(o,3)}));});
  set(c.$('ldPath'),{'stroke-dashoffset':f(1-outC(seg(t,1.6,3.6)),4)});
  set(c.br,{opacity:f(ss(3.8,4.4,t),3)});set(c.bt,{opacity:f(ss(4,4.6,t),3)});
}});

/* ─── 25 · tag once, carry it to other translations ─── */
SCN.register('scLang',{dur:5.4,loop:true,still:5.4,init(root,$){
  const seq=[];(P.mat4||[]).forEach(b=>{const n=Math.max(1,Math.round(b.text.split(/\s+/).length/6));for(let i=0;i<n;i++)seq.push(b.color);});
  const N=40,cells=[...Array(N)].map((_,i)=>{const col=seq[Math.floor(i/N*seq.length)]||'black';const k=col==='red'?'god':col==='blue'?'else':col==='green'?'main':'narr';
    return{k,voiced:k!=='narr',aligned:k!=='narr'&&rnd(i+7)<.42};});
  const W=25,sz=20,L=$('lgLayer');
  cells.forEach((c,i)=>{c.x=i*W;c.top=mk('rect',{x:c.x,y:0,width:sz,height:sz,rx:5,fill:C[c.k],opacity:0},L);});
  const rows=[{y:250,label:'NLT · tagged today',mode:'all'},{y:430,label:'Another translation · carried by verse number',mode:'aligned'},{y:610,label:'With word alignment · research we would do together',mode:'rest'}];
  const RG=$('lgRows'),BG=$('lgBeams');
  rows.forEach(r=>{r.g=mk('g',{opacity:0},RG);txt(r.g,{x:0,y:r.y-22,style:'font:700 21px var(--sans);fill:rgba(238,243,239,.78)'},r.label);
    r.rects=cells.map(c=>{const show=r.mode==='all'||(r.mode==='aligned'?c.aligned:(c.voiced&&!c.aligned));
      const el=mk('rect',{x:c.x,y:r.y,width:sz,height:sz,rx:5,fill:show?(r.mode==='rest'?'none':(c.voiced?(c.k==='god'?'#FF5A45':c.k==='main'?'#46D9A0':'#6BA9FF'):'#AEBACB')):'rgba(255,255,255,.08)',stroke:show&&r.mode==='rest'?(c.k==='god'?'#FF5A45':c.k==='main'?'#46D9A0':'#6BA9FF'):'none','stroke-width':2,'stroke-dasharray':r.mode==='rest'?'4 3':'none'},r.g);
      return{el,show,c};});});
  const beams=cells.map((c,i)=>{const toY=c.aligned?430:250;return{c,line:mk('path',{d:`M${c.x+sz/2} ${64+sz} L${c.x+sz/2} ${toY}`,stroke:c.voiced?(c.k==='god'?'#FF5A45':c.k==='main'?'#46D9A0':'#6BA9FF'):'#AEBACB','stroke-width':2,opacity:0,fill:'none'},BG),
    dot:mk('circle',{r:4.5,fill:'#fff',opacity:0,filter:'url(#lgGlow)'},BG),toY};});
  return{$,cells,rows,beams};
},render(c,t){
  c.cells.forEach((cl,i)=>set(cl.top,{opacity:f(ss(.05+i*.012,.35+i*.012,t),3)}));
  c.rows.forEach((r,j)=>{const t0=1+j*.9;set(r.g,{opacity:f(ss(t0,t0+.5,t),3)});
    if(r.mode==='rest')r.rects.forEach((x,i)=>{if(x.show)set(x.el,{'stroke-dashoffset':f(-t*8,1),opacity:f(.55+.45*Math.sin(t*2.2+i*.6),3)});});});
  c.beams.forEach((b,i)=>{const on=b.toY===250?ss(.9,1.4,t):ss(1.9,2.4,t);set(b.line,{opacity:f(on*(b.c.voiced?.38:.16),3)});
    if(t>2.4){const u=((t-2.4)*.45+rnd(i))%1,y0=84,y=y0+(b.toY-y0)*u;set(b.dot,{cx:b.c.x+10,cy:f(y,1),opacity:f(.85*Math.sin(u*Math.PI)*(b.c.voiced?1:.3),3)});}
    else set(b.dot,{opacity:0});});
  set(c.$('lgTotal'),{opacity:f(ss(3.6,4.2,t),3)});
}});

/* ─── 28 · the 90-day pilot ─── */
SCN.register('scPilot',{dur:5,loop:false,still:5,init(root,$){
  const x0=430,x1=1640,wk=(x1-x0)/12,top=70,rh=100;
  const GG=$('plGrid');
  for(let w=0;w<=12;w++)mk('rect',{x:f(x0+w*wk-1,1),y:44,width:2,height:560,fill:'#DFE5E0'},GG);
  for(let w=1;w<=12;w++)txt(GG,{x:f(x0+(w-.5)*wk,1),y:30,'text-anchor':'middle',style:'font:700 17px var(--sans);letter-spacing:.12em;fill:#5E6B70'},'W'+w);
  const rows=[['Agreements','NDA and a data walkthrough',1,2,C.narr],['Plans','Three SourceView plans live',2,6,C.main],['Platform','Together on YouVersion Platform',3,8,C.else],['Voices','A Gospels prototype, with Tyndale',4,10,C.god],['Learn','What readers actually did',8,12,'#B07A00']];
  const RG=$('plRows');
  const R=rows.map((r,i)=>{const y=top+i*rh,g=mk('g',{opacity:0},RG);
    txt(g,{x:0,y:y+30,style:'font:800 27px var(--sans);fill:#101619'},r[0]);txt(g,{x:0,y:y+62,style:'font:500 21px var(--sans);fill:#5E6B70'},r[1]);
    const bx=x0+(r[2]-1)*wk+6,bw=(r[3]-r[2]+1)*wk-12;
    const bar=mk('rect',{x:f(bx,1),y:y+10,width:0,height:48,rx:24,fill:r[4]},g);
    const lab=txt(g,{x:f(bx+22,1),y:y+42,style:'font:700 19px var(--sans);fill:#fff',opacity:0},'Weeks '+r[2]+'–'+r[3]);
    return{g,bar,lab,bw,i};});
  const NG=$('plNow'),dy=top+5*rh+30,dx=x1-24;
  const dia=mk('rect',{x:-22,y:-22,width:44,height:44,rx:6,fill:'#0E6B4C',transform:`translate(${dx} ${dy}) rotate(45) scale(0)`},NG);
  const dl=txt(NG,{x:dx-48,y:dy+9,'text-anchor':'end',style:'font:800 26px var(--sans);fill:#0E6B4C',opacity:0},'Week 12: decide the next step together');
  return{$,R,dia,dl,dx,dy};
},render(c,t){
  c.R.forEach(r=>{const t0=.2+r.i*.32,k=t<t0?0:clamp(spring(0,1,t-t0,6,10),0,1.03);
    set(r.g,{opacity:f(ss(t0-.2,t0+.2,t),3)});set(r.bar,{width:f(r.bw*k,1)});set(r.lab,{opacity:f(ss(t0+.4,t0+.7,t),3)});});
  const s=outBack(seg(t,2.4,3));set(c.dia,{transform:`translate(${c.dx} ${c.dy}) rotate(45) scale(${f(s,3)})`});set(c.dl,{opacity:f(ss(2.6,3.1,t),3)});
}});
})();
