/* Job reallocator: optimiser.js (loaded in order by index.html; all files share one global scope) */
/* ---------- routing ---------- */
function pathLen(o,st){let s=0;for(let i=1;i<o.length;i++)s+=D(o[i-1],o[i]);if(st&&o.length)s+=dS(st,o[0])+dS(st,o[o.length-1]);return s}
function tsp(ids,st){
 const n=ids.length;
 if(!n)return{km:0,order:[]};
 if(n===1)return{km:st?2*dS(st,ids[0]):0,order:ids.slice()};
 if(n<=9){
  const NM=1<<n,INF=1e18,dp=new Float64Array(NM*n).fill(INF),par=new Int8Array(NM*n).fill(-1);
  for(let i=0;i<n;i++)dp[(1<<i)*n+i]=st?dS(st,ids[i]):0;
  for(let m=1;m<NM;m++)for(let i=0;i<n;i++){const v=dp[m*n+i];if(v>=INF||!(m>>i&1))continue;
   for(let k=0;k<n;k++){if(m>>k&1)continue;const nm=m|1<<k,c=v+D(ids[i],ids[k]);if(c<dp[nm*n+k]){dp[nm*n+k]=c;par[nm*n+k]=i}}}
  let best=INF,bi=0;const full=NM-1;
  for(let i=0;i<n;i++){const c=dp[full*n+i]+(st?dS(st,ids[i]):0);if(c<best){best=c;bi=i}}
  const order=[];let m=full,i=bi;while(i>=0){order.push(ids[i]);const p=par[m*n+i];m&=~(1<<i);i=p}
  return{km:best,order:order.reverse()};
 }
 let best=null;
 for(const s0 of (st?[null]:ids.slice(0,12))){
  const rest=new Set(ids);let o=[],cur=s0;if(cur!==null){o.push(cur);rest.delete(cur)}
  while(rest.size){let bi=null,bd=1e18;for(const k of rest){const d=cur===null?dS(st,k):D(cur,k);if(d<bd){bd=d;bi=k}}o.push(bi);rest.delete(bi);cur=bi}
  let imp=true;while(imp){imp=false;for(let a=0;a<o.length-1;a++)for(let b=a+1;b<o.length;b++){const t=o.slice(0,a).concat(o.slice(a,b+1).reverse(),o.slice(b+1));if(pathLen(t,st)<pathLen(o,st)-1e-9){o=t;imp=true}}}
  const km=pathLen(o,st);if(!best||km<best.km)best={km,order:o};
 }
 return best;
}
const RM=new Map(),BASES={};
function route(day,e,arr){
 const key=day+'|'+e+'|'+arr.slice().sort((a,b)=>a-b).join(',');
 let r=RM.get(key);if(r)return r;
 r=tsp(arr.filter(i=>J[i].hasXY),e?(BASES[day]||{})[e]:null);RM.set(key,r);return r;
}
const rt=(p,e,a)=>route(p.day,e,a);
function medoid(ids){let b=null,bd=1e18;for(const i of ids){let s=0;for(const k of ids)s+=D(i,k);if(s<bd){bd=s;b=i}}return b==null?null:{lat:J[b].lat,lon:J[b].lon,est:J[b].town}}

/* ---------- optimiser ---------- */
function rng(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function optimise(day){
 const T0=performance.now(),BEST=S.planMode==='best',MK=BEST?0:(Number(S.moveKm)||0),BUD=BEST?5000:2500;
 const CM=new Map();
 const parked=[],ids=J.filter(j=>j.day===day).map(j=>j.i);
 const orig={},oc={},om={};
 ENG.forEach(e=>{oc[e]=0;om[e]=0});
 ids.forEach(i=>{const e=J[i].eng;orig[i]=e;if(e){oc[e]=(oc[e]||0)+1;om[e]=(om[e]||0)+J[i].len}});
 const manOf=i=>{const f=MAN.get(J[i].wo);return f&&CR[f]&&avail(f,day)?f:null};
 const working=new Set([...ids.map(i=>orig[i]),...parked.map(i=>J[i].eng),...ids.map(manOf)].filter(Boolean)),avl=e=>avail(e,day)&&(S.idleOK||working.has(e)||!!(CR[e]&&CR[e].extra));
 const base=BASES[day]={};
 for(const e of ENG)base[e]=(CR[e]&&CR[e].start)||medoid(ids.concat(parked).filter(i=>(i in orig?orig[i]:J[i].eng)===e&&J[i].hasXY));
 const forced={};ids.forEach(i=>{const mf=manOf(i);if(mf){if(mf!==orig[i])forced[i]=mf;return}const f=forceTo(J[i]);if(f&&f!==orig[i]&&avail(f,day))forced[i]=f});
 const soloKeep=new Set();if(SOLO)for(const e of ENG){if(!soloOn(CR[e]))continue;ids.filter(i=>orig[i]===e&&isInt(J[i])).slice(0,SOLO.int).forEach(i=>soloKeep.add(i))}
 const locked=new Set(ids.filter(i=>{const j=J[i];return !j.hasXY||(kept.has(j.wo)&&(!j.eng||avail(j.eng,day)))||!!manOf(i)||(i in forced)||(S.keepLeadIn&&isLead(j)&&j.eng&&avail(j.eng,day)&&!cant(CR[j.eng],j)&&(!(soloOn(CR[j.eng])&&isInt(j))||soloKeep.has(i)))}));
 const maxM=Number(S.maxMetres)||0,dw=Number(S.directW)||1;
 const MD=+S.maxDrive||0,PPon=!!S.ppFirst&&ENG.some(x=>CR[x]&&!CR[x].removed&&CR[x].wot==='Add'&&avl(x));
 const penW=(e,arr)=>{
  const c=CR[e]||newCrew(e),av=avl(e);let pen=0,met=0;
  for(const i of arr){const j=J[i];if(!av)pen+=10000;if(cant(c,j))pen+=5000;met+=j.len}
  const hasMax=c.max!==''&&c.max!=null,lim=hasMax?Number(c.max):Math.max(S.maxJobs,oc[e]||0);
  if(arr.length>lim)pen+=(arr.length-lim)*(hasMax?2000:400);
  {const so=soloOver(c,arr);if(so)pen+=(so.of+so.oi)*2000}
  const mn=av?Math.min(S.minJobs,oc[e]||0,lim):0;
  if(arr.length<mn)pen+=(mn-arr.length)*400;
  const hasMin=c.min!==''&&c.min!=null,cmin=hasMin?Math.min(Number(c.min),lim):0;
  if(av&&hasMin&&base[e]&&arr.length<cmin)pen+=(cmin-arr.length)*300;
  const ft=hasMin?0:Math.min(Number(S.fillTo)||0,lim),fw=Number(S.fillW)||0;
  if(av&&fw&&base[e]&&arr.length<ft)pen+=(ft-arr.length)*fw*(c.type==='Contractor'?1/dw:1);
  if(maxM){const lm=Math.max(maxM,om[e]||0);if(met>lm)pen+=(met-lm)*3}
  if(MD&&base[e]&&!c.noDrive&&c.wot!=='Add')for(const i of arr)if(J[i].hasXY&&driveMin(dS(base[e],i))>MD)pen+=5000;
  if(PPon&&c.wot!=='Add')for(const i of arr)if(isAdd(J[i])||isInt(J[i]))pen+=60;
  return[pen,c.type==='Contractor'?1/dw:1];
 };
 const ec=(e,arr)=>{
  const key=e+'|'+arr.slice().sort((a,b)=>a-b).join(',');let v=CM.get(key);if(v!==undefined)return v;
  if(!e){v=arr.length*10000;CM.set(key,v);return v}
  const[pen,w]=penW(e,arr),r=route(day,e,arr),b=base[e];let dk=r.km;if(b&&r.order.length)dk-=dS(b,r.order[0])+dS(b,r.order[r.order.length-1]);v=r.km*w+pen+finPen(e,arr,dk);CM.set(key,v);return v;
 };
 const movable=ids.filter(i=>!locked.has(i));
 const elig=ENG.filter(e=>avl(e));
 const near={};
 for(const i of movable){
  const j=J[i],fit=e=>!cant(CR[e],j);
  let c=elig.filter(e=>fit(e)&&((base[e]&&dS(base[e],i)<=(CR[e]&&CR[e].min!==''&&CR[e].min!=null?130:80))||ids.some(k=>orig[k]===e&&J[k].hasXY&&D(i,k)<=65)));
  if(!c.length)c=elig.filter(fit);
  if(!c.length)c=elig.filter(e=>!cant(CR[e],j));
  if(isAdd(j)||isInt(j))for(const e of elig)if(CR[e]&&CR[e].wot==='Add'&&fit(e)&&!c.includes(e))c.push(e);
  near[i]=new Set(c);
 }
 const total=st=>{let s=0;for(const [e,a] of st.sets)s+=ec(e,a);for(const i of ids)if(st.cur[i]!==orig[i])s+=MK;return s};
 let best=null;
 const LS1=(sets,cur,r)=>{
  const ord=movable.slice();
  let imp=true,pass=0;
  while(imp&&pass<25){imp=false;pass++;
   for(let a=ord.length-1;a>0;a--){const b=Math.floor(r()*(a+1));[ord[a],ord[b]]=[ord[b],ord[a]]}
   for(const i of ord){
    const A=cur[i],aA=sets.get(A),wo=aA.filter(x=>x!==i),base0=ec(A,aA)-ec(A,wo);
    let bd=-1e-9,bE=null;
    for(const B of near[i]){if(B===A)continue;const aB=sets.get(B);
     const d=ec(B,aB.concat(i))-ec(B,aB)-base0+MK*((B!==orig[i])-(A!==orig[i]));
     if(d<bd){bd=d;bE=B}}
    if(bE){sets.set(A,wo);sets.set(bE,sets.get(bE).concat(i));cur[i]=bE;imp=true}
   }
   for(let x=0;x<ord.length;x++)for(let y=x+1;y<ord.length;y++){
    const i=ord[x],k=ord[y],A=cur[i],B=cur[k];
    if(A===B||!A||!B||!J[i].hasXY||!J[k].hasXY||D(i,k)>45||!near[i].has(B)||!near[k].has(A))continue;
    const aA=sets.get(A),aB=sets.get(B),nA=aA.filter(z=>z!==i).concat(k),nB=aB.filter(z=>z!==k).concat(i);
    const d=ec(A,nA)+ec(B,nB)-ec(A,aA)-ec(B,aB)+MK*((B!==orig[i])-(A!==orig[i])+(A!==orig[k])-(B!==orig[k]));
    if(d<-1e-9){sets.set(A,nA);sets.set(B,nB);cur[i]=B;cur[k]=A;imp=true}
   }
  }
 };
 /* pair re-split: pool two crews' movable jobs, order them as one tour, and try every way of cutting that tour in two.
    This untangles runs that cross each other, which single moves and swaps can't fix. */
 const mvk=(arr,e)=>{let v=0;for(const i of arr)if(e!==orig[i])v+=MK;return v};
 const pairPass=(sets,cur,only,keep)=>{
  let any=false;const cr=only||[...sets.keys()].filter(e=>e&&avl(e)&&base[e]);
  for(let x=0;x<cr.length;x++)for(let y=x+1;y<cr.length;y++){
   const A=cr[x],B=cr[y],aA=sets.get(A),aB=sets.get(B);
   const mA=aA.filter(i=>!locked.has(i)&&J[i].hasXY),mB=aB.filter(i=>!locked.has(i)&&J[i].hasXY),pool=mA.concat(mB),n=pool.length;
   if(n<2||n>22)continue;
   let close=false;
   if(mA.length&&mB.length){for(const i of mA){for(const k of mB)if(D(i,k)<=30){close=true;break}if(close)break}}
   else{const e=mA.length?B:A;close=pool.some(i=>dS(base[e],i)<=40)}
   if(!close&&!keep)continue;
   const fA=aA.filter(i=>!mA.includes(i)),fB=aB.filter(i=>!mB.includes(i));
   const now=ec(A,aA)+ec(B,aB)+mvk(mA,A)+mvk(mB,B);
   const ap=(e,seg,fx)=>{const b=base[e];ap.leg=0;if(!seg.length&&!fx.length)return 0;
    const o=seg.slice();
    for(const f of fx){let bi=0,bd=1e18;for(let q=0;q<=o.length;q++){const a=q?o[q-1]:null,c=q<o.length?o[q]:null;
      const d=(a==null?dS(b,f):D(a,f))+(c==null?dS(b,f):D(f,c))-(a==null?(c==null?0:dS(b,c)):(c==null?dS(b,a):D(a,c)));if(d<bd){bd=d;bi=q}}o.splice(bi,0,f)}
    let km=dS(b,o[0])+dS(b,o[o.length-1]);ap.leg=dS(b,o[0])+dS(b,o[o.length-1]);for(let q=1;q<o.length;q++)km+=D(o[q-1],o[q]);return km};
   const sc=(e,seg,fx)=>{const all=fx.concat(seg),[pn,w]=penW(e,all),k=ap(e,seg,fx);return k*w+pn+finPen(e,all,k-(ap.leg||0))+mvk(seg,e)};
   const cand=[],seen=new Set();
   const tours=[route(day,A,pool).order,route(day,B,pool).order];
   for(const T of tours){if(T.length!==n)continue;
    for(let st=0;st<n;st++)for(let L=st?1:0;L<=(st?n-1:n);L++){
     if(keep&&L!==mA.length)continue;
     const p1=[],p2=[];for(let q=0;q<n;q++)(q<L?p1:p2).push(T[(st+q)%n]);
     const k=p1.slice().sort((a,b)=>a-b).join(',');if(seen.has(k))continue;seen.add(k);
     cand.push([sc(A,p1,fA)+sc(B,p2,fB),p1,p2]);
    }}
   cand.sort((a,b)=>a[0]-b[0]);
   let bv=now-0.5,bs=null;
   for(const[,p1,p2] of cand.slice(0,4)){const v=ec(A,fA.concat(p1))+ec(B,fB.concat(p2))+mvk(p1,A)+mvk(p2,B);if(v<bv){bv=v;bs=[p1,p2]}}
   if(bs){sets.set(A,fA.concat(bs[0]));sets.set(B,fB.concat(bs[1]));bs[0].forEach(i=>cur[i]=A);bs[1].forEach(i=>cur[i]=B);any=true}
  }
  return any;
 };
 for(const seed of (BEST?[7,19,43,71,97,131,173,211,257,307]:[7,19,43])){
  if(BEST&&best&&performance.now()-T0>BUD)break;
  const r=rng(seed),sets=new Map([...ENG,''].map(e=>[e,[]])),cur={};
  ids.forEach(i=>{const e0=forced[i]||orig[i];cur[i]=e0;if(!sets.has(e0))sets.set(e0,[]);sets.get(e0).push(i)});
  LS1(sets,cur,r);{let k=0;while(k<4&&performance.now()-T0<BUD&&pairPass(sets,cur)){LS1(sets,cur,r);k++}}
  const st={sets,cur},t=total(st);
  if(!best||t<best.t-1e-6)best={t,sets,cur,r};
 }
 /* most efficient: keep pulling out a patch of nearby jobs and putting them back in the cheapest way, keeping any improvement */
 if(BEST&&movable.length>3){
  const r=rng(991),mv=movable.filter(i=>J[i].hasXY);let tries=0;
  while(mv.length>3&&performance.now()-T0<BUD&&tries<400){tries++;
   const sets=new Map([...best.sets].map(([e,a])=>[e,a.slice()])),cur=Object.assign({},best.cur);
   const sj=mv[Math.floor(r()*mv.length)],k=Math.min(mv.length,5+Math.floor(r()*8));
   const rem=mv.slice().sort((a,b)=>D(sj,a)-D(sj,b)).slice(0,k);
   for(const i of rem){const e=cur[i];sets.set(e,(sets.get(e)||[]).filter(x=>x!==i))}
   for(let a=rem.length-1;a>0;a--){const b=Math.floor(r()*(a+1));[rem[a],rem[b]]=[rem[b],rem[a]]}
   for(const i of rem){let bd=1e18,bE=cur[i];
    for(const B of near[i]){const aB=sets.get(B)||[];const d=ec(B,aB.concat(i))-ec(B,aB)+MK*(B!==orig[i]);if(d<bd){bd=d;bE=B}}
    if(!sets.has(bE))sets.set(bE,[]);sets.set(bE,sets.get(bE).concat(i));cur[i]=bE}
   LS1(sets,cur,r);
   const t=total({sets,cur});
   if(t<best.t-1e-6){best={t,sets,cur,r};if(performance.now()-T0<BUD&&pairPass(best.sets,best.cur)){LS1(best.sets,best.cur,r);best.t=total(best)}}
  }
 }
 /* even split: crews ticked "share evenly" with the same work order types get the same number of jobs (within one) */
 const EVEN=[];
 {const gm=new Map();for(const e of ENG){const c=CR[e];if(c&&c.even&&avl(e)&&base[e]){const k=wocOf(c);if(!gm.has(k))gm.set(k,[]);gm.get(k).push(e)}}
  for(const G of gm.values()){if(G.length<2)continue;
   const S_=best.sets,C_=best.cur,cnt=e=>(S_.get(e)||[]).length;
   for(let it=0;it<300;it++){
    const m=G.reduce((a,e)=>a+cnt(e),0),lo=Math.floor(m/G.length),hi=Math.ceil(m/G.length);
    const over=G.filter(e=>cnt(e)>hi||(cnt(e)>lo&&G.some(f=>cnt(f)<lo))),under=G.filter(e=>cnt(e)<lo||(cnt(e)<hi&&G.some(f=>cnt(f)>hi)));
    if(!over.length||!under.length)break;
    let bd=1e18,bm=null;
    for(const A of over)for(const B of under){if(A===B)continue;const aA=S_.get(A),aB=S_.get(B),c0=ec(A,aA)+ec(B,aB);
     for(const i of aA){if(locked.has(i))continue;const d=ec(A,aA.filter(x=>x!==i))+ec(B,aB.concat(i))-c0+MK*((B!==orig[i])-(A!==orig[i]));if(d<bd){bd=d;bm=[A,B,i]}}}
    if(!bm)break;const[A,B,i]=bm;S_.set(A,S_.get(A).filter(x=>x!==i));S_.set(B,S_.get(B).concat(i));C_[i]=B;
   }
   for(let r2=0;r2<4;r2++){let imp=pairPass(S_,C_,G,true);
    for(let x=0;x<G.length;x++)for(let y=x+1;y<G.length;y++){const A=G[x],B=G[y];
     for(const i of S_.get(A).slice())for(const k of S_.get(B).slice()){if(locked.has(i)||locked.has(k)||C_[i]!==A||C_[k]!==B)continue;
      const aA=S_.get(A),aB=S_.get(B),nA=aA.filter(z=>z!==i).concat(k),nB=aB.filter(z=>z!==k).concat(i);
      const d=ec(A,nA)+ec(B,nB)-ec(A,aA)-ec(B,aB)+MK*((B!==orig[i])-(A!==orig[i])+(A!==orig[k])-(B!==orig[k]));
      if(d<-1e-9){S_.set(A,nA);S_.set(B,nB);C_[i]=B;C_[k]=A;imp=true}}}
    if(!imp)break}
   EVEN.push(G.map(e=>[e,cnt(e)]));
  }}
 OPT_MS=Math.round(performance.now()-T0);
 const origSets=new Map([...ENG,''].map(e=>[e,ids.filter(i=>orig[i]===e)]));
 const rk=(e,a)=>e?route(day,e,a).km:0;
 const moved=ids.filter(i=>best.cur[i]!==orig[i]);
 const used=new Set(),moves=[];
 for(const i of moved){
  if(used.has(i))continue;used.add(i);
  const A=orig[i],B=best.cur[i];
  const k=moved.find(z=>!used.has(z)&&orig[z]===B&&best.cur[z]===A);
  const grp=k!==undefined?[i,k]:[i];if(k!==undefined)used.add(k);
  const sA=best.sets.get(A)||[],sB=best.sets.get(B)||[];
  const rA=sA.filter(z=>!grp.includes(z)).concat(grp.filter(z=>orig[z]===A)),rB=sB.filter(z=>!grp.includes(z)).concat(grp.filter(z=>orig[z]===B));
  const save=rk(A,rA)+rk(B,rB)-rk(A,sA)-rk(B,sB);
  moves.push({grp,from:A,to:B,save});
 }
 const split=sets=>{let d=0,k=0;for(const e of ENG){const km=rk(e,sets.get(e)||[]);if(CR[e]&&CR[e].type==='Contractor')k+=km;else d+=km}return[d,k]};
 const [bd0,bc0]=split(origSets),[ad0,ac0]=split(best.sets);
 const limOf=e=>{const c=CR[e];return c&&c.max!==''&&c.max!=null?Number(c.max):Math.max(S.maxJobs,oc[e]||0)};
 const ownMin=e=>{const c=CR[e];return c&&c.min!==''&&c.min!=null?Math.min(Number(c.min),limOf(e)):null};
 const light=Number(S.fillW)?ENG.filter(e=>ownMin(e)==null&&avl(e)&&base[e]&&(best.sets.get(e)||[]).length<Math.min(Number(S.fillTo)||0,limOf(e))).map(e=>[e,(best.sets.get(e)||[]).length]):[];
 const short=ENG.filter(e=>ownMin(e)!=null&&avl(e)&&(best.sets.get(e)||[]).length<ownMin(e)).map(e=>[e,(best.sets.get(e)||[]).length,ownMin(e),!base[e]]);
 const idle=S.idleOK?[]:ENG.filter(e=>avail(e,day)&&!working.has(e)&&!(CR[e]&&CR[e].extra));
 const noBase=ENG.filter(e=>CR[e]&&CR[e].extra&&avail(e,day)&&!working.has(e)&&!base[e]);
 const p={day,ids,orig,cur:best.cur,sets:best.sets,origSets,moves,before:bd0+bc0,after:ad0+ac0,dir:[bd0,ad0],con:[bc0,ac0],oc,locked,light,idle,noBase,short,EVEN,parked,unfit:ids.filter(i=>{const e=best.cur[i];return e&&CR[e]&&!locked.has(i)&&cant(CR[e],J[i])}).map(i=>[i,best.cur[i]])};
 for(const m of moves)m.why=reason(m,p);
 moves.sort((a,b)=>(b.why&&b.why.hard?1:0)-(a.why&&a.why.hard?1:0)||b.save-a.save);
 return p;
}
function reason(m,p){
 if(m.grp.some(i=>MAN.get(J[i].wo)===p.cur[i]))return m.grp.every(i=>RLK.has(J[i].wo))?{t:'Locked',hard:true,man:true,rl:true}:{t:'Your change',hard:true,man:true};
 const j=J[m.grp[0]],f=m.from;if(m.grp.length===1&&forceTo(j)===m.to)return{t:'Desk note says reassign to '+first(m.to),hard:true};
 if(!f)return{t:'Was unassigned',hard:true};
 const c=CR[f],n=first(f);if(!c)return null;
 if(c.removed)return{t:n+' isn\'t on the crew list',hard:true};
 if(offOn(c,p.day))return{t:n+' is off',hard:true};
 for(const z of m.grp){const oz=p.orig[z],cz=CR[oz],r=cz&&cant(cz,J[z]);if(r)return{t:first(oz)+' doesn\'t do '+r,hard:true}}
 if(m.grp.length>1)return null;
 const to=CR[m.to];
 if(c.max!==''&&c.max!=null&&(p.oc[f]||0)>Number(c.max))return{t:n+' is over their max',hard:true};
 {const so=soloOver(c,p.origSets.get(f)||[]);if(so&&(so.of&&isFull(j)||so.oi&&isInt(j)))return{t:n+' is a 1-man crew ('+(isFull(j)?SOLO.full+' full installs':SOLO.int+' internal install'+(SOLO.int===1?'':'s'))+' a day)',hard:true}}
 const tc=CR[m.to];if(tc&&tc.min!==''&&tc.min!=null){if((p.oc[m.to]||0)<Number(tc.min))return{t:'Gets '+first(m.to)+' to their minimum',hard:false}}
 else if(Number(S.fillW)&&(p.oc[m.to]||0)<(Number(S.fillTo)||0))return{t:'Tops up '+first(m.to)+'\'s day',hard:false};
 return null;
}
const PLANS=new Map();
const plan=d=>{if(!PLANS.has(d))PLANS.set(d,optimise(d));return PLANS.get(d)};
