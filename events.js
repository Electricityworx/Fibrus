/* Job reallocator: events.js (loaded in order by index.html; all files share one global scope) */
/* ---------- events ---------- */
$('#days').addEventListener('click',e=>{const b=e.target.closest('[data-day]');if(!b)return;DAY=+b.dataset.day;M.sel=null;M.hi=null;PL=plan(DAY);assignColours();fitDay();renderDays();renderSummary();renderMoves();renderCrews();renderLegend();drawMap()});
$('#moves').addEventListener('click',e=>{
 if(e.target.closest('select'))return;
 const u=e.target.closest('[data-u]');if(u){const m=PL.moves[+u.dataset.u],rl=m.why&&m.why.rl;m.grp.forEach(i=>{MAN.delete(J[i].wo);RLK.delete(J[i].wo)});toast((rl?'Unlocked':'Undone')+'. Re-planning.');M.hi=null;run(false);return}
 const k=e.target.closest('[data-k]');
 if(k){const m=PL.moves[+k.dataset.k];m.grp.forEach(i=>kept.add(J[i].wo));toast('Kept '+m.grp.map(i=>J[i].wo).join(' and ')+' where '+(m.grp.length>1?'they were':'it was')+'. Re-planning.');M.hi=null;run(false);return}
 const c=e.target.closest('[data-x]');if(!c)return;const m=PL.moves[+c.dataset.x];
 const j=J[m.grp[0]];if(j.hasXY){const[x,y]=proj(j.lat,j.lon,M.z);measure();if(Math.abs(x-M.cx)>M.w/2-40||Math.abs(y-M.cy)>M.h/2-40){M.cx=x;M.cy=y}}
 select(m.to||null,m.grp);
});
$('#moves').addEventListener('change',e=>{const g=e.target.closest('[data-g]');if(!g||!g.value)return;const m=PL.moves[+g.dataset.g];giveTo(m.grp[0],g.value)});
$('#moves').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('[data-x]'))e.target.click()});
$('#crewT').addEventListener('click',e=>{
 const rs=e.target.closest('[data-restore]');if(rs){CR[rs.dataset.restore].removed=false;saveCR();toast(rs.dataset.restore+' is back on the crew list');run(false);return}
 const tr=e.target.closest('tr[data-e]');if(!tr)return;const en=tr.dataset.e;
 if(e.target.closest('[data-sel]')&&PL)select(M.sel===en?null:en);
 if(e.target.closest('[data-edit]'))openCrew(en);
});
function setOff(c,iso,on){
 if(on){if(!c.off.some(r=>iso>=r.from&&iso<=r.to))c.off.push({from:iso,to:iso})}
 else{const out=[];for(const r of c.off){if(iso<r.from||iso>r.to){out.push(r);continue}if(r.from<iso)out.push({from:r.from,to:addDays(iso,-1)});if(r.to>iso)out.push({from:addDays(iso,1),to:r.to})}c.off=out}
 c.off.sort((a,b)=>a.from.localeCompare(b.from));
}
$('#crewT').addEventListener('change',e=>{
 const tr=e.target.closest('tr[data-e]');if(!tr)return;const c=CR[tr.dataset.e],t=e.target;
 if(t.dataset.k){c[t.dataset.k]=t.type==='checkbox'?t.checked:t.value}
 else if(t.matches('[data-woc]')){if(setWoc(c,t.value))toast(tr.dataset.e+' will be given '+WOS[t.value].toLowerCase().replace(' only','').replace('service','service calls')+' even when none are booked to them.')}
 else if(t.matches('[data-pc]')){setPostcode(tr.dataset.e,t.value);return}
 else if(t.matches('[data-max]'))c.max=t.value===''?'':Math.max(0,+t.value);
 else if(t.matches('[data-min]'))c.min=t.value===''?'':Math.max(0,+t.value);
 else if(t.matches('[data-off]')&&PL)setOff(c,isoOf(PL.day),t.checked);
 saveCR();rerun();
});
$('#zmap').addEventListener('change',e=>{const s=e.target.closest('[data-zone]');if(!s)return;ZMAP[s.dataset.zone]=s.value;saveZ();rerun()});
function setStart(e,st){CR[e].start=st;CR[e].pcErr=false;if(st&&st.label==='Map pin')CR[e].pc='';saveCR();toast('Start point set for '+e);run(false)}
const PCC=LS.get('jr.pcache',{}),coordRe=/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/;
const fmtPC=pc=>pc.length>4?pc.slice(0,-3)+' '+pc.slice(-3):pc,isPC=pc=>/^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/.test(pc);
function cachePCs(){for(const j of J)if(j.hasXY&&j.pc){const k=normPC(j.pc);if(isPC(k))PCC[k]=[+j.lat.toFixed(5),+j.lon.toFixed(5)]}
 const ks=Object.keys(PCC);if(ks.length>20000)for(const k of ks.slice(0,ks.length-20000))delete PCC[k];LS.set('jr.pcache',PCC)}
async function lookup(q){
 const m=String(q).match(coordRe);
 if(m&&Math.abs(+m[1])<=90&&Math.abs(+m[2])<=180)return{lat:+m[1],lon:+m[2],label:String(q).trim()};
 const pc=normPC(q),label=fmtPC(pc);
 if(!isPC(pc))throw new Error('format');
 if(PCC[pc])return{lat:PCC[pc][0],lon:PCC[pc][1],label};
 let bad=false;
 try{const r=await fetch('https://api.postcodes.io/postcodes/'+encodeURIComponent(pc));
  if(r.ok){const d=await r.json();if(d&&d.result&&isFinite(d.result.latitude)&&isFinite(d.result.longitude)){PCC[pc]=[+(+d.result.latitude).toFixed(5),+(+d.result.longitude).toFixed(5)];LS.set('jr.pcache',PCC);return{lat:PCC[pc][0],lon:PCC[pc][1],label}}}
  else if(r.status===404)bad=true}catch(e){}
 if(bad)throw new Error('notfound');
 const out=pc.slice(0,-3),sd=pc.slice(-3,-2);
 for(const sec of [true,false]){const pts=Object.entries(PCC).filter(([k])=>k.slice(0,-3)===out&&(!sec||k.slice(-3,-2)===sd)).map(x=>x[1]);
  if(pts.length)return{lat:+(pts.reduce((t,p)=>t+p[0],0)/pts.length).toFixed(5),lon:+(pts.reduce((t,p)=>t+p[1],0)/pts.length).toFixed(5),label,approx:sec?out+' '+sd:out}}
 throw new Error('offline');
}
async function resolveStart(q){q=String(q||'').trim();if(!q)return{pc:'',start:null,pcErr:false};
 const m=q.match(coordRe);if(m&&Math.abs(+m[1])<=90&&Math.abs(+m[2])<=180)return{pc:'',start:{lat:+m[1],lon:+m[2],label:q},pcErr:false};
 const pc=fmtPC(normPC(q));try{return{pc,start:await lookup(q),pcErr:false}}catch(e){return{pc,start:null,pcErr:true}}}
async function setPostcode(e,q){const c=CR[e];if(!c)return;c.pc=q.trim()&&!coordRe.test(q)?fmtPC(normPC(q)):'';saveCR();
 const r=await resolveStart(q);Object.assign(c,r);saveCR();
 toast(!r.pc&&!r.start?'Cleared '+e+'\'s start point':r.pcErr?'Saved '+e+'\'s postcode, but couldn\'t find where it is yet. Check it, or use Pick on map in Edit.':r.start&&r.start.approx?'Saved. '+e+' is placed roughly, from jobs in '+r.start.approx+'.':'Saved '+e+'\'s start point');
 run(false)}
let RETRY=false;
async function resolvePending(){if(RETRY)return;RETRY=true;let ch=false;
 for(const c of Object.values(CR)){if(!c.pc||c.removed||(c.start&&!c.start.approx))continue;
  try{const st=await lookup(c.pc);if(!c.start||!st.approx){c.start=st;c.pcErr=false;ch=true}}catch(e){}}
 if(ch){saveCR();run(false)}}
const BOUND=[];
function fillRules(){for(const [id,k] of BOUND){const el=$(id);if(el.type==='checkbox')el.checked=!!S[k];else el.value=S[k]??''}}
const bind=(id,k,num)=>{BOUND.push([id,k]);const el=$(id);if(el.type==='checkbox')el.checked=!!S[k];else el.value=S[k];
 el.addEventListener('change',()=>{S[k]=el.type==='checkbox'?el.checked:(el.value===''?(['maxMetres','finish','maxDrive','anyZoneUnder'].includes(k)?'':DEF[k]):(num?Number(el.value):el.value));saveS();rerun()})};
bind('#sMax','maxJobs',1);bind('#sFill','fillTo',1);bind('#sFillW','fillW',1);bind('#sIdle','idleOK');bind('#sMin','minJobs',1);bind('#sMove','moveKm',1);bind('#sRoad','road',1);bind('#sMetres','maxMetres',0);bind('#sLead','keepLeadIn');
bind('#sDirect','directW',1);bind('#sAddMin','addMin',1);bind('#sSvcMin','svcMin',1);bind('#sUpTo','instUpTo',1);bind('#sInstMin','instMin',1);bind('#sInstMinS','instMinS',1);bind('#sStart','start',0);bind('#sFinish','finish',0);bind('#sMaxDrive','maxDrive',1);bind('#sAnyZ','anyZoneUnder',1);bind('#sPP','ppFirst');bind('#sStepMin','stepMin',1);bind('#sStepM','stepM',1);bind('#sSpeed','speed',1);
$('#bReset').onclick=()=>{kept.clear();MAN.clear();RLK.clear();toast('Cleared your changes and locks. Re-planning.');run(false)};

function renderFInfo(){
 const f=$('#fInfo');if(!PL){f.hidden=true;return}
 const asg=asgNow(),all=PL.ids.filter(i=>J[i].hasXY),v=all.filter(i=>jobVis(i,asg)).length;
 document.querySelectorAll('[data-wt]').forEach(b=>b.setAttribute('aria-pressed',String(!M.hideT.has(b.dataset.wt))));
 const nC=cfList().length,hid=cfList().filter(e=>M.hideC.has(e)).length;
 $('#cfB').textContent=hid?'Crews: '+(nC-hid)+' of '+nC:'Crews: all';$('#cfB').classList.toggle('on',hid>0);
 if(v===all.length){f.hidden=true;return}
 f.hidden=false;f.innerHTML=(v?'Showing '+v+' of '+all.length+' jobs.':'No jobs match the map filters.')+'<button id="fAll">Show everything</button>';
}
const cfList=()=>PL?[...ENG.filter(e=>(PL.origSets.get(e)||[]).length||(PL.sets.get(e)||[]).length||(CR[e]&&CR[e].start&&avail(e,PL.day))),...((PL.origSets.get('')||[]).length||(PL.sets.get('')||[]).length?['']:[])]:[];
function renderCF(){
 if($('#cfP').hidden)return;const sets=setsNow();
 $('#cfL').innerHTML=cfList().map(e=>'<label><input type="checkbox" data-cv="'+esc(e)+'"'+(M.hideC.has(e)?'':' checked')+'><i class="sw" style="background:'+colOf(e)+'"></i>'+esc(e||'Unassigned')+(e&&CR[e]&&CR[e].type==='Contractor'?' <small class="mute">contractor</small>':'')+'<span>'+(sets.get(e)||[]).length+'</span></label>').join('')||'<p class="sm mute" style="margin:0">Load an export first.</p>';
}
const fChanged=()=>{if(M.sel&&M.hideC.has(M.sel))M.sel=null;saveVW();renderLegend();renderFInfo();drawMap()};
$('#cfB').onclick=()=>{const p=$('#cfP'),open=p.hidden;p.hidden=!open;$('#cfB').setAttribute('aria-expanded',String(open));renderCF()};
document.addEventListener('pointerdown',e=>{if(!$('#cfP').hidden&&!e.target.closest('.cfw')){$('#cfP').hidden=true;$('#cfB').setAttribute('aria-expanded','false')}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#cfP').hidden){$('#cfP').hidden=true;$('#cfB').setAttribute('aria-expanded','false');$('#cfB').focus()}});
$('#cfL').addEventListener('change',e=>{const c=e.target.closest('[data-cv]');if(!c)return;if(c.checked)M.hideC.delete(c.dataset.cv);else M.hideC.add(c.dataset.cv);fChanged()});
$('#cfP').addEventListener('click',e=>{const b=e.target.closest('[data-cq]');if(!b)return;const q=b.dataset.cq,L=cfList();
 M.hideC.clear();if(q==='none')L.forEach(n=>M.hideC.add(n));else if(q!=='all')L.forEach(n=>{if(!n||!CR[n]||CR[n].type!==q)M.hideC.add(n)});renderCF();fChanged()});
$('#fInfo').addEventListener('click',e=>{if(!e.target.closest('#fAll'))return;M.hideC.clear();M.hideT.clear();renderCF();fChanged()});
document.querySelector('.mapbar').addEventListener('click',e=>{const b=e.target.closest('[data-wt]');if(!b)return;const t=b.dataset.wt;if(M.hideT.has(t))M.hideT.delete(t);else M.hideT.add(t);fChanged()});
document.querySelector('.mapbar').addEventListener('click',e=>{const b=e.target.closest('[data-mode],[data-runs]');if(!b)return;if(b.dataset.mode)M.mode=b.dataset.mode;else M.runs=b.dataset.runs;saveVW();renderLegend();renderCF();drawMap()});
$('#legList').addEventListener('click',e=>{const b=e.target.closest('[data-lsel]');if(!b)return;const n=b.dataset.lsel;select(M.sel===n?null:n)});
document.querySelector('.pm').addEventListener('click',e=>{const b=e.target.closest('[data-pm]');if(!b||!BOOK)return;const v=b.dataset.pm;if(S.planMode===v)return;S.planMode=v;saveS();
 document.querySelectorAll('[data-pm]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.pm===v)));
 if(v==='best'){$('#busy').hidden=false;requestAnimationFrame(()=>setTimeout(()=>{run(false,true);$('#busy').hidden=true;toast('Done. These are the most efficient runs it found.')},0))}else{run(false);toast('Re-planned for fewer changes.')}});
/* ---------- one crew's jobs ---------- */
function crewRows(e){
 const old=M.runs==='old',sets=old?PL.origSets:PL.sets,arr=sets.get(e)||[];
 const sc=sched(PL,e,arr);
 return{old,arr,km:sc.km,ord:sc.rows.map(r=>r[0]),at:new Map(sc.rows.map(r=>[r[0],r[1]])),sc};
}
const zoneTxt=j=>{const z=zoneOf(j);return j.zone&&j.zone!==z&&z!=='Either'?j.zone+' ('+z+')':(j.zone||'')};
const typeTxt=j=>j.jtype||(isSvc(j)?'Service Call':isAdd(j)?'Add-On':'');
function renderCrewBox(){
 const b=$('#crewBox'),e=M.sel;if(!e||!PL){b.hidden=true;return}
 const{old,arr,km,ord,at,sc}=crewRows(e),c=CR[e];
 $('#cbH').textContent=e+' · '+dayLabel(PL.day);
 const sm=siteMin(arr),dm=driveMin(km);
 const ft=finAt(e),late=arr.length&&ft!=null&&sc.last>ft+2;
 $('#cbS').textContent=(old?'Old run (as booked): ':'New run: ')+arr.length+' job'+(arr.length===1?'':'s')+' · about '+R(km)+' km driving'+(arr.length?' · first job '+clock(startMin())+' (leaves home about '+clock(sc.leave)+'), last job done about '+clock(sc.last)+(late?' (after '+clock(ft)+')':'')+', home about '+clock(sc.home)+' · '+fmtH(sm)+' on jobs, '+fmtH(dm)+' driving':'')+(c&&offOn(c,PL.day)?' · booked off':'')+'. In the order they\'d be done.';
 $('#cbT').innerHTML=arr.length?'<thead><tr><th>#</th><th>Arrive</th><th>WO</th><th>ORD</th><th>Address status</th><th>Work order type</th><th>Zone</th><th class="n">Length</th><th>Feed</th><th class="n">Time</th><th>Where</th></tr></thead><tbody>'+
  ord.map((i,n)=>{const j=J[i],from=PL.orig[i]||'';return '<tr data-cj="'+i+'"><td>'+(n+1)+'</td><td>'+(at.get(i)!=null?clock(at.get(i)):'')+'</td><td><b>'+esc(j.wo)+'</b>'+(!old&&from!==e?'<div class="in">'+(from?'from '+esc(first(from)):'was unassigned')+'</div>':'')+(!old&&(kept.has(j.wo)&&from===e||MAN.get(j.wo)===e)?'<div class="sm mute">Locked</div>':'')+'</td><td>'+esc(j.reg)+'</td><td>'+esc(j.status)+'</td><td>'+esc(typeTxt(j))+'</td><td>'+esc(zoneTxt(j))+'</td><td class="n">'+(j.len?Math.round(j.len)+' m':'')+'</td><td>'+esc(j.feed)+'</td><td class="n">'+fmtH(jobMin(j))+'</td><td>'+esc(j.town)+', '+esc(j.street)+'</td></tr>'}).join('')+'</tbody>':'';
 const out=old?[]:(PL.origSets.get(e)||[]).filter(i=>PL.cur[i]!==e);
 $('#cbOut').textContent=out.length?'Moved to other crews: '+out.map(i=>J[i].wo+' → '+(PL.cur[i]||'unassigned')).join(', ')+'.':'';
 const bk=(PL.origSets.get(e)||[]).filter(i=>J[i].hasXY),allK=bk.length&&bk.every(i=>kept.has(J[i].wo));
 const rj=old?[]:arr.filter(i=>J[i].hasXY),allR=rj.length&&rj.every(i=>isLocked(J[i],e,PL.orig[i]||''));
 {const w=$('#cbSwapW');w.hidden=old||!c||!avail(e,PL.day);if(!w.hidden)$('#cbSwap').innerHTML=swapOpts(e)}
 const rb=$('#cbLockRun');rb.hidden=!rj.length||!c;rb.textContent=(allR?'Unlock ':'Lock ')+first(e)+'\'s '+(allR?'run':'new run');rb.dataset.all=allR?'1':'';
 const lb=$('#cbLock');lb.hidden=!bk.length||!c||!avail(e,PL.day);lb.textContent=(allK?'Unlock ':'Lock ')+first(e)+'\'s booked jobs';lb.dataset.all=allK?'1':'';
 b.hidden=false;
}
$('#cbX').onclick=()=>select(null);
$('#cbSwap').onchange=()=>{const v=$('#cbSwap').value;if(v&&M.sel)swapDays(M.sel,v)};
$('#cbLockRun').onclick=()=>{const e=M.sel;if(!e||!PL)return;const ids=(PL.sets.get(e)||[]).filter(i=>J[i].hasXY);
 if($('#cbLockRun').dataset.all){unlockRun(ids);toast('Unlocked '+first(e)+'\'s run. Re-planning.')}
 else{const n=lockRun(ids);toast('Locked '+n+' job'+(n===1?'':'s')+' with '+first(e)+'. Re-planning.')}
 run(false)};
$('#bLockAll').onclick=()=>{if(!PL)return;const ids=PL.ids.filter(i=>PL.cur[i]&&J[i].hasXY),dl=DAYS.length>1?' for '+dayLabel(PL.day):'';
 if($('#bLockAll').dataset.all){unlockRun(ids);toast('Unlocked every run'+dl+'. Re-planning.')}
 else{const n=lockRun(ids);toast('Locked '+n+' job'+(n===1?'':'s')+' with their crews'+dl+'. Re-planning.')}
 run(false)};
$('#cbLock').onclick=()=>{const e=M.sel;if(!e||!PL)return;const bk=(PL.origSets.get(e)||[]).filter(i=>J[i].hasXY);
 if($('#cbLock').dataset.all){bk.forEach(i=>kept.delete(J[i].wo));toast('Unlocked '+first(e)+'\'s jobs. Re-planning.')}
 else{bk.forEach(i=>{kept.add(J[i].wo);MAN.delete(J[i].wo)});toast('Locked '+bk.length+' job'+(bk.length===1?'':'s')+' with '+first(e)+'. Re-planning.')}
 run(false)};
$('#cbT').addEventListener('click',ev=>{const tr=ev.target.closest('[data-cj]');if(!tr)return;const i=+tr.dataset.cj;JB=i;M.hi=[i];drawMap();renderJob()});
$('#cbCopy').onclick=async()=>{
 const e=M.sel;if(!e||!PL)return;const{old,ord,at}=crewRows(e);
 const t=[e+' - '+dayLabel(PL.day)+(old?' (old run)':''),['#','Arrive','WO','ORD','Address status','Work order type','Zone','Length (m)','Feed','Time','Address'].join('\t'),...ord.map((i,n)=>{const j=J[i];return[n+1,at.get(i)!=null?clock(at.get(i)):'',j.wo,j.reg,j.status,typeTxt(j),zoneTxt(j),j.len?Math.round(j.len):'',j.feed,fmtH(jobMin(j)),(j.num?j.num+' ':'')+j.street+', '+j.town].join('\t')})].join('\n');
 try{await navigator.clipboard.writeText(t);toast('Copied '+first(e)+'\'s jobs')}
 catch(_){const ta=document.createElement('textarea');ta.value=t;ta.style.position='fixed';ta.style.opacity='0';document.body.append(ta);ta.select();try{document.execCommand('copy');toast('Copied '+first(e)+'\'s jobs')}catch(__){toast('Couldn\'t copy here.')}ta.remove()}
};
/* ---------- all jobs table ---------- */
const JT={sort:'eng',dir:1,q:'',crew:'',type:'',show:''};
const jtType=j=>isSvc(j)?'svc':isAdd(j)?'add':isInt(j)?'int':'main';
const JTN={main:'Main install',int:'Internal install',add:'Add-on',svc:'Service call'};
const isLocked=(j,cur,orig)=>!!cur&&(MAN.get(j.wo)===cur||(kept.has(j.wo)&&cur===orig));
function renderJobsT(){
 const sec=$('#jobsSec');if(!PL){sec.hidden=true;return}sec.hidden=false;
 const day=PL.day,at=new Map();
 for(const [e,a] of PL.sets){if(!e||!a.length)continue;for(const [i,t] of sched(PL,e,a).rows)at.set(i,t)}
 const crews=ENG.filter(e=>CR[e]&&!CR[e].removed&&avail(e,day)).sort((a,b)=>a.localeCompare(b));
 const base=crews.map(e=>'<option value="'+esc(e)+'">'+esc(e)+'</option>').join('');
 const used=[...new Set(PL.ids.map(i=>PL.cur[i]).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 const cs=$('#jtCrew'),cv=JT.crew;cs.innerHTML='<option value="">All engineers</option>'+used.map(e=>'<option value="'+esc(e)+'">'+esc(e)+'</option>').join('');cs.value=used.includes(cv)?cv:'';JT.crew=cs.value;
 $('#jtH').textContent='All jobs on '+dayLabel(day);
 const q=JT.q.toLowerCase();
 let rows=PL.ids.map(i=>{const j=J[i],cur=PL.cur[i]||'',orig=PL.orig[i]||'';return{i,j,cur,orig,lk:isLocked(j,cur,orig),chg:cur!==orig,t:jtType(j),a:at.get(i)}});
 const total=rows.length,nl=rows.filter(r=>r.lk).length,nc=rows.filter(r=>r.chg).length;
 rows=rows.filter(r=>(!q||(r.j.wo+' '+r.j.reg+' '+r.j.street+' '+r.j.town).toLowerCase().includes(q))&&(!JT.crew||r.cur===JT.crew)&&(!JT.type||r.t===JT.type)&&(!JT.show||(JT.show==='chg'?r.chg:JT.show==='lock'?r.lk:!!r.j.note)));
 const V={eng:r=>r.cur||'\uffff',arrive:r=>r.a??1e9,wo:r=>r.j.wo,where:r=>r.j.town+' '+r.j.street,type:r=>JTN[r.t],status:r=>r.j.status||'',zone:r=>zoneTxt(r.j),len:r=>+r.j.len||0,feed:r=>r.j.feed||'',time:r=>jobMin(r.j),booked:r=>r.orig||'\uffff',ord:r=>r.j.reg||''};
 const f=V[JT.sort]||V.eng,cmp=(a,b)=>{const x=f(a),y=f(b);return(typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y)))};
 rows.sort((a,b)=>JT.dir*cmp(a,b)||(JT.sort==='eng'?(a.a??1e9)-(b.a??1e9):0)||a.j.wo.localeCompare(b.j.wo));
 const H=[['wo','WO'],['eng','Engineer'],['lock','Locked'],['arrive','Arrive'],['where','Where'],['type','Type'],['status','Address status'],['zone','Zone'],['len','Length'],['feed','Feed'],['time','Time'],['booked','Booked to'],['ord','ORD'],['note','Desk note']];
 $('#jobT').innerHTML='<thead><tr>'+H.map(([k,t])=>'<th data-js="'+k+'"'+(JT.sort===k?' aria-sort="'+(JT.dir>0?'ascending':'descending')+'"':'')+'>'+t+'</th>').join('')+'</tr></thead><tbody>'+
  rows.map(r=>{const j=r.j,c=r.cur&&CR[r.cur],why=c?cant(c,j):'';
   let o=base;if(r.cur&&!crews.includes(r.cur))o='<option value="'+esc(r.cur)+'">'+esc(r.cur)+' (off)</option>'+o;if(!r.cur)o='<option value="">Unassigned</option>'+o;
   o=o.replace('value="'+esc(r.cur)+'"','value="'+esc(r.cur)+'" selected');
   return '<tr data-ji="'+r.i+'"'+(r.chg?' class="chg"':'')+'><td><button type="button" class="wob" data-jm="'+r.i+'" title="Show on the map">'+esc(j.wo)+'</button></td>'+
    '<td><select data-je="'+r.i+'" aria-label="Engineer for '+esc(j.wo)+'">'+o+'</select>'+(why?'<div class="bad">doesn\'t do '+esc(why)+'</div>':'')+'</td>'+
    '<td><input type="checkbox" class="lk" data-jl="'+r.i+'"'+(r.lk?' checked':'')+(r.cur?'':' disabled')+' aria-label="Lock '+esc(j.wo)+'"></td>'+
    '<td>'+(r.a!=null?clock(r.a):'')+'</td><td>'+esc(j.town)+', '+esc(j.street)+'</td><td>'+JTN[r.t]+'</td><td>'+esc(j.status)+'</td><td>'+esc(zoneTxt(j))+'</td><td class="n">'+(j.len?Math.round(j.len)+' m':'')+'</td><td>'+esc(j.feed)+'</td><td class="n">'+fmtH(jobMin(j))+'</td>'+
    '<td>'+(r.chg?'<span class="was">'+esc(r.orig||'Unassigned')+'</span>':esc(r.orig||'Unassigned'))+'</td><td>'+esc(j.reg)+'</td><td class="sm" style="white-space:normal;min-width:14em">'+esc(j.note||'')+'</td></tr>'}).join('')+'</tbody>';
 $('#jtN').textContent='Showing '+rows.length+' of '+total+' · '+nc+' changed from booking · '+nl+' locked';
}
$('#jobT').addEventListener('click',e=>{
 const th=e.target.closest('th[data-js]');if(th){const k=th.dataset.js;if(k==='lock'||k==='note')return;JT.dir=JT.sort===k?-JT.dir:1;JT.sort=k;renderJobsT();return}
 const m=e.target.closest('[data-jm]');if(m){const i=+m.dataset.jm;JB=i;select(PL.cur[i]||null,[i]);const j=J[i];if(j.hasXY){const[x,y]=proj(j.lat,j.lon,M.z);M.cx=x;M.cy=y;drawMap()}renderJob();$('#map').scrollIntoView({behavior:'smooth',block:'center'})}
});
$('#jobT').addEventListener('change',e=>{
 const s=e.target.closest('[data-je]');
 if(s){const i=+s.dataset.je,j=J[i],v=s.value;if(!v)return;MAN.set(j.wo,v);kept.delete(j.wo);RLK.delete(j.wo);toast(j.wo+' given to '+v+' and locked. Re-planning.');run(false);return}
 const l=e.target.closest('[data-jl]');
 if(l){const i=+l.dataset.jl,j=J[i],cur=PL.cur[i]||'',orig=PL.orig[i]||'';
  if(l.checked){if(cur===orig)kept.add(j.wo);else{MAN.set(j.wo,cur);RLK.add(j.wo)}toast('Locked '+j.wo+' with '+first(cur)+'. Re-planning.')}
  else{MAN.delete(j.wo);kept.delete(j.wo);RLK.delete(j.wo);toast('Unlocked '+j.wo+'. Re-planning.')}
  run(false)}
});
$('#jtQ').addEventListener('input',()=>{JT.q=$('#jtQ').value.trim();renderJobsT()});
$('#jtCrew').addEventListener('change',()=>{JT.crew=$('#jtCrew').value;renderJobsT()});
$('#jtType').addEventListener('change',()=>{JT.type=$('#jtType').value;renderJobsT()});
$('#jtShow').addEventListener('change',()=>{JT.show=$('#jtShow').value;renderJobsT()});
/* ---------- manual reassign ---------- */
function giveOpts(i,lab){
 const j=J[i],day=PL.day,now=PL.cur[i]||'',bs=BASES[day]||{};
 const L=ENG.filter(e=>e!==now&&CR[e]&&!CR[e].removed&&avail(e,day)).map(e=>{
  let d=1e9;const b=bs[e];if(b&&j.hasXY)d=dS(b,i);for(const k of PL.sets.get(e)||[])if(k!==i&&J[k].hasXY&&j.hasXY)d=Math.min(d,D(i,k));
  return[e,d,(PL.sets.get(e)||[]).length,cant(CR[e],j)]}).sort((a,b)=>a[1]-b[1]||a[0].localeCompare(b[0]));
 return '<option value="">'+(lab||'Give to…')+'</option>'+L.map(([e,d,n,w])=>'<option value="'+esc(e)+'">'+esc(e)+' · '+n+' job'+(n===1?'':'s')+(d<1e8?' · '+R(d)+' km away':'')+(w?' · doesn\'t do '+esc(w):'')+'</option>').join('');
}
// Move just this job: every other job that day stays with the crew it's planned for (they're locked there)
function moveOnly(i,e){if(!PL)return;const j=J[i];
 lockRun(PL.ids.filter(k=>k!==i&&PL.cur[k]&&J[k].hasXY&&!isLocked(J[k],PL.cur[k],PL.orig[k]||'')));
 MAN.set(j.wo,e);kept.delete(j.wo);RLK.delete(j.wo);JB=i;M.sel=e;M.hi=[i];run(false);
 toast(j.wo+' moved to '+first(e)+'. Every other job stays where it is.')}
// Swap two crews' whole day: each takes the other's jobs, and every other job stays where it is
function swapDays(a,b){if(!PL||!a||!b||a===b)return;
 const A=(PL.sets.get(a)||[]).slice(),B=(PL.sets.get(b)||[]).slice(),ab=new Set(A.concat(B));
 lockRun(PL.ids.filter(k=>!ab.has(k)&&PL.cur[k]&&J[k].hasXY&&!isLocked(J[k],PL.cur[k],PL.orig[k]||'')));
 const put=(ids,e)=>ids.forEach(i=>{const wo=J[i].wo;RLK.delete(wo);if((PL.orig[i]||'')===e){MAN.delete(wo);kept.add(wo)}else{kept.delete(wo);MAN.set(wo,e)}});
 put(A,b);put(B,a);
 const nb=A.filter(i=>cant(CR[b],J[i])),na=B.filter(i=>cant(CR[a],J[i]));
 JB=null;M.sel=a;M.hi=null;run(false);
 toast('Swapped '+first(a)+'\'s and '+first(b)+'\'s days ('+A.length+' and '+B.length+' job'+(B.length===1?'':'s')+'). Nothing else has changed.'+(nb.length?' '+first(b)+' doesn\'t do '+nb.map(i=>J[i].wo).join(', ')+'.':'')+(na.length?' '+first(a)+' doesn\'t do '+na.map(i=>J[i].wo).join(', ')+'.':''))}
function swapOpts(a){
 const day=PL.day,A=PL.sets.get(a)||[];
 const L=ENG.filter(e=>e!==a&&CR[e]&&!CR[e].removed&&avail(e,day)).map(e=>{const B=PL.sets.get(e)||[];return[e,B.length,A.filter(i=>cant(CR[e],J[i])).length+B.filter(i=>cant(CR[a],J[i])).length]}).sort((x,y)=>(y[1]>0)-(x[1]>0)||x[0].localeCompare(y[0]));
 return '<option value="">Swap '+esc(first(a))+'\'s whole day with…</option>'+L.map(([e,n,w])=>'<option value="'+esc(e)+'">'+esc(e)+' · '+n+' job'+(n===1?'':'s')+(w?' · '+w+' job'+(w===1?'':'s')+' one of them doesn\'t do':'')+'</option>').join('');
}
function giveTo(i,e){const j=J[i];MAN.set(j.wo,e);kept.delete(j.wo);RLK.delete(j.wo);JB=i;toast(j.wo+' given to '+e+'. Re-planning.');M.hi=[i];run(false);if(PL&&PL.ids.includes(i))select(PL.cur[i]||null,[i]);renderJob()}
// Put the job box beside its job on the map (right of it, or left when there's no room); on narrow maps, above or below it
function placeJob(){const b=$('#jobBox');if(b.hidden||JB==null)return;const j=J[JB];
 if(!j||!j.hasXY){b.style.left='8px';b.style.top='8px';b.style.visibility='';return}
 const[x,y]=scr(j.lat,j.lon),W=M.w,H=M.h,bw=b.offsetWidth,bh=b.offsetHeight;
 if(x<0||y<0||x>W||y>H){b.style.visibility='hidden';return}b.style.visibility='';
 if(W<560){b.style.left='8px';b.style.top=Math.max(8,y<H/2?Math.min(H-bh-8,y+18):Math.max(8,y-18-bh))+'px';return}
 let L=x+18,T=Math.max(8,Math.min(H-bh-8,y-30));
 if(L+bw>W-8){L=x-18-bw;
  if(L<8){L=Math.max(8,Math.min(W-bw-8,x-bw/2));// no room either side: above or below it instead
   if(y+18+bh<=H-8)T=y+18;else if(y-18-bh>=8)T=y-18-bh;
   else L=x<W/2?Math.min(W-bw-8,x+18):Math.max(8,x-18-bw)}}
 b.style.left=L+'px';b.style.top=T+'px'}
function renderJob(){
 const b=$('#jobBox');if(JB==null||!PL||!PL.ids.includes(JB)){b.hidden=true;return}
 const i=JB,j=J[i],now=PL.cur[i]||'',was=PL.orig[i]||'',man=MAN.get(j.wo)===now&&!!now,kp=kept.has(j.wo);
 const fact=(t,v)=>v?'<div><dt>'+t+'</dt><dd>'+esc(v)+'</dd></div>':'';
 $('#jbT').innerHTML='<b>'+esc(j.wo)+'</b> · '+esc(j.town)+', '+esc(j.street)+
  '<dl class="jbd">'+fact('Length',j.len?Math.round(j.len)+' m':'Not given')+fact('Zone',zoneTxt(j)||'Not given')+fact('Feed',j.feed)+fact('Type',kindOf(j))+'</dl>'+
  '<div class="jbn"><b>Install notes'+(j.note&&noteDone(j)?' (sorted)':'')+'</b>'+(j.note?esc(j.note):'<span class="mute">None</span>')+'</div>';
 $('#jbW').innerHTML=now===was?'With <b>'+esc(now||'nobody')+'</b>'+(kp?' (locked)':man?' (locked, your choice)':' (no change suggested)'):esc(was||'Unassigned')+' → <b>'+esc(now||'Unassigned')+'</b>'+(man?(RLK.has(j.wo)?' (locked)':' (your change)'):' (suggested)');
 $('#jbSel').innerHTML=giveOpts(i,'Move to another engineer…');
 const kb=$('#jbKeep');
 if(now===was){kb.hidden=!now||kp||man||!CR[now]||!avail(now,PL.day);kb.textContent='Lock with '+first(now)}
 else{kb.hidden=!was||!CR[was]||!avail(was,PL.day);kb.textContent='Keep with '+first(was)}
 $('#jbUndo').hidden=!man&&!kp;$('#jbUndo').textContent=kp||now===was||RLK.has(j.wo)?'Unlock':'Undo my change';
 const lk=$('#jbLock');lk.hidden=now===was||man||!now;lk.textContent='Lock with '+first(now||'');
 const show=b.hidden;b.hidden=false;
 if(j.hasXY){const[x,y]=scr(j.lat,j.lon);if(x<0||y<0||x>M.w||y>M.h){const[px,py]=proj(j.lat,j.lon,M.z);M.cx=px;M.cy=py;drawMap()}}
 placeJob();if(show)$('#tip').hidden=true;
}
$('#jbSel').onchange=()=>{const v=$('#jbSel').value;if(v&&JB!=null)moveOnly(JB,v)};
$('#jbKeep').onclick=()=>{const j=J[JB];kept.add(j.wo);MAN.delete(j.wo);toast('Locked '+j.wo+' with '+first(PL.orig[JB])+'. Re-planning.');run(false);renderJob()};
$('#jbLock').onclick=()=>{if(JB==null||!PL)return;const j=J[JB];lockRun([JB]);toast('Locked '+j.wo+' with '+first(PL.cur[JB])+'. Re-planning.');run(false);renderJob()};
$('#jbUndo').onclick=()=>{const j=J[JB],rl=RLK.has(j.wo);MAN.delete(j.wo);kept.delete(j.wo);RLK.delete(j.wo);toast((rl?'Unlocked':'Undone')+'. Re-planning.');run(false);renderJob()};
$('#jbX').onclick=()=>{JB=null;renderJob()};
$('#jobBox').addEventListener('keydown',e=>{if(e.key==='Escape'){JB=null;renderJob()}});
$('#findF').addEventListener('submit',e=>{e.preventDefault();if(!PL)return;const q=$('#findJob').value.trim().toLowerCase();if(!q)return;
 const hit=PL.ids.find(i=>J[i].wo.toLowerCase()===q)??PL.ids.find(i=>J[i].wo.toLowerCase().includes(q))??PL.ids.find(i=>(J[i].street+' '+J[i].town).toLowerCase().includes(q));
 if(hit==null){toast('No job on '+dayLabel(PL.day)+' matches "'+$('#findJob').value.trim()+'".');return}
 const j=J[hit];if(j.hasXY){const[x,y]=proj(j.lat,j.lon,M.z);M.cx=x;M.cy=y}
 JB=hit;select(PL.cur[hit]||null,[hit]);renderJob();$('#jobBox').scrollIntoView({behavior:'smooth',block:'nearest'})});
