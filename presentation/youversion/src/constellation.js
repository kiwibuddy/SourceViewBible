/* ══════════ SourceView × YouVersion · the voice constellation (three.js r149) ══════════
   Every voice in SourceView Together is a light (sized by words spoken, coloured by role);
   every pair of voices that speak to each other is a thread. Layout is precomputed by
   tools/layout_network.mjs, so every replay is identical. Registered as SV3D scene "constellation". */
(function(){
function factory(api){
  const THREE=api.THREE;
  const net=(window.SV_DATA||{}).network||{nodes:[],edges:[]};
  const keep=[],remap=new Map();
  net.nodes.forEach((n,i)=>{if(n.g==='narration'||!n.p)return;remap.set(i,keep.length);keep.push(n);});
  const N=keep.length,maxW=Math.max(1,...keep.map(n=>n.w));
  const COL={red:new THREE.Color('#FF5A45'),green:new THREE.Color('#46D9A0'),blue:new THREE.Color('#6BA9FF'),black:new THREE.Color('#AEBACB')};
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(38,16/9,.05,100);camera.position.set(0,.12,3.75);camera.lookAt(0,0,0);
  const group=new THREE.Group();scene.add(group);
  const rnd=i=>{const s=Math.sin(i*127.1+311.7)*43758.5453;return s-Math.floor(s);};

  /* nodes: one Points draw with a soft-glow sprite shader */
  const pos=new Float32Array(N*3),col=new Float32Array(N*3),size=new Float32Array(N),delay=new Float32Array(N),phase=new Float32Array(N);
  const order=keep.map((n,i)=>i).sort((a,b)=>keep[b].w-keep[a].w);const rank=new Float32Array(N);order.forEach((idx,r)=>rank[idx]=r/N);
  keep.forEach((n,i)=>{pos.set(n.p,i*3);const c=COL[n.c]||COL.blue;col.set([c.r,c.g,c.b],i*3);
    size[i]=8+46*Math.sqrt(n.w/maxW);delay[i]=rank[i]*1.5;phase[i]=rnd(i)*6.283;});
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('aColor',new THREE.BufferAttribute(col,3));
  g.setAttribute('aSize',new THREE.BufferAttribute(size,1));g.setAttribute('aDelay',new THREE.BufferAttribute(delay,1));g.setAttribute('aPhase',new THREE.BufferAttribute(phase,1));
  const uni={uT:{value:0},uPR:{value:1},uScale:{value:1}};
  const nodeMat=new THREE.ShaderMaterial({uniforms:uni,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`attribute vec3 aColor;attribute float aSize,aDelay,aPhase;uniform float uT,uPR,uScale;varying vec3 vC;varying float vA;
      void main(){float k=clamp((uT-aDelay)/1.1,0.,1.);k=1.-pow(1.-k,3.);
        vec3 p=position*mix(.04,1.,k);vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
        float tw=.88+.12*sin(uT*1.3+aPhase);gl_PointSize=aSize*uPR*uScale*k*tw*(4.2/-mv.z);vC=aColor;vA=k;}`,
    fragmentShader:`varying vec3 vC;varying float vA;void main(){vec2 d=gl_PointCoord-.5;float r=length(d)*2.;if(r>1.)discard;
      float core=smoothstep(.42,.0,r),halo=smoothstep(1.,.0,r);vec3 c=vC*(.55*halo+.9*core)+vec3(1.)*core*.55;gl_FragColor=vec4(c,(halo*.55+core*.45)*vA);}`});
  group.add(new THREE.Points(g,nodeMat));

  /* threads: additive line segments, brighter for busier pairs */
  const E=net.edges.filter(e=>remap.has(e[0])&&remap.has(e[1]));
  const ep=new Float32Array(E.length*6),ec=new Float32Array(E.length*6);const lmax=Math.log1p(Math.max(1,...E.map(e=>e[2])));
  E.forEach((e,i)=>{const a=remap.get(e[0]),b=remap.get(e[1]);ep.set(keep[a].p,i*6);ep.set(keep[b].p,i*6+3);
    const s=.18+.82*Math.log1p(e[2])/lmax;const ca=COL[keep[a].c]||COL.blue,cb=COL[keep[b].c]||COL.blue;
    ec.set([ca.r*s,ca.g*s,ca.b*s,cb.r*s,cb.g*s,cb.b*s],i*6);});
  const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.BufferAttribute(ep,3));lg.setAttribute('color',new THREE.BufferAttribute(ec,3));
  const lineMat=new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false});
  group.add(new THREE.LineSegments(lg,lineMat));

  /* pulses along the busiest threads */
  const top=E.slice(0,140),PN=70,pp=new Float32Array(PN*3);
  const pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.BufferAttribute(pp,3));
  const pulseU={uO:{value:0},uPR:uni.uPR,uScale:uni.uScale};
  const pulseMat=new THREE.ShaderMaterial({uniforms:pulseU,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`uniform float uPR,uScale;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=10.*uPR*uScale*(4.2/-mv.z);}`,
    fragmentShader:`uniform float uO;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;float a=smoothstep(1.,0.,r);gl_FragColor=vec4(vec3(1.,.97,.9)*a,a*uO);}`});
  group.add(new THREE.Points(pg,pulseMat));

  /* labels for a few well-known voices (DOM, projected each frame) */
  const host=document.querySelector('.gl[data-gl="constellation"]');
  const want=['God','Jesus','Moses','David','Simon Peter','Paul','Abraham','Jeremiah','Job'];
  const labels=[];
  if(host){want.forEach(name=>{const i=keep.findIndex(n=>n.n===name);if(i<0)return;const el=document.createElement('div');
    el.className='cn-label';el.textContent=name==='The Disciples'?'The disciples':name;
    el.style.cssText='position:absolute;left:0;top:0;z-index:3;pointer-events:none;font:700 17px Manrope,system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:rgba(238,243,239,.85);white-space:nowrap;opacity:0;text-shadow:0 2px 10px rgba(0,0,0,.6)';
    host.appendChild(el);labels.push({el,i});});}

  let px=0,py=0,tx=0,ty=0;
  const onMove=e=>{tx=(e.clientX/innerWidth-.5)*2;ty=(e.clientY/innerHeight-.5)*2;};addEventListener('pointermove',onMove);
  const v=new THREE.Vector3();
  function layout(w,h){camera.aspect=w/h;camera.updateProjectionMatrix();
    const vis=2*camera.position.z*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.aspect;group.position.x=vis*.17;
    uni.uPR.value=Math.min(2,window.devicePixelRatio||1);uni.uScale.value=h/1080;}
  return{scene,camera,intro:3.4,
    resize(w,h){layout(w,h);},
    update(t){
      uni.uT.value=t;const still=api.params&&api.params.still;
      px+=(tx-px)*.05;py+=(ty-py)*.05;
      group.rotation.y=-.5+t*.055+px*.12;group.rotation.x=.12+py*.08;
      lineMat.opacity=.7*Math.min(1,Math.max(0,(t-1.4)/1.4));
      pulseU.uO.value=Math.min(1,Math.max(0,(t-2.6)/.8))*.9;
      for(let k=0;k<PN;k++){const e=top[k%top.length];if(!e)break;const a=keep[remap.get(e[0])].p,b=keep[remap.get(e[1])].p;
        const u=((t*.22+rnd(k+3))%1);pp[k*3]=a[0]+(b[0]-a[0])*u;pp[k*3+1]=a[1]+(b[1]-a[1])*u;pp[k*3+2]=a[2]+(b[2]-a[2])*u;}
      pg.attributes.position.needsUpdate=true;
      if(host&&labels.length){group.updateMatrixWorld();const W=host.offsetWidth,H=host.offsetHeight;const lo=Math.min(1,Math.max(0,(t-2.4)/.8));
        labels.forEach(L=>{const p=keep[L.i].p;v.set(p[0],p[1],p[2]).applyMatrix4(group.matrixWorld).project(camera);
          const x=(v.x*.5+.5)*W,y=(-v.y*.5+.5)*H,off=16+size[L.i]*.5;L.el.style.transform=`translate(${(x+off).toFixed(1)}px,${(y-11).toFixed(1)}px)`;L.el.style.opacity=(v.z<1?lo:0).toFixed(3);});}
      if(still){lineMat.opacity=.7;}
    },
    dispose(){removeEventListener('pointermove',onMove);labels.forEach(L=>L.el.remove());g.dispose();lg.dispose();pg.dispose();nodeMat.dispose();lineMat.dispose();pulseMat.dispose();}
  };
}
if(window.SV3D&&SV3D.register)SV3D.register('constellation',factory);
else window.__svPendingScenes=(window.__svPendingScenes||[]).concat([['constellation',factory]]);
})();
