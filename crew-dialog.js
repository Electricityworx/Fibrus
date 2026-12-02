/* Job reallocator: crew-dialog.js (loaded in order by index.html; all files share one global scope) */
/* ---------- crew dialog ---------- */
const dlg=$('#dlg');let draft=null,dName=null;
const err=m=>{const x=$('#cErr');x.textContent=m||'';x.hidden=!m};
function renderOff(){
 $('#cOff').innerHTML=draft.off.length?draft.off.map((r,i)=>'<li><span>'+esc(fmtD(r.from))+(r.to!==r.from?' to '+esc(fmtD(r.to)):'')+(r.why?' <span class="sm mute">'+esc(r.why)+'</span>':'')+(r.src==='forecast'?' <span class="sm mute">(from the forecast sheet)</span>':'')+'</span><button type="button" class="ebtn" data-ri="'+i+'">Remove</button></li>').join(''):'<li class="sm mute">No time off booked.</li>';
}
function openCrew(name){
 dName=name;draft=JSON.parse(JSON.stringify(name?CR[name]:newCrew('')));
 $('#dlgH').textContent=name?name:'Add a crew';
 $('#cName').value=draft.name;$('#cName').readOnly=!!name;$('#cName').closest('label').hidden=!!name;
 $('#cType').value=draft.type;$('#cFeed').value=draft.feed;$('#cZone').value=draft.zone;$('#cMax').value=draft.max;$('#cMin').value=draft.min??'';
 $('#cMewp').checked=!!draft.mewp;$('#cLv').checked=!!draft.lv;$('#cSonar').checked=!!draft.sonar;$('#cSolo').checked=!!draft.solo;$('#cSoloL').hidden=!SOLO;if(SOLO)$('#cSoloT').textContent='1-man crew (at most '+SOLO.full+' full installs and '+SOLO.int+' internal install'+(SOLO.int===1?'':'s')+' a day)';$('#cMaxDrop').value=draft.maxDrop||'';$('#cFin').value=draft.fin||'';$('#cNoDrive').checked=!!draft.noDrive;$('#cExtra').checked=!!draft.extra;$('#cEven').checked=!!draft.even;$('#cWot').value=wocOf(draft);$('#cInst').value=draft.inst==='None'?'Both':draft.inst||'Both';
 $('#cColor').value=(draft.color||'#8A8F94').toLowerCase();$('#cColor').dataset.orig=$('#cColor').value;
 $('#cStart').value=draft.pc||(draft.start?(draft.start.label==='Map pin'?draft.start.lat+', '+draft.start.lon:draft.start.label||''):'');$('#cStart').dataset.orig=$('#cStart').value;
 const est=PL&&name&&(BASES[PL.day]||{})[name];
 $('#cStartN').textContent=draft.pcErr?'Saved, but its location couldn\'t be found yet. Check the postcode, or use Pick on map.':draft.start&&draft.start.approx?'Placed roughly, from jobs in '+draft.start.approx+'. It will be pinned exactly once the postcode can be looked up.':draft.start?'':(est&&est.est?'Not set. For now the tool guesses near '+est.est+'.':'Not set. A crew with no start and no jobs on the day won\'t be given any.');
 $('#cPick').disabled=!PL;$('#cPick').title=PL?'':'Load an export to use the map';
 const today=PL?isoOf(PL.day):new Date().toISOString().slice(0,10);$('#cFrom').value=today;$('#cTo').value='';
 $('#cDel').hidden=!name;$('#cConf').hidden=true;err('');renderOff();
 dlg.showModal();if(!name)$('#cName').focus();
}
function readDraft(){
 draft.type=$('#cType').value;draft.feed=$('#cFeed').value;draft.zone=$('#cZone').value;
 draft.max=$('#cMax').value===''?'':Math.max(0,+$('#cMax').value);draft.min=$('#cMin').value===''?'':Math.max(0,+$('#cMin').value);draft.mewp=$('#cMewp').checked;draft.lv=$('#cLv').checked;draft.sonar=$('#cSonar').checked;draft.solo=$('#cSolo').checked;draft.maxDrop=$('#cMaxDrop').value===''?'':Math.max(0,+$('#cMaxDrop').value||0)||'';draft.fin=/^\d{1,2}:\d{2}$/.test($('#cFin').value)?$('#cFin').value:'';draft.noDrive=$('#cNoDrive').checked;draft.extra=$('#cExtra').checked;draft.even=$('#cEven').checked;{const m=WOC[$('#cWot').value]||WOC.All;draft.wot=m[0];draft.svc=m[1]}draft.inst=$('#cInst').value;if($('#cColor').value!==$('#cColor').dataset.orig)draft.color=$('#cColor').value.toUpperCase();
}
async function commit(skipStart){
 readDraft();
 let name=dName||$('#cName').value.trim().replace(/\s+/g,' ').replace(/[\u2018\u2019\u02BC\u0060\u00B4]/g,"'");
 if(!name){err('Enter the crew\'s name as it appears in Dynamics.');return false}
 if(!dName){const k=nameKey(name),hit=[...new Set([...J.map(j=>j.eng).filter(Boolean),...Object.keys(CR)])].find(n=>nameKey(n)===k);if(hit)name=hit}
 if(!dName&&CR[name]&&!CR[name].removed){err(name+' is already on the crew list.');return false}
 if(!skipStart){const q=$('#cStart').value.trim();
  if(q!==$('#cStart').dataset.orig){if(q&&!coordRe.test(q)&&!isPC(normPC(q))){err('"'+q+'" doesn\'t look like a full postcode. Try something like BT45 7AB.');return false}Object.assign(draft,await resolveStart(q))}}
 CR[name]=newCrew(name,Object.assign(draft,{name,removed:false}));saveCR();return name;
}
$('#dlgF').addEventListener('submit',async e=>{e.preventDefault();const n=await commit(false);if(!n)return;dlg.close();toast((dName?'Saved '+n:'Added '+n)+(CR[n].extra&&!CR[n].start&&!CR[n].pc?'. Add a home postcode so they can be given jobs.':'')+(CR[n].pcErr?'. The postcode is saved, but its location couldn\'t be found yet.':''));run(false)});
$('#cCancel').onclick=()=>dlg.close();
$('#cWot').onchange=()=>{const m=WOC[$('#cWot').value];if(m&&(m[0]==='Add'||m[0]==='None'))$('#cExtra').checked=true};
$('#cOffAdd').onclick=()=>{let f=$('#cFrom').value,t=$('#cTo').value||f;if(!f){err('Pick the first day off.');return}if(t<f)[f,t]=[t,f];draft.off.push({from:f,to:t});draft.off.sort((a,b)=>a.from.localeCompare(b.from));err('');$('#cTo').value='';renderOff()};
$('#cOff').addEventListener('click',e=>{const b=e.target.closest('[data-ri]');if(!b)return;draft.off.splice(+b.dataset.ri,1);renderOff()});
$('#cPick').onclick=async()=>{const n=await commit(true);if(!n)return;dlg.close();run(false);startPick(n)};
$('#cDel').onclick=()=>{$('#cConfT').textContent='Remove '+dName+' from the crew list? Any jobs they have will be shared out. You can restore them later.';$('#cConf').hidden=false};
$('#cConfN').onclick=()=>{$('#cConf').hidden=true};
$('#cConfY').onclick=()=>{CR[dName].removed=true;saveCR();dlg.close();toast('Removed '+dName);if(M.sel===dName)M.sel=null;run(false)};
$('#bAdd').onclick=()=>openCrew(null);
