/* SourceView Relationships · how the sphere tags are read (pure: no DOM, no three.js)
   The research tags phrases, and a phrase can carry several spheres, so counts are "words touching a sphere":
   they overlap and add up to more than the words spoken. Two rules follow.
   · Shares are always out of words spoken (share), never out of the sum of tags.
   · A single "main" sphere (main) is the most-tagged one. Ties are common (a one-phrase speech has every one of its
     spheres at the same count), so a tie is settled by context (the conversation, then the speaker), then by the
     sphere that is rarer across the whole Bible. Never by list order, which used to hand every tie to Family,
     Economics and Government and almost none to Communication and Celebration.
   Exposes window.SPHERES_LOGIC in the page and module.exports under Node (tests/). */
(function(root){
'use strict';
let baseD=null,base=null;
/* each sphere's share of every tag on every speech: the Bible-wide mix, used to break the last ties */
function bibleMix(D){if(baseD===D&&base)return base;const t=new Float64Array(7);
  for(const s of D.spans){const a=s[7];if(a)for(let j=0;j<7;j++)t[j]+=a[j]||0;}
  const T=t.reduce((x,y)=>x+y,0)||1;baseD=D;base=Array.from(t,x=>x/T);return base;}
/* the most-tagged sphere of counts a (-1 when nothing is tagged); ctx: further count arrays to settle a tie, in order */
function main(D,a,ctx){if(!a)return -1;let m=0;for(let j=0;j<7;j++)if(a[j]>m)m=a[j];if(!(m>0))return -1;
  let c=[];for(let j=0;j<7;j++)if(a[j]===m)c.push(j);
  for(const x of ctx||[]){if(c.length<2)break;if(!x)continue;let best=-1;for(const j of c)if(x[j]>best)best=x[j];if(best>0)c=c.filter(j=>x[j]===best);}
  if(c.length<2)return c[0];const B=bibleMix(D);return c.reduce((p,j)=>B[j]<B[p]?j:p,c[0]);}
/* each sphere's share of the words spoken (0–1; overlapping, so they can add past 1) */
function share(a,words){const w=Math.max(1,words||0);return Array.from({length:7},(_,j)=>Math.min(1,(a&&a[j]||0)/w));}
const API={bibleMix,main,share};
if(typeof module==='object'&&module.exports)module.exports=API;else root.SPHERES_LOGIC=API;
})(typeof window!=='undefined'?window:globalThis);
