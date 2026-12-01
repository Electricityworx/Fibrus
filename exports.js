/* Job reallocator: exports.js (loaded in order by index.html; all files share one global scope) */
/* ---------- exports ---------- */
let DL=null,inArtifact=false;
if(window.claude&&typeof window.claude.use==='function'){inArtifact=true;
 window.claude.use('downloads').then(ns=>{DL=ns;if(!ns){['#bX','#bCsv','#bBack'].forEach(s=>$(s).disabled=true);const n=$('#dlNote');n.hidden=false;n.textContent='Downloads aren\'t available in this view. Open the saved .html file on your computer to get the file for Dynamics.'}}).catch(()=>{});
}
async function save(name,blob){
 if(inArtifact){if(!DL){toast('Downloads aren\'t available here.');return}
  try{await DL.save({filename:name,data:blob});toast('Saved '+name)}catch(e){if(e&&e.code!=='declined')toast('Couldn\'t save the file ('+(e&&e.code||'error')+').')}return}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();
 setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);toast('Saved '+name);
}
function allChanges(){const out=[];for(const d of DAYS){const p=plan(d);for(const m of p.moves)for(const i of m.grp)out.push({i,day:d,from:p.orig[i],to:p.cur[i],save:m.save,swap:m.grp.length>1,why:m.why})}return out}
$('#bX').onclick=async()=>{
 const ch=allChanges();if(!ch.length){toast('There are no moves to save.');return}
 const left=noteJobs().filter(j=>!noteDone(j)).length;
 if(left&&$('#gate').hidden){$('#gateT').textContent=left+' desk note'+(left>1?'s aren\'t':' isn\'t')+' ticked as sorted yet.';$('#gate').hidden=false;return}
 $('#gate').hidden=true;
 let raw=BOOK.raw;for(const c of ch)raw=setCell(raw,BOOK.engCol+J[c.i].row,c.to);
 const data=new TextEncoder().encode(raw);
 const entries=BOOK.entries.map(e=>e.name===BOOK.path?{...e,flags:0,method:0,crc:crc32(data),csize:data.length,usize:data.length,data}:e);
 await save(FILE.replace(/\.xlsx$/i,'')+' - reallocated.xlsx',writeZip(entries));if(window.HOME)HOME.downloaded();
};
function movesText(){
 const ch=allChanges();if(!ch.length)return'';
 let t='';for(const d of DAYS){const c=ch.filter(x=>x.day===d);if(!c.length)continue;t+=(t?'\n':'')+'Job moves for '+dayLabel(d)+', grouped by the crew taking them\n';
  const to=[...new Set(c.map(x=>x.to))].sort((a,b)=>a.localeCompare(b));
  for(const n of to){const l=c.filter(x=>x.to===n);t+='\n'+n+' ('+l.length+')\n';
   for(const x of l){const j=J[x.i];t+='  '+j.wo+' '+j.town+', '+j.street+' (from '+(x.from||'unassigned')+')'+(failed(j)?' (failed before)':'')+'\n'}}}
 return t;
}
$('#bCopy').onclick=async()=>{
 const t=movesText();if(!t){toast('There are no moves to copy.');return}
 try{await navigator.clipboard.writeText(t);toast('Copied the list of moves')}
 catch(e){const ta=document.createElement('textarea');ta.value=t;ta.style.position='fixed';ta.style.opacity='0';document.body.append(ta);ta.select();
  try{document.execCommand('copy');toast('Copied the list of moves')}catch(_){toast('Couldn\'t copy here.')}ta.remove()}
};
$('#bCsv').onclick=()=>{
 const ch=allChanges();if(!ch.length){toast('There are no moves to save.');return}
 const q=v=>'"'+String(v).replace(/"/g,'""')+'"';
 const rows=[['Date','Work order','Town','Street','From','To','Reason','Saves km (approx road)','Failed before']].concat(ch.map(x=>{const j=J[x.i];return[dayLabel(x.day),j.wo,j.town,j.street,x.from||'Unassigned',x.to,x.why?x.why.t:(x.swap?'Swap':''),R(x.save),failed(j)?failText(j):'']}));
 save(FILE.replace(/\.xlsx$/i,'')+' - moves.csv',new Blob([rows.map(r=>r.map(q).join(',')).join('\r\n')],{type:'text/csv'}));
};
$('#bBack').onclick=()=>save('crew list backup.json',new Blob([JSON.stringify({app:'job-reallocator',version:2,saved:new Date().toISOString(),crews:CR,settings:S,zones:ZMAP},null,1)],{type:'application/json'}));
$('#bLoadB').onclick=()=>$('#impF').click();
$('#impF').addEventListener('change',async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 try{const d=JSON.parse(await f.text());if(!d||d.app!=='job-reallocator'||typeof d.crews!=='object')throw 0;
  CR=sanitizeCrews(d.crews);
  if(d.settings&&typeof d.settings==='object')for(const k of Object.keys(DEF))if(k in d.settings)S[k]=d.settings[k];
  if(d.zones&&typeof d.zones==='object')for(const [k,v] of Object.entries(d.zones))if(['Either','Stratum','Acorn'].includes(v))ZMAP[k]=v;
  saveCR();saveS();saveZ();
  for(const [id,k] of [['#sFill','fillTo'],['#sFillW','fillW'],['#sMax','maxJobs'],['#sMin','minJobs'],['#sMove','moveKm'],['#sRoad','road'],['#sMetres','maxMetres'],['#sDirect','directW'],['#sAddMin','addMin'],['#sSvcMin','svcMin'],['#sUpTo','instUpTo'],['#sInstMin','instMin'],['#sStepMin','stepMin'],['#sStepM','stepM'],['#sSpeed','speed'],['#sInstMinS','instMinS'],['#sStart','start'],['#sFinish','finish'],['#sMaxDrive','maxDrive'],['#sAnyZ','anyZoneUnder']])$(id).value=S[k];$('#sLead').checked=!!S.keepLeadIn;$('#sPP').checked=!!S.ppFirst;$('#sIdle').checked=!!S.idleOK;
  toast('Loaded '+Object.keys(CR).length+' crews from the backup');run(false);
 }catch(x){toast('That isn\'t a crew list backup from this tool.')}
});
