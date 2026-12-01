/* Job reallocator: main.js (loaded in order by index.html; all files share one global scope) */
/* ---------- load ---------- */
async function load(f){
 $('#dropT').textContent='Reading '+f.name+'…';$('#dropS').textContent='';
 try{
  const book=await loadXlsx(await f.arrayBuffer());const {jobs,engCol,engHead}=parse(book);
  BOOK={...book,engCol};
  // The engineer's name from their user record can't be imported back into Dynamics: say so before they plan.
  {const n=$('#dlNote');if(/\(user\)\s*$/i.test(engHead)){n.hidden=false;n.textContent='This export\'s engineer column ("'+engHead+'") comes from each engineer\'s user record, so Dynamics won\'t take changes to it on import. To download changes for Dynamics, add the Assigned Engineer column to the view and export again. Until then, use "Copy the list of moves".'}else if(/engineer column/.test(n.textContent))n.hidden=true}FILE=f.name;J=jobs;N=J.length;kept.clear();MAN.clear();JB=null;
  DM=new Float64Array(N*N).fill(NaN);
  const names=[...new Set(J.map(j=>j.eng).filter(Boolean))];let added=0;
  for(const n of names)if(!CR[n]){CR[n]=newCrew(n);added++}saveCR();
  J.forEach(j=>{if(j.zone&&!/stratum|acorn/i.test(j.zone)&&!(j.zone in ZMAP))ZMAP[j.zone]='Either'});saveZ();
  DAYS=[...new Set(J.map(j=>j.day))].sort((a,b)=>a-b);
  // open on the next day after today (or today), not an old booking still sitting in the export
  {const n=new Date(),td=Math.round((Date.UTC(n.getFullYear(),n.getMonth(),n.getDate())-Date.UTC(1899,11,30))/864e5);DAY=DAYS.find(d=>d>td)??DAYS.find(d=>d>=td)??DAYS[DAYS.length-1]}M.sel=null;M.hi=null;flagJobs();storeBooked();renderTrends();
  $('#out').hidden=false;
  const noXY=J.filter(j=>!j.hasXY).length,gone=names.filter(n=>CR[n].removed);
  $('#dropT').textContent=f.name;const nSvc=J.filter(isSvc).length;$('#dropS').textContent=J.length+' jobs'+(nSvc?' ('+nSvc+' service call'+(nSvc>1?'s':'')+')':'')+', '+names.length+' crews'+(added?' ('+added+' new, added to your crew list)':'')+(gone.length?' · '+gone.join(', ')+' removed from the list, so their jobs are shared out':'')+(noXY?' · '+noXY+' without a location (left as they are)':'')+'.';
  cachePCs();RETRY=false;
  $('#gate').hidden=true;
  requestAnimationFrame(()=>setTimeout(()=>{run(true);renderNotesBan();$('.sum').scrollIntoView({behavior:'smooth',block:'start'});resolvePending();if(noteJobs().some(j=>!noteDone(j)))openNotes()},20));
 }catch(err){$('#dropT').innerHTML='<span class="err">'+esc(err.message||'Couldn\'t read that file.')+'</span>';$('#dropS').textContent='Drop the Dynamics export (.xlsx) to try again.'}
}
const drop=$('#drop');
$('#file').addEventListener('change',e=>{const f=e.target.files[0];if(f)load(f);e.target.value=''});
drop.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('#file').click()}});
['dragenter','dragover'].forEach(t=>drop.addEventListener(t,e=>{e.preventDefault();drop.classList.add('on')}));
['dragleave','drop'].forEach(t=>drop.addEventListener(t,e=>{e.preventDefault();drop.classList.remove('on')}));
drop.addEventListener('drop',e=>{const f=e.dataTransfer.files[0];if(f)load(f)});
window.addEventListener('dragover',e=>e.preventDefault());window.addEventListener('drop',e=>{e.preventDefault();const f=e.dataTransfer&&e.dataTransfer.files[0];if(f&&!drop.contains(e.target)&&!(f.name||'').endsWith('.json'))load(f)});
renderTrends();
run(false);
setTimeout(resolvePending,800);
/* ---------- team sharing hooks (used by js/team.js) ---------- */
const LOCAL_ONLY=['ttOn','ttCap','planMode','tv'];
window.APP={
 crews:()=>CR,
 settings:()=>{const o={};for(const k of Object.keys(DEF))if(!LOCAL_ONLY.includes(k)&&k in S)o[k]=S[k];return o},
 zones:()=>Object.assign({},ZMAP),
 notes:()=>Object.assign({},NOTES),
 setCrews(o){CR=sanitizeCrews(o||{});LS.set('jr.crews.v2',CR)},
 setSettings(o){for(const k of Object.keys(DEF))if(!LOCAL_ONLY.includes(k)&&o&&k in o)S[k]=o[k];LS.set('jr.settings',S);fillRules()},
 setZones(o){for(const k of Object.keys(ZMAP))delete ZMAP[k];Object.assign(ZMAP,ZDEF);for(const [k,v] of Object.entries(o||{}))if(['Either','Stratum','Acorn'].includes(v))ZMAP[k]=v;LS.set('jr.zones.v2',ZMAP)},
 setNotes(o){NOTES=Object.assign({},o||{});LS.set('jr.notes',NOTES);renderNotesBan();if($('#ndlg').open)renderNotes()},
 refresh(){if(BOOK)rerun();else{renderCrews();renderZones()}},
 toast
};
window.dispatchEvent(new Event('app-ready'));
