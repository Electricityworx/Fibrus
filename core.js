/* Job reallocator: core.js (loaded in order by index.html; all files share one global scope) */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const RG=typeof REGION!=='undefined'?REGION:{};// the site's region (region.js); this file on its own is Northern Ireland
const LSP=RG.ls||'';// sites on the same web address keep their saved data apart with a prefix
const LS={get(k,d){try{const v=localStorage.getItem(LSP+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(LSP+k,JSON.stringify(v))}catch(e){}}};
const DEF={ttOn:true,ttCap:2400,maxJobs:6,minJobs:3,fillTo:4,fillW:40,idleOK:false,moveKm:10,planMode:'fewest',addMin:30,svcMin:45,instMin:90,instMinS:120,instUpTo:100,stepM:100,stepMin:30,speed:55,start:'08:00',finish:'17:30',maxDrive:95,anyZoneUnder:75,ppFirst:true,tv:2,road:1.3,keepLeadIn:true,maxMetres:'',longM:150,longMode:'prefer',directW:2};
const S=Object.assign({},DEF,LS.get('jr.settings',{}));
const ZDEF=RG.zones||{Green:'Acorn',White:'Stratum',Grey:'Stratum'};
const ZMAP=Object.assign({},ZDEF,LS.get('jr.zones.v2',{}));
const newCrew=(name,o={})=>Object.assign({name,type:'Direct',feed:'Both',zone:'Both',strong:false,inst:'Both',svc:true,mewp:false,lv:false,extra:false,even:false,sonar:false,solo:false,maxDrop:'',noDrive:false,fin:'',wot:'Both',min:'',max:'',pc:'',pcErr:false,start:null,off:[],removed:false},o);
function sanitizeCrews(o){const out={};for(const [n,c] of Object.entries(o||{}))if(n&&c&&typeof c==='object')out[n]=newCrew(n,{type:c.type==='Contractor'?'Contractor':'Direct',feed:['Both','OH','UG'].includes(c.feed)?c.feed:'Both',zone:['Both','Stratum','Acorn'].includes(c.zone)?c.zone:'Both',strong:!!c.strong,
 inst:['Both','Full','Internal'].includes(c.inst)?c.inst:(c.int===false?'Full':'Both'),svc:c.svc!==false,mewp:!!c.mewp,lv:!!c.lv,extra:!!(c.extra||c.addon),even:!!c.even,sonar:!!c.sonar,solo:!!c.solo,maxDrop:c.maxDrop===''||c.maxDrop==null?'':Math.max(0,Number(c.maxDrop)||0)||'',noDrive:!!c.noDrive,fin:/^\d{1,2}:\d{2}$/.test(c.fin||'')?c.fin:'',wot:['Both','Main','Add','None'].includes(c.wot)?c.wot:'Both',min:c.min===''||c.min==null?'':Number(c.min)||0,max:c.max===''||c.max==null?'':Number(c.max)||0,pc:String(c.pc||'').slice(0,10),pcErr:!!c.pcErr,
 start:c.start&&c.start.lat!=null&&c.start.lon!=null&&isFinite(c.start.lat)&&isFinite(c.start.lon)?{lat:+c.start.lat,lon:+c.start.lon,label:String(c.start.label||'').slice(0,40),approx:c.start.approx?String(c.start.approx).slice(0,10):undefined}:null,
 color:/^#[0-9a-f]{6}$/i.test(c.color||'')?c.color.toUpperCase():undefined,off:Array.isArray(c.off)?c.off.filter(r=>r&&/^\d{4}-\d\d-\d\d$/.test(r.from)&&/^\d{4}-\d\d-\d\d$/.test(r.to)).map(r=>Object.assign({from:r.from,to:r.to},r.src?{src:String(r.src).slice(0,20)}:{},r.why?{why:String(r.why).slice(0,40)}:{})):[],removed:!!c.removed});return out}
let CR=LS.get('jr.crews.v2',null);
if(!CR){CR={};for(const [n,o] of Object.entries(LS.get('jr.engineers',{}))){const oh=o.oh!==false,ug=o.ug!==false;CR[n]=newCrew(n,{feed:oh&&ug?'Both':oh?'OH':ug?'UG':'Both',int:o.int!==false,max:o.max??'',start:o.start||null})}}
for(const n in CR){const o=CR[n];CR[n]=newCrew(n,Object.assign({inst:o.int===false?'Full':'Both'},o));delete CR[n].int}
const stamp=()=>LS.set('jr.savedAt',new Date().toISOString());
const teamPush=k=>{try{if(window.TEAM&&typeof window.TEAM.changed==='function')window.TEAM.changed(k)}catch(e){}};
const saveCR=()=>{LS.set('jr.crews.v2',CR);stamp();teamPush('crews')},saveS=()=>{LS.set('jr.settings',S);stamp();teamPush('settings')},saveZ=()=>{LS.set('jr.zones.v2',ZMAP);stamp();teamPush('zones')};
if((LS.get('jr.settings',{})||{}).tv!==2){Object.assign(S,{addMin:30,svcMin:45,instMin:90,instMinS:120,instUpTo:100,stepM:100,stepMin:30,speed:55,start:'08:00',finish:'17:30',maxDrive:95,anyZoneUnder:75,ppFirst:true,keepLeadIn:false,tv:2});delete S.dayH;LS.set('jr.settings',S)}
let toastT;
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),2800)}
const title=s=>String(s||'').toLowerCase().replace(/(^|[\s\-'(\/])([a-z])/g,(m,a,b)=>a+b.toUpperCase());
const first=n=>String(n||'').split(' ')[0];
