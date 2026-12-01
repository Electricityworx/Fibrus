/* Job reallocator: notes.js (loaded in order by index.html; all files share one global scope) */
/* ---------- desk notes ---------- */
let NOTES=LS.get('jr.notes',{});
const hashS=t=>{let h=0;for(let i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))|0;return(h>>>0).toString(36)};
const noteKey=j=>j.wo+'|'+hashS((j.note||'').toLowerCase());
const noteDone=j=>!!((j.note||longDrop(j))&&NOTES[noteKey(j)]);
const NCOL={blk:'#F8CBD0',tm:'#F8CBAD',mewp:'#D9D2E9',long:'#FFF2B3',other:'#DDEBF7'};
const longDrop=j=>!isLead(j)&&!isSvc(j)&&(+j.len||0)>250;
function noteTodos(j){
 const n=j.note||'',t=[];
 if(/\b(blockage|blocked|TRR|ECD)\b/i.test(n))t.push(['Blockage / TRR','Check the blockage, TRR or ECD date is cleared before the crew goes.','blk']);
 if(/\bTM\b|traffic\s*man/i.test(n))t.push(['Traffic management','Confirm traffic management is booked and on site for this day.','tm']);
 if(/\bMEWP\b|\bheight\b/i.test(n))t.push(['MEWP / height','Make sure a MEWP is booked and the crew going has it.','mewp']);
 if(longDrop(j))t.push(['Over 250 m','Long drop of '+Math.round(j.len)+' m. Check the crew has the time and cable for it.','long']);
 if(/\bsonar\b/i.test(n))t.push(['Sonar','This should go to the sonar crew.','other']);
 if(/\bLV\s*crew/i.test(n))t.push(['LV crew','Make sure an LV crew is booked for it.','other']);
 if(/re-?schedul/i.test(n))t.push(['Reschedule','The note mentions rescheduling. Check this is already the new date. If it isn\'t, reschedule it in Dynamics.','other']);
 const f=n.match(/re-?assign(?:ed)?\s+to\s+([A-Za-z][A-Za-z' .-]*[A-Za-z0-9])/i);if(f){const who=forceTo(j);t.push(['Reassign',who&&!avail(who,j.day)?who+' is booked off that day, so the tool hasn\'t given it to them. Check who should do it.':'Check it ends up with '+(who||f[1].trim())+' in Dynamics after you import.'])}
 if(/\b(am|pm)\b\s*(appointment|appt)/i.test(n))t.push(['Appointment','Check the crew knows the appointment time.','other']);
 if(/\b(before|after|from|until|not\s+start(ed)?\s+before)\s+\d{1,2}([:.]\d{2})?\s*(am|pm)?\b/i.test(n))t.push(['Time','The note gives a time. Check the crew can keep to it.','other']);
 if(!t.length)t.push(['Other desk note','Read the note and sort anything it needs.','other']);
 return t;
}
const noteJobs=()=>J.filter(j=>j.note||longDrop(j));
function renderNotesBan(){
 const b=$('#noteBan');if(!BOOK){b.hidden=true;return}
 const all=noteJobs(),left=all.filter(j=>!noteDone(j));
 if(!all.length){b.hidden=true;return}
 b.hidden=false;b.classList.toggle('todo',left.length>0);
 $('#noteBanT').textContent=left.length?left.length+' of '+all.length+' desk notes still to sort.':'All '+all.length+' desk notes are ticked as sorted.';
}
function renderNotes(){
 const all=noteJobs(),multi=DAYS.length>1;
 const crewOf=j=>{const p=PL&&PL.day===j.day?PL:null;return p?(p.cur[j.i]||'Unassigned'):(j.eng||'Unassigned')};
 $('#nList').innerHTML=all.map(j=>{const td=noteTodos(j),done=noteDone(j);
  const fc=['blk','tm','mewp','long','other'].find(k=>td.some(x=>x[2]===k))||'other';
  return '<li class="'+(done?'done':'')+'" style="border-left:6px solid '+NCOL[fc]+'"><input type="checkbox" data-nk="'+esc(noteKey(j))+'"'+(done?' checked':'')+' aria-label="'+esc(j.wo)+' sorted"><div><b>'+esc(j.wo)+'</b> · '+esc(j.town)+', '+esc(j.street)+(multi?' · '+esc(dayLabel(j.day)):'')+' · '+esc(crewOf(j))+
   (j.note?'<div class="nt">'+esc(j.note)+'</div>':'')+td.map(([k,x,cl])=>'<div><span class="tag" style="margin:0 6px 0 0;color:#1a1a1a;border-color:transparent;background:'+(NCOL[cl]||NCOL.other)+'">'+esc(k)+'</span><span class="todo">'+esc(x)+'</span></div>').join('')+'</div></li>'}).join('');
 const left=all.filter(j=>!noteDone(j)).length;$('#nCount').textContent=left?left+' still to sort':'All sorted';
}
function openNotes(){renderNotes();$('#ndlg').showModal();const f=$('#nList input:not(:checked)')||$('#ndlgF .btn.pri');f.focus({preventScroll:true})}
$('#nList').addEventListener('change',e=>{const c=e.target.closest('[data-nk]');if(!c)return;
 if(c.checked)NOTES[c.dataset.nk]=new Date().toISOString();else delete NOTES[c.dataset.nk];
 const ks=Object.keys(NOTES);if(ks.length>3000)for(const k of ks.slice(0,ks.length-3000))delete NOTES[k];
 LS.set('jr.notes',NOTES);teamPush('notes');if(window.HOME)HOME.update();c.closest('li').classList.toggle('done',c.checked);
 const left=noteJobs().filter(j=>!noteDone(j)).length;$('#nCount').textContent=left?left+' still to sort':'All sorted';renderNotesBan()});
$('#ndlgF').addEventListener('submit',()=>{renderNotesBan();if(PL)renderMoves()});
$('#bNotes').onclick=openNotes;
$('#gateR').onclick=()=>{$('#gate').hidden=true;openNotes()};
$('#gateN').onclick=()=>{$('#gate').hidden=true};
$('#gateY').onclick=()=>{$('#bX').click()};
const nameKey=n=>String(n).toLowerCase().replace(/[\u2018\u2019\u02BC\u0060\u00B4']/g,"'").replace(/\s+/g,' ').trim();
