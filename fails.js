/* Job reallocator: fails.js (loaded in order by index.html; all files share one global scope) */
/* ---------- fails ---------- */
let FAILS=LS.get('jr.fails',[]),BOOKED=LS.get('jr.booked',{});
const saveF=()=>{LS.set('jr.fails',FAILS.slice(-8000));stamp()};
const normPC=v=>String(v||'').replace(/\s+/g,'').toUpperCase(),adKey=(pc,n)=>normPC(pc)+'|'+String(n||'').trim().toUpperCase();
const fmtS=iso=>iso?new Date(iso+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'}):'';
const failed=j=>!!(j&&((j.fails&&j.fails.length)||(j.failAddr&&j.failAddr.length)));
function failText(j){const same=j.fails&&j.fails.length,l=same?j.fails:j.failAddr,f=l[l.length-1];
 return (l.length>1?l.length+' times, last ':'')+(f.date?fmtS(f.date):'date not given')+(f.crew?' with '+f.crew:'')+(f.reason?': '+f.reason:'')+(same?'':' (same address, different work order)')}
function flagJobs(){
 const byWO=new Map(),byAd=new Map();
 for(const f of FAILS){if(f.wo){if(!byWO.has(f.wo))byWO.set(f.wo,[]);byWO.get(f.wo).push(f)}if(f.pc&&f.num){const k=adKey(f.pc,f.num);if(!byAd.has(k))byAd.set(k,[]);byAd.get(k).push(f)}}
 for(const j of J){const d=isoOf(j.day),prior=f=>!f.date||!d||f.date<d,wo=j.wo.toUpperCase();
  j.fails=(byWO.get(wo)||[]).filter(prior).sort((a,b)=>(a.date||'').localeCompare(b.date||''));
  j.failAddr=j.pc&&j.num?(byAd.get(adKey(j.pc,j.num))||[]).filter(f=>prior(f)&&f.wo!==wo).sort((a,b)=>(a.date||'').localeCompare(b.date||'')):[]}
}
function renderFailBox(){
 const box=$('#failBox');if(!PL){box.hidden=true;return}
 const list=PL.ids.filter(i=>failed(J[i]));if(!list.length){box.hidden=true;return}
 box.hidden=false;
 box.innerHTML='<b>'+list.length+' job'+(list.length>1?'s':'')+' on '+esc(dayLabel(PL.day))+' failed before</b><ul>'+list.map(i=>{const j=J[i];
  return '<li><button class="lnk" data-fi="'+i+'">'+esc(j.wo)+'</button> · '+esc(j.town)+', '+esc(j.street)+' · now with '+esc(PL.cur[i]||'nobody')+' · <span class="mute">'+esc(failText(j))+'</span></li>'}).join('')+'</ul>';
}
$('#failBox').addEventListener('click',e=>{const b=e.target.closest('[data-fi]');if(!b)return;const i=+b.dataset.fi,j=J[i];
 if(j.hasXY){const[x,y]=proj(j.lat,j.lon,M.z);M.cx=x;M.cy=y}select(PL.cur[i]||null,[i]);mapEl.scrollIntoView({behavior:'smooth',block:'center'})});
function parseCSV(t){const rows=[];let row=[],f='',q=false;t=t.replace(/^\uFEFF/,'');
 for(let i=0;i<t.length;i++){const c=t[i];if(q){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
  else if(c==='"')q=true;else if(c===','){row.push(f);f=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;row.push(f);rows.push(row);row=[];f=''}else f+=c}
 if(f!==''||row.length){row.push(f);rows.push(row)}return rows}
function toISO(v){
 if(typeof v==='number'&&v>20000&&v<80000)return isoOf(Math.floor(v));
 const t=String(v||'').trim();if(!t)return'';
 let m=t.match(/^(\d{1,2})[\/\-. ](\d{1,2})[\/\-. ](\d{2,4})/);if(m){const y=m[3].length===2?'20'+m[3]:m[3];return y+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0')}
 m=t.match(/^(\d{4})-(\d{2})-(\d{2})/);if(m)return m[0];
 const d=Date.parse(t);return isNaN(d)?'':new Date(d).toISOString().slice(0,10);
}
async function loadFails(f){
 $('#failS').textContent='Reading '+f.name+'…';
 try{
  let grid;
  if(/\.csv$/i.test(f.name))grid=parseCSV(await f.text());
  else{const b=await loadXlsx(await f.arrayBuffer());const ci=c=>[...c].reduce((a,ch)=>a*26+ch.charCodeAt(0)-64,0)-1;
   grid=b.rows.map(r=>{const a=[];for(const [c,v] of Object.entries(r.cells))a[ci(c)]=v;return a})}
  const isWO=v=>/work\s*order|^wo\b|\bwo\s*(no|number|#)/i.test(v)&&!/modify/i.test(v);
  let h=-1;for(let r=0;r<Math.min(20,grid.length);r++)if((grid[r]||[]).some(v=>isWO(String(v??'')))){h=r;break}
  if(h<0)throw new Error('Couldn\'t find a work order column in '+f.name+'. Send me a copy and I\'ll adjust the tool to read it.');
  const H=[...(grid[h]||[])].map(v=>String(v??'').trim()),used=[];
  const pick=res=>{for(const re of res){const i=H.findIndex((x,k)=>x&&!/modify/i.test(x)&&!used.includes(k)&&re.test(x));if(i>=0){used.push(i);return i}}return -1};
  const cWO=pick([/^work\s*order\s*(number|no\.?|#)?$/i,/work\s*order/i,/^wo\b/i,/\bwo\s*(no|number|#)/i]);
  const cDate=pick([/fail.*date|date.*fail/i,/^date$/i,/date|visit|completed|appointment|time/i]);
  const cReason=pick([/reason/i,/cause|outcome|fail|code|status/i,/comment|note|description|detail/i]);
  const cCrew=pick([/engineer|crew|operative|installer|resource|technician|team/i]);
  const cPC=pick([/post\s*code/i]),cNum=pick([/building|house\s*(no|number)|^number$/i]);
  const g=(r,c)=>c<0?'':(r[c]??'');
  const have=new Set(FAILS.map(x=>x.wo+'|'+x.date));let add=0,dup=0;
  for(const r of grid.slice(h+1)){if(!r)continue;const wo=String(g(r,cWO)).trim().toUpperCase();if(!wo)continue;
   const e={wo,date:toISO(g(r,cDate)),reason:String(g(r,cReason)).trim().slice(0,120),crew:String(g(r,cCrew)).trim(),pc:String(g(r,cPC)).trim(),num:String(g(r,cNum)).trim(),src:f.name};
   const k=e.wo+'|'+e.date;if(have.has(k)){dup++;continue}have.add(k);FAILS.push(e);add++}
  saveF();flagJobs();
  const cols=[['work order',cWO],['date',cDate],['reason',cReason],['crew',cCrew]].filter(x=>x[1]>=0).map(x=>x[0]+' = "'+H[x[1]]+'"').join(', ');
  $('#failS').textContent='Added '+add+' fail'+(add===1?'':'s')+' from '+f.name+(dup?' ('+dup+' already saved)':'')+'. Read '+cols+'.';
  toast('Added '+add+' fails');
  if(BOOK){renderSummary();renderMoves();drawMap()}renderTrends();
 }catch(err){$('#failS').innerHTML='<span class="err">'+esc(err.message||'Couldn\'t read that file.')+'</span>'}
}
function storeBooked(){
 for(const d of DAYS){const iso=isoOf(d);if(!iso)continue;const c={};J.filter(j=>j.day===d&&j.eng).forEach(j=>c[j.eng]=(c[j.eng]||0)+1);BOOKED[iso]=c}
 const ks=Object.keys(BOOKED).sort();while(ks.length>150)delete BOOKED[ks.shift()];LS.set('jr.booked',BOOKED);
}
function renderTrends(){
 const T=$('#trends');$('#bFailClr').hidden=!FAILS.length;
 if(!FAILS.length){T.innerHTML='<div class="empty">No fails saved yet. Add a fail report to start the history.</div>';return}
 const dates=FAILS.map(f=>f.date).filter(Boolean).sort(),last=dates[dates.length-1],from=last?addDays(last,-29):'';
 const win=FAILS.filter(f=>!f.date||!from||f.date>=from);
 const cnt=(arr,k)=>{const m=new Map();for(const f of arr){const v=(f[k]||'').trim()||'Not given';m.set(v,(m.get(v)||0)+1)}return[...m].sort((a,b)=>b[1]-a[1])};
 const byCrew=cnt(win,'crew'),byReason=cnt(win,'reason').slice(0,10);
 const days=Object.keys(BOOKED).filter(d=>(!from||d>=from)&&(!last||d<=last));
 const booked=n=>days.reduce((s,d)=>s+((BOOKED[d]||{})[n]||0),0),failsOnBooked=n=>win.filter(f=>f.crew===n&&days.includes(f.date)).length;
 const bars=(rows,lab)=>{const mx=Math.max(...rows.map(r=>r[1]),1);return rows.map(([n,v])=>'<div class="bar"><span class="bl" title="'+esc(n)+'">'+esc(n)+'</span><span class="bt"><i style="width:'+(v/mx*100).toFixed(1)+'%"></i></span><span class="bn">'+v+(lab?lab(n):'')+'</span></div>').join('')};
 const showRate=days.length>=3,rate=n=>{if(!showRate)return'';const b=booked(n);return b?' · '+Math.round(failsOnBooked(n)/b*100)+'% of '+b+' booked':''};
 T.innerHTML='<p class="mute">'+FAILS.length+' fails saved'+(dates.length?', '+esc(fmtD(dates[0]))+' to '+esc(fmtD(last)):'')+'. The charts cover the last 30 days of reports'+(showRate?'. Fail rates count only the days you loaded bookings for here':'. Fail rates will show once you\'ve loaded bookings here for at least 3 of those days')+'.</p>'+
  '<div class="tr2"><div><h3>Fails by crew</h3>'+bars(byCrew.slice(0,25),rate)+'</div><div><h3>Top reasons</h3>'+bars(byReason)+'</div></div>';
}
['#bFail','#bFail2'].forEach(s=>$(s).onclick=()=>$('#failF').click());
$('#failF').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';if(f)loadFails(f)});
$('#bFailClr').onclick=()=>{$('#failConf').hidden=false};$('#bFailN').onclick=()=>{$('#failConf').hidden=true};
$('#bFailY').onclick=()=>{FAILS=[];saveF();flagJobs();$('#failConf').hidden=true;$('#failS').textContent='';toast('Fail history cleared');renderTrends();if(BOOK){renderSummary();renderMoves();drawMap()}};
