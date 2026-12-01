/* Job reallocator: tomtom.js (loaded in order by index.html; all files share one global scope) */
/* ---------- TomTom ---------- */
const TT='https://api.tomtom.com';
const today=()=>new Date().toISOString().slice(0,10);
const ttUse=()=>{const u=LS.get('jr.ttuse',{});return u&&u.d===today()?u.n||0:0};
const addUse=n=>{LS.set('jr.ttuse',{d:today(),n:ttUse()+n})};
const RF={busy:false,again:false,msg:'',prog:'',gen:0};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function renderTT(){
 const k=ttKey(),st=$('#ttStat'),ban=$('#ttBan');
 if(!k)st.innerHTML='Not set up. Get a free key at <a href="https://developer.tomtom.com/">developer.tomtom.com</a> (Register, then copy the key from your dashboard) and paste it above. The free plan gives 2,500 lookups a day.';
 else st.textContent=(S.ttOn?'On. ':'Switched off. ')+'Used '+ttUse().toLocaleString('en-GB')+' of today\'s '+Number(S.ttCap||0).toLocaleString('en-GB')+' lookups. '+RD.size.toLocaleString('en-GB')+' road distances saved on this computer.'+(RF.msg?' '+RF.msg:'');
 if(!PL){ban.hidden=true;return}
 ban.hidden=false;ban.className='sm'+(RF.msg&&!RF.busy?' err':' mute');
 ban.textContent=!ttLive()?'Distances are estimated (straight lines round the loughs × '+S.road+'). Add a TomTom key under Rules for real road distances.':RF.busy?'Getting road distances from TomTom… '+RF.prog:RF.msg?RF.msg:'Using road distances from TomTom.';
}
async function roadFetch(){
 if(!PL||!ttLive()){renderTT();return}
 if(RF.busy){RF.again=true;return}
 RF.busy=true;RF.msg='';RF.prog='';renderTT();let got=0;const gen=RF.gen;
 try{
  const key=ttKey(),pm=new Map(),add=(a,b)=>{const k=(+a).toFixed(4)+','+(+b).toFixed(4);if(!pm.has(k))pm.set(k,[+(+a).toFixed(4),+(+b).toFixed(4)])};
  J.filter(j=>j.day===PL.day&&j.hasXY).forEach(j=>add(j.lat,j.lon));
  for(const e of ENG){const c=CR[e];if(c&&!c.removed&&c.start)add(c.start.lat,c.start.lon)}
  const pts=[...pm.values()],cell=p=>[Math.max(0,Math.floor((p[0]-53.8)*111/6)),Math.max(0,Math.floor((p[1]+8.4)*65/6))];
  const mort=(x,y)=>{let z=0;for(let i=0;i<8;i++)z|=((x>>i)&1)<<(2*i+1)|((y>>i)&1)<<(2*i);return z};
  pts.sort((p,q)=>{const a=cell(p),b=cell(q);return mort(a[0],a[1])-mort(b[0],b[1])});
  const G=[];for(let i=0;i<pts.length;i+=14)G.push(pts.slice(i,i+14));
  const has=(p,q)=>RD.has(rkey(p[0],p[1],q[0],q[1])),need=(p,q)=>p!==q&&!has(p,q)&&hav(p[0],p[1],q[0],q[1])<=45;
  const blocks=[];
  for(let a=0;a<G.length;a++)for(let b=a;b<G.length;b++){
   const O=G[a].filter(p=>G[b].some(q=>need(p,q)));if(!O.length)continue;
   const T=G[b].filter(q=>O.some(p=>need(p,q)));if(!T.length)continue;
   let md=1e9;for(const p of O)for(const q of T)md=Math.min(md,hav(p[0],p[1],q[0],q[1]));
   blocks.push({O,T,md,cost:O.length>5&&T.length>5?Math.max(O.length,T.length)*5:O.length*T.length});
  }
  blocks.sort((x,y)=>x.md-y.md);
  let i=0;
  for(const bl of blocks){
   if(gen!==RF.gen||!ttLive())break;
   if(ttUse()+bl.cost>Number(S.ttCap||0)){RF.msg='Stopped at your daily limit of '+Number(S.ttCap||0).toLocaleString('en-GB')+' lookups, so some distances are estimated.';break}
   RF.prog=(++i)+' of '+blocks.length;renderTT();
   const body={origins:bl.O.map(p=>({point:{latitude:p[0],longitude:p[1]}})),destinations:bl.T.map(p=>({point:{latitude:p[0],longitude:p[1]}})),options:{departAt:'any',traffic:'historical',routeType:'fastest',travelMode:'car'}};
   let r;try{r=await fetch(TT+'/routing/matrix/2?key='+encodeURIComponent(key),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}catch(e){throw{user:'Couldn\'t reach TomTom from here, so distances are estimated. Your network may be blocking it.'}}
   if(r.status===401||r.status===403)throw{user:'TomTom didn\'t accept that key. Check it under Rules. Distances are estimated for now.'};
   if(r.status===429)throw{user:'TomTom says too many requests right now. Reload the file in a minute. Distances are estimated for now.'};
   if(!r.ok)throw{user:'TomTom returned an error ('+r.status+'), so distances are estimated.'};
   const js=await r.json();addUse(bl.cost);
   for(const c of (js&&js.data)||[]){const p=bl.O[c.originIndex],q=bl.T[c.destinationIndex];if(!p||!q)continue;
    const km=c.routeSummary&&isFinite(c.routeSummary.lengthInMeters)?c.routeSummary.lengthInMeters/1000:-1;
    RD.set(rkey(p[0],p[1],q[0],q[1]),km);const back=rkey(q[0],q[1],p[0],p[1]);if(!RD.has(back))RD.set(back,km);got++}
   await sleep(220);
  }
  if(got)saveRD();
 }catch(e){RF.msg=e&&e.user?e.user:'Something went wrong getting road distances, so they are estimated.';if(got)saveRD()}
 RF.busy=false;renderTT();
 if(got)run(false);
 if(RF.again){RF.again=false;roadFetch()}
}
const GEO=new Map();
function roadGeo(w){
 if(!ttLive()||w.length<2)return null;
 const k=w.map(q=>(+q[0]).toFixed(5)+','+(+q[1]).toFixed(5)).join(':');
 if(GEO.has(k))return GEO.get(k);
 GEO.set(k,null);
 if(w.length>150||ttUse()+1>Number(S.ttCap||0))return null;
 fetch(TT+'/routing/1/calculateRoute/'+k+'/json?key='+encodeURIComponent(ttKey())+'&routeType=fastest&travelMode=car&traffic=false')
  .then(r=>r.ok?r.json():null).then(js=>{addUse(1);if(!js||!js.routes||!js.routes[0])return;const out=[];for(const leg of js.routes[0].legs||[])for(const q of leg.points||[])out.push([q.latitude,q.longitude]);if(out.length>1){GEO.set(k,out);drawMap()}}).catch(()=>{});
 return null;
}
{const kEl=$('#ttKey');kEl.value=ttKey();$('#ttOn').checked=S.ttOn!==false;$('#ttCap').value=S.ttCap;
 kEl.addEventListener('change',()=>{LS.set('jr.ttkey',kEl.value.trim());RF.gen++;RF.msg='';GEO.clear();renderTT();if(BOOK)run(false)});
 $('#ttOn').addEventListener('change',e=>{S.ttOn=e.target.checked;saveS();RF.gen++;RF.msg='';renderTT();if(BOOK)run(false)});
 $('#ttCap').addEventListener('change',e=>{S.ttCap=Math.max(0,Number(e.target.value)||0);saveS();renderTT();if(BOOK)run(false)});
 renderTT();}
