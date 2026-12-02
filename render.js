/* Job reallocator: render.js (loaded in order by index.html; all files share one global scope) */
/* ---------- render ---------- */
let PL=null;
const R=v=>Math.round(v);
function select(e,hi){M.sel=e;M.hi=hi||null;drawMap();renderMoves();renderCrews();renderLegend()}
function renderLegend(){
 renderCrewBox();
 const col=M.mode==='crews';$('#legMoves').hidden=col;$('#legCrews').hidden=!col;
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===M.mode)));
 document.querySelectorAll('[data-runs]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.runs===M.runs)));
 if(!col||!PL)return;
 const sets=M.runs==='old'?PL.origSets:PL.sets,list=ENG.filter(e=>((PL.origSets.get(e)||[]).length||(PL.sets.get(e)||[]).length)&&!M.hideC.has(e));
 $('#legList').innerHTML=list.map(e=>'<button class="lg" data-lsel="'+esc(e)+'" aria-pressed="'+(M.sel===e)+'"><i style="background:'+colOf(e)+'"></i>'+esc(e)+' <span>'+(sets.get(e)||[]).length+'</span></button>').join('')+
  ((sets.get('')||[]).length&&!M.hideC.has('')?'<span class="lg"><i style="background:'+colOf('')+'"></i>Unassigned <span>'+sets.get('').length+'</span></span>':'');
}
function renderSummary(){
 document.querySelectorAll('[data-pm]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pm===(S.planMode==='best'?'best':'fewest'))));
 $('#pmNote').textContent=S.planMode==='best'?'Shortest driving for every crew, however many jobs move. Re-planning takes a few seconds.':'Only moves jobs when it saves at least '+(Number(S.moveKm)||0)+' km.';
 const p=PL,save=R(p.before-p.after),nm=p.moves.reduce((s,m)=>s+m.grp.length,0);
 $('#saveKm').textContent=nm?'≈ '+save.toLocaleString('en-GB')+' km':'No moves';
 const un=p.moves.filter(m=>!m.from).reduce((s,m)=>s+m.grp.length,0);
 $('#saveL').textContent=nm?'less driving on '+dayLabel(p.day)+(un?', even after giving '+un+' unassigned job'+(un>1?'s':'')+' a crew':''):'Everyone is already on a sensible run for '+dayLabel(p.day);
 const off=ENG.filter(e=>CR[e]&&!CR[e].removed&&offOn(CR[e],p.day));
 $('#sumLine').textContent=(un?un+' unassigned job'+(un>1?'s':'')+' given a crew · '+(nm-un)+' other job'+(nm-un===1?'':'s')+' moved':nm+' job'+(nm===1?'':'s')+' to move')+' · total driving goes from about '+R(p.before)+' km to '+R(p.after)+' km'+(off.length?' · off: '+off.join(', '):'')+'.';
 const anyCon=ENG.some(e=>CR[e]&&CR[e].type==='Contractor'&&(p.origSets.get(e)||[]).concat(p.sets.get(e)||[]).length);
 $('#sumLine2').textContent=anyCon?'Direct staff '+R(p.dir[0])+' → '+R(p.dir[1])+' km · contractors '+R(p.con[0])+' → '+R(p.con[1])+' km.':'';
 const rs=(p.parked||[]).map(i=>J[i].wo+(J[i].eng?' ('+J[i].eng+(avail(J[i].eng,p.day)?'':', off')+')':''));
 const uf=p.unfit.map(([i,e])=>{const j=J[i],need=[needMEWP(j)&&KIT.mewp?'needs a MEWP':'',needLV(j)&&KIT.lv?'needs an LV crew':'',needSonar(j)&&KIT.sonar?'needs the sonar crew':'',isSvc(j)?'service call':'',isAdd(j)?'add-on':''].filter(Boolean).join(' and ')||'because of its feed type, install type or zone';return j.wo+' ('+need+', left with '+e+')'});
 const over=ENG.filter(e=>CR[e]&&!CR[e].removed).map(e=>{const c=CR[e],n=(p.sets.get(e)||[]).length,lim=c.max!==''&&c.max!=null?Number(c.max):Math.max(S.maxJobs,p.oc[e]||0);return n>lim?e+' ('+n+', max '+lim+')':''}).filter(Boolean);
 const so1=ENG.filter(e=>CR[e]&&!CR[e].removed).map(e=>{const o=soloOver(CR[e],p.sets.get(e)||[]);return o?e+' ('+[o.of?o.f+' full installs':'',o.oi?o.n+' internal installs':''].filter(Boolean).join(', ')+')':''}).filter(Boolean);
 const lng=ENG.filter(e=>CR[e]&&!CR[e].removed&&(p.sets.get(e)||[]).length&&finAt(e)!=null).map(e=>{const t=sched(p,e,p.sets.get(e)).last;return t>finAt(e)+2?e+' (about '+clock(t)+(CR[e].fin?', target '+CR[e].fin:'')+')':''}).filter(Boolean);
 $('#sumLine3').textContent=(lng.length?'Last job finishes after '+(S.finish||'their finish time')+', because nobody else nearby can take the work: '+lng.join(', ')+'. ':'')+(p.EVEN&&p.EVEN.length?p.EVEN.map(g=>'Shared evenly: '+g.map(([e,n])=>e+' '+n).join(', ')+'. ').join(''):'')+(over.length?'Over their most jobs a day, because no other crew can take the work: '+over.join(', ')+'. ':'')+(so1.length?'Over the 1-man crew limit of '+SOLO.full+' full installs and '+SOLO.int+' internal, because no other crew can take the work: '+so1.join(', ')+'. ':'')+(!HASJT&&ENG.some(e=>CR[e]&&CR[e].wot==='Add'&&avail(e,p.day))?'This export has no Work Order Type column, so crews set to add-ons only can\'t be given work. ':'')+(uf.length?'No crew on today fits '+uf.join('; ')+'. Check the crew settings. ':'')+(rs.length?'Desk notes say '+rs.join(', ')+(rs.length>1?' need':' needs')+' rescheduling, so '+(rs.length>1?'they\'re':'it\'s')+' left out of today\'s runs and not changed in Dynamics. ':'')+(p.short.length?'Short of their minimum: '+p.short.map(([e,n,m,nb])=>e+' ('+n+' of '+m+(nb?', needs a home postcode':'')+')').join(', ')+'. ':'')+(p.light.length?'Still light, with no other jobs close enough to give them: '+p.light.map(([e,n])=>e+' ('+n+')').join(', ')+'. ':'')+(p.noBase&&p.noBase.length?'Need a home postcode before they can be given work: '+p.noBase.join(', ')+'. ':'')+(p.idle.length?'Not on this export, so not given work: '+p.idle.join(', ')+'.':'');
 $('#mvH').textContent=nm?nm+' suggested move'+(nm===1?'':'s'):'Suggested moves';
 $('#bReset').hidden=!kept.size&&!MAN.size;
 {const ids=p.ids.filter(i=>p.cur[i]&&J[i].hasXY),all=ids.length&&ids.every(i=>isLocked(J[i],p.cur[i],p.orig[i]||'')),b=$('#bLockAll');b.hidden=!ids.length;b.dataset.all=all?'1':'';b.textContent=(all?'Unlock every run':'Lock every run')+(DAYS.length>1?' for '+dayLabel(p.day):'')}
 renderFailBox();
}
function renderMoves(){
 const p=PL,box=$('#moves');
 if(!p.moves.length){box.innerHTML='<div class="empty">Nothing worth moving with the current rules.'+(kept.size?' You\'ve kept '+kept.size+' job'+(kept.size>1?'s':'')+' where they were.':'')+'</div>';return}
 box.innerHTML=p.moves.map((m,x)=>{
  const sw=m.grp.length>1,sel=M.hi&&m.grp.some(i=>M.hi.includes(i)),y=m.why,km=R(m.save);
  const line=i=>{const j=J[i];return '<div class="row"><span><span class="wo">'+esc(j.wo)+'</span> · '+esc(j.town)+', '+esc(j.street)+'</span><span class="sm mute" style="white-space:nowrap">'+esc([j.feed,j.len?Math.round(j.len)+' m':'',isSvc(j)?'Service call':isAdd(j)?'Add-on':jobType(j)].filter(Boolean).join(' '))+'</span></div>'+(failed(j)?'<div><span class="tag fail" style="margin:2px 0 0">Failed before</span> <span class="sm mute">'+esc(failText(j))+'</span></div>':'')+(j.note?'<div class="sm mute" style="font-style:italic">Desk note'+(noteDone(j)?' (sorted)':'')+': '+esc(j.note.length>110?j.note.slice(0,107)+'…':j.note)+'</div>':'')+'<div class="who">'+esc(PL.orig[i]||'Unassigned')+' → <b>'+esc(PL.cur[i])+'</b></div>'};
  const lab=y?esc(y.t)+(km>=5?' · saves ≈ '+km+' km':''):km>=5?'saves ≈ '+km+' km':'balances the day';
  return '<div class="mv'+(sel?' sel':'')+'" data-x="'+x+'" tabindex="0">'+(sw?'<div class="row" style="margin-bottom:4px"><b>Swap</b><span class="km">'+lab+'</span></div>':'')+m.grp.map(line).join('')+
   '<div class="row">'+(sw?'<span></span>':'<span class="km">'+lab+'</span>')+'<span class="mvact">'+(sw?'':'<select class="give" data-g="'+x+'" aria-label="Give '+esc(J[m.grp[0]].wo)+' to another crew">'+giveOpts(m.grp[0])+'</select>')+(y&&y.man?'<button class="keep" data-u="'+x+'">'+(y.rl?'Unlock':'Undo')+'</button>':y&&y.hard?'':'<button class="keep" data-k="'+x+'">'+(sw?'Keep both where they are':'Keep with '+esc(first(m.from)))+'</button>')+'</span></div></div>';
 }).join('');
}
const opt=(o,v)=>Object.entries(o).map(([k,t])=>'<option value="'+k+'"'+(k===v?' selected':'')+'>'+esc(t)+'</option>').join('');
const startTxt=c=>c.start?(c.start.label&&c.start.label!=='Map pin'?c.start.label:'map pin'):'';
function renderCrews(){
 const p=PL,names=Object.keys(CR).filter(n=>!CR[n].removed).sort((a,b)=>a.localeCompare(b)),gone=Object.keys(CR).filter(n=>CR[n].removed).sort();
 const T=$('#crewT');
 if(!names.length){T.innerHTML='<tbody><tr><td class="mute">No crews yet. Load an export and everyone on it is added, or add a crew yourself.</td></tr>'+(gone.length?goneRow(gone,1):'')+'</tbody>';return}
 const dl=p?dayLabel(p.day):'';
 const cols=(p?19:15)+(SOLO?1:0);
 const tr=e=>{const c=CR[e],a=p?(p.sets.get(e)||[]):[],b=p?(p.origSets.get(e)||[]):[];
  let sub='';
  if(!p&&!c.start)sub='no start set';
  if(p){const run=rt(p,e,a).order.map(i=>J[i].town).join(' → ');sub=run||'No jobs'}
  const est=p&&(BASES[p.day]||{})[e];
  if(p)sub+=' · '+(c.start?'starts '+startTxt(c):est&&est.est?'start guessed: '+est.est:'no start set');
  else if(c.start)sub='starts '+startTxt(c);
  const isOff=p&&offOn(c,p.day),nOff=c.off.length;
  let h='<tr'+(M.sel===e?' class="sel"':'')+' data-e="'+esc(e)+'"><td><span class="sw" style="background:'+colOf(e)+'"></span><button class="ename" data-sel>'+esc(e)+'</button>'+(c.type==='Contractor'?'<span class="tag">Contractor</span>':'')+(c.even?'<span class="tag">Even split</span>':'')+(c.maxDrop?'<span class="tag">Drops ≤'+c.maxDrop+' m</span>':'')+(c.fin?'<span class="tag">Finish '+esc(c.fin)+'</span>':'')+(c.noDrive?'<span class="tag">No drive limit</span>':'')+(isOff?'<span class="tag off">Off</span>':'')+'<span class="runl" title="'+esc(sub)+'">'+esc(sub)+'</span></td>';
  const pcv=c.pc||(c.start?(c.start.label==='Map pin'?'Map pin':(c.start.label||'')):'');
  h+='<td><input type="text" data-pc value="'+esc(pcv)+'" placeholder="'+esc(!c.start&&est&&est.est?'Guess: '+est.est:'e.g. BT45 7AB')+'" style="width:8.5em" autocomplete="off" aria-label="Home postcode for '+esc(e)+'">'+(c.pcErr?'<span class="sm err" style="display:block">Not found</span>':c.start&&c.start.approx?'<span class="sm mute" style="display:block">Approximate</span>':'')+'</td>';
  if(p){const kb=rt(p,e,b).km,ka=rt(p,e,a).km,met=a.reduce((s,i)=>s+J[i].len,0);
   h+='<td class="n">'+(a.length!==b.length?b.length+' → <span class="dn">'+a.length+'</span>':a.length)+'</td>'+
   '<td class="n">'+(Math.round(kb)!==Math.round(ka)?R(kb)+' → <span class="dn">'+R(ka)+'</span>':R(ka))+'</td>'+
   '<td class="n">'+Math.round(met)+'</td>';
   const fb=b.length?sched(p,e,b).last:null,fa=a.length?sched(p,e,a).last:null,ft=finAt(e),ov=fa!=null&&ft!=null&&fa>ft+2;
   h+='<td class="n"'+(ov?' style="color:var(--red);font-weight:600"':'')+'>'+(fa!=null?(fb!=null&&Math.abs(fb-fa)>=5?clock(fb)+' → ':'')+clock(fa):'')+'</td>'}
  h+='<td><select data-k="type" aria-label="Staff type for '+esc(e)+'">'+opt({Direct:'Direct',Contractor:'Contractor'},c.type)+'</select></td>'+
  '<td><select data-k="feed" aria-label="Feed type for '+esc(e)+'">'+opt({Both:'OH + UG',OH:'OH',UG:'UG'},c.feed)+'</select></td>'+
  '<td><select data-k="inst" aria-label="Install types for '+esc(e)+'">'+opt({Both:'Full + internal',Full:'Full only',Internal:'Internal only'},c.inst==='None'?'Both':c.inst||'Both')+'</select></td>'+
  '<td><select data-woc aria-label="Work order types for '+esc(e)+'">'+opt(WOS,wocOf(c))+'</select></td>'+
  '<td><label class="tick"><input type="checkbox" data-k="mewp"'+(c.mewp?' checked':'')+' aria-label="'+esc(e)+' has a MEWP"></label></td>'+
  '<td><label class="tick"><input type="checkbox" data-k="sonar"'+(c.sonar?' checked':'')+' aria-label="'+esc(e)+' is the sonar crew"></label></td>'+
  '<td><label class="tick"><input type="checkbox" data-k="lv"'+(c.lv?' checked':'')+' aria-label="'+esc(e)+' is an LV crew"></label></td>'+
  (SOLO?'<td><label class="tick"><input type="checkbox" data-k="solo"'+(c.solo?' checked':'')+' aria-label="'+esc(e)+' is a 1-man crew"></label></td>':'')+
  '<td><select data-k="zone" aria-label="Zone for '+esc(e)+'">'+opt({Both:'Both',Stratum:'Stratum',Acorn:'Acorn'},c.zone)+'</select></td>'+
  '<td><input type="number" min="0" max="20" data-min value="'+esc(c.min??'')+'" placeholder="'+(Number(S.fillW)?Number(S.fillTo)||'':'')+'" aria-label="Min jobs for '+esc(e)+'"></td>'+
  '<td><input type="number" min="0" max="20" data-max value="'+esc(c.max)+'" placeholder="'+(p?Math.max(S.maxJobs,p.oc[e]||0):S.maxJobs)+'" aria-label="Max jobs for '+esc(e)+'"></td>';
  if(p)h+='<td><label class="tick"><input type="checkbox" data-off'+(isOff?' checked':'')+' aria-label="'+esc(e)+' off on '+esc(dl)+'"></label></td>';
  h+='<td><button class="ebtn" data-edit>Edit'+(nOff?' · '+nOff+' off':'')+'</button></td></tr>';
  return h};
 T.innerHTML='<thead><tr><th>Crew</th><th>Home postcode</th>'+(p?'<th class="n">Jobs</th><th class="n">Driving km</th><th class="n">Cable m</th><th class="n">Last job<br>done</th>':'')+'<th>Staff</th><th>Feed</th><th>Installs</th><th>Work<br>orders</th><th>MEWP</th><th>Sonar</th><th>LV<br>crew</th>'+(SOLO?'<th>1-man<br>crew</th>':'')+'<th>Zone</th><th>Min jobs</th><th>Max jobs</th>'+(p?'<th>Off<br><span style="font-weight:400">'+esc(dl.replace(/^\S+ /,''))+'</span></th>':'')+'<th></th></tr></thead><tbody>'+names.map(tr).join('')+(gone.length?goneRow(gone,cols):'')+'</tbody>';
}
const goneRow=(g,cols)=>'<tr><td colspan="'+cols+'" class="sm mute">Removed: '+g.map(n=>esc(n)+' <button class="ebtn" data-restore="'+esc(n)+'">Restore</button>').join(' ')+'</td></tr>';
function renderZones(){
 const vals=new Set(Object.keys(ZMAP));J.forEach(j=>{if(j.zone&&!/stratum|acorn/i.test(j.zone))vals.add(j.zone)});
 const box=$('#zmap');
 if(!vals.size){box.innerHTML='<span class="sm mute">Load an export to see its zones.</span>';return}
 box.innerHTML=[...vals].sort().map(v=>'<label>'+esc(v)+' <select data-zone="'+esc(v)+'">'+opt({Either:'Not set (any crew)',Stratum:'Stratum',Acorn:'Acorn'},ZMAP[v]||'Either')+'</select></label>').join('');
}
function renderDays(){
 const d=$('#days');d.hidden=DAYS.length<2;
 d.innerHTML=DAYS.map(k=>'<button class="chip" data-day="'+k+'" aria-pressed="'+(k===DAY)+'">'+esc(dayLabel(k))+' · '+J.filter(j=>j.day===k).length+' jobs</button>').join('');
}
function run(refit,now){
 if(!BOOK){renderCrews();renderZones();return}
 saveLocks();
 if(S.planMode==='best'&&!now){$('#busy').hidden=false;clearTimeout(run.t);run.t=setTimeout(()=>requestAnimationFrame(()=>setTimeout(()=>{run(refit,true);$('#busy').hidden=true},0)),20);return}
 ENG=[...new Set([...Object.keys(CR),...J.map(j=>j.eng).filter(Boolean)])].sort((a,b)=>a.localeCompare(b));
 KIT.mewp=Object.values(CR).some(c=>c.mewp&&!c.removed);KIT.lv=Object.values(CR).some(c=>c.lv&&!c.removed);KIT.sonar=Object.values(CR).some(c=>c.sonar&&!c.removed);
 if(DM)DM.fill(NaN);PLANS.clear();RM.clear();PL=plan(DAY);assignColours();
 if(M.sel&&!ENG.includes(M.sel))M.sel=null;
 if(refit)fitDay();
 loadBg();
 renderDays();renderSummary();renderMoves();renderCrews();renderZones();renderLegend();drawMap();renderJob();renderJobsT();if(window.HOME)HOME.update();
 roadFetch();
}
let rrT;const rerun=()=>{clearTimeout(rrT);rrT=setTimeout(()=>run(false),200)};
