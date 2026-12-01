/* Job reallocator: home.js — the home screen.
   Draws Northern Ireland as a fibre network with light running along it. Once an export is
   loaded, the light follows each crew's planned run. Also keeps the morning checklist and
   the headline numbers up to date by itself. Shares the global scope of the other js/ files. */
(function(){
const H={file:null,checked:{},downloaded:false,data:null};
const hero=$('#home'),cv=$('#fibre'),ctx=cv.getContext('2d');
const RM_=matchMedia('(prefers-reduced-motion: reduce)');
const longDate=iso=>new Date(iso+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
function nextWorkDay(){const d=new Date();d.setDate(d.getDate()+1);if(d.getDay()===6)d.setDate(d.getDate()+2);else if(d.getDay()===0)d.setDate(d.getDate()+1);return d.toISOString().slice(0,10)}
const offOnIso=(c,iso)=>!!c&&Array.isArray(c.off)&&c.off.some(r=>iso>=r.from&&iso<=r.to);
const names=a=>a.length<=3?a.join(', '):a.slice(0,3).join(', ')+' and '+(a.length-3)+' more';

/* ---------- headline and checklist ---------- */
function update(){
  const loaded=!!(BOOK&&PL);
  if(loaded&&H.file!==FILE+'|'+PL.day){H.file=FILE+'|'+PL.day;H.checked={};H.downloaded=false}
  const iso=loaded?isoOf(PL.day):nextWorkDay();
  $('#heroDate').textContent=iso?'Planning '+longDate(iso):'Planning';
  const off=Object.values(CR).filter(c=>!c.removed&&offOnIso(c,iso)).map(c=>c.name).sort();
  const s=(id,t)=>{$(id).textContent=t};
  let st={load:'now',notes:'wait',off:'wait',moves:'wait',dl:'wait'};
  if(!loaded){
    $('#heroH').textContent='Plan tomorrow\'s fibre runs';
    $('#heroL').textContent='Drop in the scheduled bookings export from Dynamics. Every crew gets the shortest run their skills and working day allow, and you get the file back ready to import.';
    $('#heroStats').hidden=true;
    s('#fs1','Waiting for the export');s('#fs2','After loading');s('#fs3',off.length?names(off)+(off.length===1?' is':' are')+' booked off':'Nobody is booked off');s('#fs4','After loading');s('#fs5','After loading');
  }else{
    const crews=[...PL.sets].filter(([e,a])=>e&&a.length).length,jobs=PL.ids.length,mv=PL.moves.length;
    const left=noteJobs().filter(j=>j.day===PL.day&&!noteDone(j)).length;
    let late=0,lastT=null;
    for(const [e,a] of PL.sets){if(!e||!a.length)continue;const t=sched(PL,e,a).last;if(lastT==null||t>lastT)lastT=t;const f=finAt(e);if(f!=null&&t>f+2)late++}
    $('#heroH').textContent=jobs+' jobs for '+crews+' crews';
    $('#heroL').textContent=(mv?mv+' change'+(mv===1?'':'s')+' suggested. ':'Every job is already with the best crew. ')+'Driving comes down from about '+R(PL.before).toLocaleString('en-GB')+' km to '+R(PL.after).toLocaleString('en-GB')+' km.';
    $('#heroStats').hidden=false;
    $('#hsJobs').textContent=jobs;$('#hsCrews').textContent=crews;
    $('#hsMv').textContent=mv;
    $('#hsLast').textContent=lastT!=null?clock(lastT):'–';
    $('#hsLastL').textContent=late?late+' crew'+(late===1?'':'s')+' past finish time':'latest last job';
    $('#hsLastB').classList.toggle('warn',late>0);
    const mine=MAN.size+kept.size;
    st={load:'done',notes:left?'now':'done',off:H.checked.off?'done':'now',moves:(H.checked.moves||mine)?'done':'now',dl:H.downloaded?'done':'now'};
    s('#fs1',jobs+' jobs on '+dayLabel(PL.day));
    s('#fs2',left?left+' still to sort':'All sorted');
    s('#fs3',off.length?names(off)+(off.length===1?' is':' are')+' off':'Nobody is booked off');
    s('#fs4',mv+' suggested'+(mine?', '+mine+' set by you':''));
    s('#fs5',H.downloaded?'Downloaded':left?'Sort the desk notes first':'Ready');
    if(left)st.notes='warn';
  }
  for(const [k,v] of Object.entries(st)){const b=$('#flow [data-step="'+k+'"]');b.className=v==='warn'?'now warn':v;b.disabled=!loaded&&k!=='load'&&k!=='off';b.querySelector('.n').textContent=v==='done'?'✓':b.dataset.num}
  hero.classList.toggle('loaded',loaded);
  const vis=loaded;document.querySelectorAll('.nav [data-need]').forEach(a=>a.hidden=!vis);
  buildScene();
}
$('#flow').addEventListener('click',e=>{
  const b=e.target.closest('[data-step]');if(!b||b.disabled)return;const k=b.dataset.step;
  if(k==='load'){$('#file').click();return}
  if(k==='notes'){openNotes();return}
  if(k==='off'){H.checked.off=true;$('#crews').scrollIntoView({behavior:'smooth',block:'start'});update();return}
  if(k==='moves'){H.checked.moves=true;$('#mapsec').scrollIntoView({behavior:'smooth',block:'start'});update();return}
  if(k==='dl'){$('#bX').click();setTimeout(()=>{const g=$('#gate');if(!g.hidden)g.scrollIntoView({behavior:'smooth',block:'center'})},60)}
});

/* ---------- section links ---------- */
const links=[...document.querySelectorAll('.nav a')];
const io=new IntersectionObserver(es=>{for(const en of es)if(en.isIntersecting){links.forEach(a=>a.setAttribute('aria-current',String(a.getAttribute('href')==='#'+en.target.id)))}},{rootMargin:'-45% 0px -50% 0px'});
links.forEach(a=>{const t=document.querySelector(a.getAttribute('href'));if(t)io.observe(t)});

/* ---------- the fibre map ---------- */
let W=0,Hh=0,DPR=1,scene=null,parts=[],raf=0,running=false,last=0;
const BB=(typeof REGION!=='undefined'&&REGION.bounds)||{lon0:-8.25,lon1:-5.35,lat0:53.98,lat1:55.36},KX=Math.cos((BB.lat0+BB.lat1)/2*Math.PI/180);
function proj(lat,lon){
  const wide=W>980,areaX=wide?W*0.5:0,areaW=wide?W*0.47:W,areaY=Hh*0.06,areaH=Hh*(wide?0.84:0.9);
  const sx=areaW/((BB.lon1-BB.lon0)*KX),sy=areaH/(BB.lat1-BB.lat0),k=Math.min(sx,sy);
  const ox=areaX+(areaW-(BB.lon1-BB.lon0)*KX*k)/2,oy=areaY+(areaH-(BB.lat1-BB.lat0)*k)/2;
  return[ox+(lon-BB.lon0)*KX*k,oy+(BB.lat1-lat)*k];
}
function resize(){
  const r=hero.getBoundingClientRect();DPR=Math.min(2,window.devicePixelRatio||1);W=r.width;Hh=r.height;
  cv.width=Math.round(W*DPR);cv.height=Math.round(Hh*DPR);ctx.setTransform(DPR,0,0,DPR,0,0);buildScene(true);
}
const seg=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
function pathOf(pts,closed){const P=closed?pts.concat([pts[0]]):pts.slice();const L=[0];for(let i=1;i<P.length;i++)L.push(L[i-1]+seg(P[i-1],P[i]));return{P,L,len:L[L.length-1]}}
function at(p,d){d=((d%p.len)+p.len)%p.len;let i=1;while(i<p.L.length-1&&p.L[i]<d)i++;const t=(d-p.L[i-1])/((p.L[i]-p.L[i-1])||1),a=p.P[i-1],b=p.P[i];return[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]}
function buildScene(force){
  if(!W)return;
  const key=BOOK&&PL?'plan:'+FILE+PL.day+':'+PL.moves.length+':'+R(PL.after):'towns';
  if(!force&&scene&&scene.key===key)return;
  const sc={key,nodes:[],edges:[],paths:[],labels:[]};
  if(key==='towns'){
    const T=TOWNS.filter(t=>t[4]!=='nohome').map(t=>({n:t[0],p:proj(t[1],t[2]),big:t[3]===1||t[4]==='home'})); // 'home': small places named on the home map too; 'nohome': left off it
    sc.nodes=T.map(t=>({p:t.p,r:t.big?2.6:1.6}));
    sc.labels=T.filter(t=>t.big).map(t=>({t:t.n,p:t.p}));
    const seen=new Set();
    T.forEach((a,i)=>{T.map((b,j)=>[j,seg(a.p,b.p)]).filter(x=>x[0]!==i).sort((x,y)=>x[1]-y[1]).slice(0,3).forEach(([j])=>{const k=i<j?i+'-'+j:j+'-'+i;if(seen.has(k))return;seen.add(k);sc.edges.push([a.p,T[j].p])})});
    sc.paths=sc.edges.map(e=>pathOf(e,false));
  }else{
    for(const i of PL.ids){const j=J[i];if(j.hasXY)sc.nodes.push({p:proj(j.lat,j.lon),r:1.9})}
    for(const [e,a] of PL.sets){
      if(!e||!a.length)continue;
      const rows=sched(PL,e,a).rows.filter(r=>r[1]!=null).map(r=>J[r[0]]).filter(j=>j.hasXY);
      const b=(BASES[PL.day]||{})[e];
      const pts=(b?[proj(b.lat,b.lon)]:[]).concat(rows.map(j=>proj(j.lat,j.lon)));
      if(pts.length<2)continue;
      const p=pathOf(pts,true);p.col=colOf(e);sc.paths.push(p);
      for(let q=1;q<pts.length;q++)sc.edges.push([pts[q-1],pts[q]]);
      if(b)sc.nodes.push({p:pts[0],r:3,base:true});
    }
    sc.labels=TOWNS.filter(t=>t[4]==='home'||(t[3]===1&&t[4]!=='nohome')).map(t=>({t:t[0],p:proj(t[1],t[2])}));
  }
  scene=sc;
  const n=key==='towns'?Math.min(46,sc.paths.length):sc.paths.length*2;
  parts=[];for(let i=0;i<n;i++){const p=sc.paths[i%sc.paths.length];if(!p||!p.len)continue;parts.push({p,d:Math.random()*p.len,v:(key==='towns'?38:46)+Math.random()*34,hue:Math.random()})}
  if(!running)draw(0);
}
const beam=t=>{const a=[82,178,178],b=[61,127,205],c=[58,9,238];const m=t<.5?[a,b,t*2]:[b,c,(t-.5)*2];return m[0].map((x,i)=>Math.round(x+(m[1][i]-x)*m[2]))};
function draw(dt){
  ctx.clearRect(0,0,W,Hh);
  if(!scene)return;
  // spans
  ctx.lineWidth=1;ctx.strokeStyle='rgba(120,170,230,.16)';ctx.beginPath();
  for(const [a,b] of scene.edges){ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1])}ctx.stroke();
  // town names
  ctx.font='500 11px Archivo,system-ui,sans-serif';ctx.fillStyle='rgba(200,220,255,.38)';
  for(const l of scene.labels)ctx.fillText(l.t,l.p[0]+5,l.p[1]-5);
  // nodes
  for(const n of scene.nodes){ctx.beginPath();ctx.arc(n.p[0],n.p[1],n.r,0,7);ctx.fillStyle=n.base?'rgba(159,224,220,.9)':'rgba(190,210,255,.55)';ctx.fill()}
  // light
  ctx.globalCompositeOperation='lighter';
  for(const q of parts){
    q.d+=q.v*dt;
    const head=at(q.p,q.d),tail=at(q.p,q.d-26);
    const c=beam(q.hue),g=ctx.createLinearGradient(tail[0],tail[1],head[0],head[1]);
    g.addColorStop(0,'rgba('+c+',0)');g.addColorStop(1,'rgba('+c+',.95)');
    ctx.strokeStyle=g;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(tail[0],tail[1]);ctx.lineTo(head[0],head[1]);ctx.stroke();
    ctx.beginPath();ctx.arc(head[0],head[1],2.2,0,7);ctx.fillStyle='rgba('+c+',1)';ctx.fill();
    ctx.beginPath();ctx.arc(head[0],head[1],7,0,7);ctx.fillStyle='rgba('+c+',.12)';ctx.fill();
  }
  ctx.globalCompositeOperation='source-over';
}
function loop(t){if(!running)return;const dt=last?Math.min(.05,(t-last)/1000):0;last=t;draw(dt);raf=requestAnimationFrame(loop)}
function setRun(on){on=on&&!RM_.matches&&!document.hidden;if(on===running)return;running=on;last=0;if(on)raf=requestAnimationFrame(loop);else{cancelAnimationFrame(raf);draw(0)}}
let inView=true;
new IntersectionObserver(es=>{inView=es[0].isIntersecting;setRun(inView)}).observe(hero);
document.addEventListener('visibilitychange',()=>setRun(inView));
RM_.addEventListener('change',()=>setRun(inView));
new ResizeObserver(()=>resize()).observe(hero);

window.HOME={update,downloaded(){H.downloaded=true;update()}};
resize();update();setRun(true);
})();
