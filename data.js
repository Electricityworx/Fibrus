/* Job reallocator: data.js (loaded in order by index.html; all files share one global scope) */
/* ---------- data ---------- */
const COLS={wo:/^work order number$/i,when:/^booking time start/i,town:/^town/i,street:/^street(\s*\(|\s*3$|$)/i,num:/^(building number|street 2$)/i,pc:/^postal code/i,eng:/^(assigned engineer|full name \(assigned engineer\)(\s*\(user\))?)$/i,lat:/^latitude$/i,lon:/^longitude$/i,feed:/^feed type/i,len:/^length/i,status:/^address status/i,inst:/^install type/i,zone:/^zone/i,reg:/^regarding/i,note:/(comment|note)/i,jtype:/(work\s*order\s*type|order\s*type|job\s*type|incident\s*type|^type\b|category|service\s*call)/i};
let BOOK=null,J=[],ENG=[],DAYS=[],DAY=null,N=0,DM=null,FILE='',HASJT=false,OPT_MS=0;
const kept=new Set(),MAN=new Map(),RLK=new Set();let JB=null;// RLK: jobs locked with the crew the tool chose (not a change you made)
/* Locks stay in this browser between visits (work order numbers and crew names only) until the job's day has passed. */
let LOCKS={};
function restoreLocks(){kept.clear();MAN.clear();RLK.clear();LOCKS={};
 const t=new Date().toISOString().slice(0,10),o=LS.get('jr.locks',{});
 for(const [wo,v] of Object.entries(o&&typeof o==='object'?o:{})){if(!v||typeof v.d!=='string'||v.d<t)continue;LOCKS[wo]=v;if(v.e)MAN.set(wo,v.e);else kept.add(wo);if(v.r)RLK.add(wo)}}
restoreLocks();
function saveLocks(){
 const t=new Date().toISOString().slice(0,10),dOf=new Map(J.map(j=>[j.wo,isoOf(j.day)])),o={},dd=wo=>dOf.get(wo)||(LOCKS[wo]&&LOCKS[wo].d)||'';
 for(const [wo,v] of Object.entries(LOCKS))if(!dOf.has(wo)&&v.d>=t)o[wo]=v;// jobs that aren't in this export keep their lock until their day
 for(const wo of kept){const d=dd(wo);if(d&&d>=t)o[wo]={d}}
 for(const [wo,e] of MAN){const d=dd(wo);if(d&&d>=t)o[wo]=RLK.has(wo)?{d,e,r:1}:{d,e}}
 for(const wo of Object.keys(o))if(dOf.has(wo)&&!kept.has(wo)&&!MAN.has(wo))delete o[wo];
 LOCKS=o;LS.set('jr.locks',o)}
// Lock jobs with the crew the plan gives them, so re-planning and later changes leave them where they are
function lockRun(ids){let n=0;for(const i of ids){const j=J[i],cur=PL.cur[i];if(!cur||!j.hasXY)continue;if(cur===(PL.orig[i]||'')){kept.add(j.wo);MAN.delete(j.wo);RLK.delete(j.wo)}else{MAN.set(j.wo,cur);kept.delete(j.wo);RLK.add(j.wo)}n++}return n}
function unlockRun(ids){for(const i of ids){const wo=J[i].wo;MAN.delete(wo);kept.delete(wo);RLK.delete(wo)}}
const jobType=j=>/lead\s*in\s*complete/i.test(j.status)?'Internal':/no\s*lead\s*in/i.test(j.status)?'Full':/internal/i.test(j.inst)?'Internal':/full/i.test(j.inst)?'Full':'';
const isSvc=j=>/^\s*SRV/i.test(j.wo)||/^\s*SRV/i.test(j.reg||'')||/service/i.test(j.jtype||'');
const isAdd=j=>!isSvc(j)&&/add\W*on/i.test(j.jtype||'');
const jobMin=j=>{if(isSvc(j))return +S.svcMin||0;if(isAdd(j)||isInt(j))return +S.addMin||0;const L=+j.len||0,up=+S.instUpTo||0,st=+S.stepM||0;return(zoneOf(j)==='Stratum'?(+S.instMinS||0):(+S.instMin||0))+(L>up&&st>0?Math.ceil((L-up)/st-1e-9)*(+S.stepMin||0):0)};
const driveMin=km=>+S.speed>0?km/(+S.speed)*60:0;
const fmtH=m=>{m=Math.round(m);const h=Math.floor(m/60),mm=m%60;return h?h+'h'+(mm?' '+mm+'m':''):mm+'m'};
const siteMin=arr=>arr.reduce((s,i)=>s+jobMin(J[i]),0);
const hm=t=>{const m=/^(\d{1,2}):(\d{2})$/.exec(String(t||''));return m?+m[1]*60+ +m[2]:null};
const clock=m=>{m=Math.round(m);return String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(((m%60)+60)%60).padStart(2,'0')};
const startMin=()=>hm(S.start)??480;
const finAt=e=>{const c=CR[e];return hm(c&&c.fin)??hm(S.finish)};
const finLim=e=>{const f=finAt(e);return f==null?0:Math.max(1,f-startMin())};
const finPen=(e,arr,dk)=>{const lim=finLim(e);if(!lim||!arr.length)return 0;const o=siteMin(arr)+driveMin(dk)-lim;return o>0?o*3:0};
function sched(p,e,arr){
 const r=rt(p,e,arr),b=(BASES[p.day]||{})[e];let ord=r.order.slice();
 if(b&&ord.length>1&&dS(b,ord[0])>dS(b,ord[ord.length-1]))ord.reverse();
 // The start time is when the crew arrives at their first job; the drive there comes before it.
 let t=startMin(),prev=null,leave=t;const rows=[];
 for(const i of ord){if(prev==null)leave=t-driveMin(b?dS(b,i):0);else t+=driveMin(D(prev,i));const a=t;t+=jobMin(J[i]);rows.push([i,a,t]);prev=i}
 const last=t,home=prev!=null&&b?t+driveMin(dS(b,prev)):t;
 for(const i of arr)if(!ord.includes(i))rows.push([i,null,null]);
 return{rows,last,home,leave,km:r.km,n:ord.length};
}
const WOC={All:['Both',true],MainSvc:['Main',true],MainAdd:['Both',false],Main:['Main',false],AddSvc:['Add',true],Add:['Add',false],Svc:['None',true]};
const WOS={All:'All types',MainSvc:'Main + service',MainAdd:'Main + add-ons',Main:'Main only',AddSvc:'Add-ons + service',Add:'Add-ons only',Svc:'Service only'};
const wocOf=c=>{const w=c.wot||'Both',v=c.svc!==false;return Object.keys(WOC).find(k=>WOC[k][0]===w&&WOC[k][1]===v)||'Svc'};
function setWoc(c,k){const m=WOC[k];if(!m)return false;c.wot=m[0];c.svc=m[1];if(m[0]==='Add'||m[0]==='None'){const was=c.extra;c.extra=true;return !was}return false}
const isLead=j=>!isSvc(j)&&jobType(j)==='Internal';
const isInt=j=>!isSvc(j)&&!isAdd(j)&&jobType(j)==='Internal';
const isFull=j=>!isSvc(j)&&!isAdd(j)&&jobType(j)==='Full';
// 1-man crews: the most full and internal installs they get in a day (set per region; none means no limit)
const SOLO=RG.solo!==undefined?RG.solo:(RG.id?null:{full:3,int:1});
const soloOn=c=>!!(SOLO&&c&&c.solo);
const soloOver=(c,arr)=>{if(!soloOn(c))return null;let f=0,n=0;for(const i of arr){const j=J[i];if(isFull(j))f++;else if(isInt(j))n++}const of=Math.max(0,f-SOLO.full),oi=Math.max(0,n-SOLO.int);return of||oi?{f,n,of,oi}:null};
const kindOf=j=>isSvc(j)?'Service call':isAdd(j)?'Add-on':isInt(j)?'Internal install (P&P)':jobType(j)?jobType(j)+' install':'';
function dayOf(v){if(typeof v==='number'&&v>0)return Math.floor(v);if(typeof v==='string'&&v){const d=Date.parse(v);if(!isNaN(d))return Math.floor(d/864e5)+25569}return -1}
const dayLabel=k=>k<0?'No date':new Date((k-25569)*864e5).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
const isoOf=k=>k<0?'':new Date((k-25569)*864e5).toISOString().slice(0,10);
const addDays=(iso,n)=>new Date(Date.parse(iso+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
const fmtD=iso=>new Date(iso+'T00:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const offOn=(c,k)=>{const d=isoOf(k);return !!d&&!!c&&c.off.some(r=>d>=r.from&&d<=r.to)};
const avail=(e,k)=>{const c=CR[e];return !!c&&!c.removed&&!offOn(c,k)};
const zoneOf=j=>/stratum/i.test(j.zone)?'Stratum':/acorn/i.test(j.zone)?'Acorn':(ZMAP[j.zone]||'Either');
const KIT={mewp:false,lv:false,sonar:false};
const needSonar=j=>/\bsonar\b/i.test(j.note||'');
const needMEWP=j=>/\bMEWP\b|\bheight\b/i.test(j.note||''),needLV=j=>/\bLV\s*crew/i.test(j.note||''),resched=j=>/re-?schedul/i.test(j.note||'');
function forceTo(j){const m=(j.note||'').match(/re-?assign(?:ed)?\s+to\s+([A-Za-z][A-Za-z' .-]*[A-Za-z0-9])/i);if(!m)return null;const t=m[1].toLowerCase();
 return Object.keys(CR).find(n=>!CR[n].removed&&(t===n.toLowerCase()||t.startsWith(n.toLowerCase())))||null}
function cant(c,j){
 if(KIT.mewp&&needMEWP(j)&&!c.mewp)return'MEWP jobs';
 if(KIT.lv&&needLV(j)&&!c.lv)return'LV crew jobs';
 if(KIT.sonar&&needSonar(j)&&!c.sonar)return'sonar jobs';
 if(isSvc(j)){if(c.svc===false)return'service calls'}
 else if(isAdd(j)){if(c.wot==='Main'||c.wot==='None')return'add-ons'}
 else if(isInt(j)){if(c.wot==='None')return'internal installs'}
 else if(c.wot==='Add'||c.wot==='None')return'main installs';
 if(c.maxDrop&&!isLead(j)&&!isSvc(j)&&(+j.len||0)>+c.maxDrop)return'drops over '+c.maxDrop+' m';
 const jt=isSvc(j)?'':jobType(j);
 if(jt==='Internal'){if(c.inst!=='Both'&&c.inst!=='Internal')return'internal installs'}
 else if(jt==='Full'){if(c.inst!=='Both'&&c.inst!=='Full')return'full installs'}
 if(!isLead(j)){const f=j.feed;if(f==='OH'&&c.feed==='UG')return'OH jobs';if(f==='UG'&&c.feed==='OH')return'UG jobs';if(f==='UG/OH'&&c.feed!=='Both')return'UG/OH jobs'}
 const z=zoneOf(j);if(z!=='Either'&&c.zone!=='Both'&&c.zone!==z&&!(z==='Stratum'&&+S.anyZoneUnder>0&&(+j.len||0)<+S.anyZoneUnder))return z+' jobs';
 return'';
}
function parse(book){
 const hdr=book.rows[0];if(!hdr)throw new Error('The sheet is empty.');
 const col={};for(const [c,v] of Object.entries(hdr.cells))for(const [k,re] of Object.entries(COLS))if(!col[k]&&re.test(String(v).trim()))col[k]=c;
 const miss=['wo','eng','lat','lon'].filter(k=>!col[k]);
 if(miss.length)throw new Error('Couldn\'t find the '+miss.map(k=>({wo:'Work Order Number',eng:'Assigned Engineer',lat:'Latitude',lon:'Longitude'}[k])).join(', ')+' column. Is this the scheduled bookings export?');
 const g=(r,k)=>col[k]?r.cells[col[k]]:'';
 const jobs=[];
 for(const r of book.rows.slice(1)){
  const wo=String(g(r,'wo')||'').trim();if(!wo)continue;
  const lat=Number(g(r,'lat')),lon=Number(g(r,'lon'));
  jobs.push({i:jobs.length,row:r.r,wo,day:dayOf(g(r,'when')),town:title(g(r,'town')),street:title(g(r,'street')),num:String(g(r,'num')||''),pc:String(g(r,'pc')||'').toUpperCase(),
   eng:String(g(r,'eng')||'').trim(),lat,lon,hasXY:isFinite(lat)&&isFinite(lon)&&lat!==0&&g(r,'lat')!=='',feed:String(g(r,'feed')||'').toUpperCase(),len:Number(g(r,'len'))||0,
   status:String(g(r,'status')||''),inst:String(g(r,'inst')||''),zone:title(String(g(r,'zone')||'').trim()),reg:String(g(r,'reg')||''),jtype:String(g(r,'jtype')||''),note:String(g(r,'note')||'').replace(/\s+/g,' ').trim()});
 }
 if(!jobs.length)throw new Error('No work orders found in the file.');
 HASJT=!!col.jtype;return {jobs,engCol:col.eng,engHead:String(hdr.cells[col.eng]||'').trim()};
}
function hav(a,b,c,d){const R=Math.PI/180,x=Math.sin((c-a)*R/2)**2+Math.cos(a*R)*Math.cos(c*R)*Math.sin((d-b)*R/2)**2;return 12742*Math.asin(Math.sqrt(x))}
/* water: loughs and sea inlets the road has to go round (simplified outlines, drawn slightly inside the shore) */
const WATER=RG.water||[
 [[54.735,-6.46],[54.715,-6.40],[54.700,-6.31],[54.66,-6.32],[54.62,-6.35],[54.57,-6.36],[54.53,-6.38],[54.51,-6.41],[54.495,-6.48],[54.505,-6.55],[54.54,-6.59],[54.58,-6.575],[54.62,-6.55],[54.66,-6.545],[54.70,-6.515],[54.725,-6.49]],
 [[54.37,-7.665],[54.42,-7.68],[54.47,-7.70],[54.505,-7.73],[54.505,-7.85],[54.495,-7.95],[54.48,-8.04],[54.47,-8.04],[54.46,-7.96],[54.45,-7.88],[54.43,-7.80],[54.395,-7.72],[54.37,-7.68]],
 [[54.57,-5.69],[54.55,-5.62],[54.52,-5.575],[54.48,-5.555],[54.43,-5.565],[54.395,-5.57],[54.39,-5.585],[54.40,-5.63],[54.44,-5.645],[54.49,-5.65],[54.52,-5.675],[54.545,-5.70]],
 [[54.64,-5.895],[54.675,-5.875],[54.70,-5.83],[54.71,-5.79],[54.72,-5.75],[54.745,-5.70],[54.765,-5.67],[54.90,-5.45],[54.62,-5.35],[54.675,-5.60],[54.672,-5.65],[54.668,-5.68],[54.665,-5.72],[54.66,-5.76],[54.65,-5.80],[54.64,-5.84],[54.625,-5.875]],
 [[55.04,-7.24],[55.07,-7.12],[55.09,-7.02],[55.12,-6.97],[55.17,-6.97],[55.30,-6.85],[55.30,-7.10],[55.19,-7.01],[55.16,-7.05],[55.12,-7.10],[55.08,-7.18],[55.05,-7.25]],
 [[54.10,-6.26],[54.093,-6.20],[54.075,-6.15],[54.045,-6.10],[54.02,-6.06],[53.95,-5.90],[53.92,-6.15],[54.02,-6.13],[54.04,-6.18],[54.07,-6.23],[54.095,-6.27]]];
const KX=Math.cos(54.6*Math.PI/180)*111.32,KY=110.57,toXY=(la,lo)=>[lo*KX,la*KY],toLL=p=>[p[1]/KY,p[0]/KX];
const WP=WATER.map(pl=>{const v=pl.map(([a,b])=>toXY(a,b)),xs=v.map(q=>q[0]),ys=v.map(q=>q[1]);return{v,bb:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]}});
const WV=[];WP.forEach((pl,k)=>pl.v.forEach((q,i)=>WV.push({q,k,i})));
const orient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const crossProper=(a,b,c,d)=>{const o1=orient(a,b,c),o2=orient(a,b,d),o3=orient(c,d,a),o4=orient(c,d,b),e=1e-9;return((o1>e&&o2<-e)||(o1<-e&&o2>e))&&((o3>e&&o4<-e)||(o3<-e&&o4>e))};
const inPoly=(p,v)=>{let c=false;for(let i=0,j=v.length-1;i<v.length;j=i++){const a=v[i],b=v[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])c=!c}return c};
function wBlocked(a,b,skip){
 for(let k=0;k<WP.length;k++){if(skip&&skip.has(k))continue;const{v,bb}=WP[k];
  if(Math.max(a[0],b[0])<bb[0]||Math.min(a[0],b[0])>bb[2]||Math.max(a[1],b[1])<bb[1]||Math.min(a[1],b[1])>bb[3])continue;
  for(let i=0,j=v.length-1;i<v.length;j=i++)if(crossProper(a,b,v[j],v[i]))return true;
  if(inPoly([(a[0]+b[0])/2,(a[1]+b[1])/2],v))return true}
 return false}
const WVIS=WV.map((A,x)=>WV.map((B,y)=>{if(x===y)return false;if(A.k===B.k){const n=WP[A.k].v.length;if((A.i+1)%n===B.i||(B.i+1)%n===A.i)return true}return !wBlocked(A.q,B.q)}));
const pd=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const WCACHE=new Map();
function snapOut(p){
 for(const pl of WP){if(!inPoly(p,pl.v))continue;let best=null,bd=Infinity;const v=pl.v;
  for(let i=0,j=v.length-1;i<v.length;j=i++){const A=v[j],B=v[i],dx=B[0]-A[0],dy=B[1]-A[1],t=Math.max(0,Math.min(1,((p[0]-A[0])*dx+(p[1]-A[1])*dy)/(dx*dx+dy*dy||1))),q=[A[0]+t*dx,A[1]+t*dy],d=pd(p,q);if(d<bd){bd=d;best=q}}
  const L=bd||1e-6;let o=[best[0]+(best[0]-p[0])/L*0.3,best[1]+(best[1]-p[1])/L*0.3];if(inPoly(o,v))o=[best[0]+(best[0]-p[0])/L*1.5,best[1]+(best[1]-p[1])/L*1.5];
  return[o,pd(p,o)]}
 return[p,0]}
function wPath(la1,lo1,la2,lo2){
 const[a,ea]=snapOut(toXY(la1,lo1)),[b,eb]=snapOut(toXY(la2,lo2));
 const skip=new Set();WP.forEach((pl,k)=>{if(inPoly(a,pl.v)||inPoly(b,pl.v))skip.add(k)});
 if(!wBlocked(a,b,skip))return null;
 const n=WV.length,d=new Float64Array(n).fill(Infinity),prev=new Int32Array(n).fill(-1),done=new Uint8Array(n);
 for(let x=0;x<n;x++)if(!skip.has(WV[x].k)&&!wBlocked(a,WV[x].q,skip))d[x]=pd(a,WV[x].q);
 const toB=new Uint8Array(n);for(let x=0;x<n;x++)toB[x]=!skip.has(WV[x].k)&&!wBlocked(WV[x].q,b,skip)?1:0;
 let best=Infinity,bx=-1;
 for(;;){let u=-1,m=Infinity;for(let x=0;x<n;x++)if(!done[x]&&d[x]<m){m=d[x];u=x}if(u<0||m>=best)break;done[u]=1;
  if(toB[u]){const c=m+pd(WV[u].q,b);if(c<best){best=c;bx=u}}
  for(let y=0;y<n;y++)if(!done[y]&&WVIS[u][y]&&!skip.has(WV[y].k)){const c=m+pd(WV[u].q,WV[y].q);if(c<d[y]){d[y]=c;prev[y]=u}}}
 if(bx<0)return null;
 const via=[];for(let x=bx;x>=0;x=prev[x])via.unshift(toLL(WV[x].q));
 return{km:best+ea+eb,via};
}
function wDist(la1,lo1,la2,lo2){const key=la1.toFixed(5)+','+lo1.toFixed(5)+'|'+la2.toFixed(5)+','+lo2.toFixed(5);let r=WCACHE.get(key);
 if(r===undefined){const w=wPath(la1,lo1,la2,lo2);r=w?{km:Math.max(w.km,hav(la1,lo1,la2,lo2)),via:w.via}:{km:hav(la1,lo1,la2,lo2),via:null};WCACHE.set(key,r)}return r}
/* road distances: TomTom where measured, otherwise straight line round the loughs × road figure. All internal distances are road km. */
const rkey=(a,b,c,d)=>(+a).toFixed(4)+','+(+b).toFixed(4)+'|'+(+c).toFixed(4)+','+(+d).toFixed(4);
const RD=new Map(Object.entries(LS.get('jr.road',{})));
const saveRD=()=>{if(RD.size>30000){const ks=[...RD.keys()];for(const k of ks.slice(0,RD.size-30000))RD.delete(k)}LS.set('jr.road',Object.fromEntries(RD))};
const ttKey=()=>String(LS.get('jr.ttkey','')||'').trim(),ttLive=()=>!!(S.ttOn&&ttKey());
function roadKm(la1,lo1,la2,lo2){if(ttLive()){const r=RD.get(rkey(la1,lo1,la2,lo2));if(r!=null&&r>=0)return r}return wDist(la1,lo1,la2,lo2).km*(Number(S.road)||1.3)}
const D=(i,k)=>{if(i===k)return 0;let v=DM[i*N+k];if(v===v)return v;const a=J[i],b=J[k];v=a.hasXY&&b.hasXY?roadKm(a.lat,a.lon,b.lat,b.lon):1e4;DM[i*N+k]=DM[k*N+i]=v;return v};
const dS=(st,i)=>roadKm(st.lat,st.lon,J[i].lat,J[i].lon);
const viaLL=(la1,lo1,la2,lo2)=>wDist(la1,lo1,la2,lo2).via||[];
