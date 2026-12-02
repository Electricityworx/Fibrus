/* Job reallocator: map.js (loaded in order by index.html; all files share one global scope) */
/* ---------- map ---------- */
const VW=LS.get('jr.view',{});
const M={z:8,cx:0,cy:0,w:0,h:0,sel:null,hi:null,pick:null,mode:VW.mode==='crews'?'crews':'moves',runs:VW.runs==='old'?'old':'new',
 hideC:new Set(Array.isArray(VW.hideC)?VW.hideC.filter(x=>typeof x==='string'):[]),hideT:new Set(Array.isArray(VW.hideT)?VW.hideT.filter(x=>['main','add','svc'].includes(x)):[])};
const saveVW=()=>LS.set('jr.view',{mode:M.mode,runs:M.runs,hideC:[...M.hideC],hideT:[...M.hideT]});
const typeOf=j=>isSvc(j)?'svc':isAdd(j)?'add':'main';
const asgNow=()=>M.runs==='old'?PL.orig:PL.cur,setsNow=()=>M.runs==='old'?PL.origSets:PL.sets;
const jobVis=(i,asg)=>{const a=(asg||asgNow())[i]||'';return J[i].hasXY&&!M.hideT.has(typeOf(J[i]))&&(!M.hideC.has(a)||(!!a&&a===M.sel))};
const crewVis=(e,sets)=>{if(e===M.sel)return true;if(M.hideC.has(e))return false;if(!M.hideT.size)return true;return((sets||setsNow()).get(e)||[]).some(i=>!M.hideT.has(typeOf(J[i])))};
const PAL=['#F3C300','#875692','#F38400','#A1CAF1','#BE0032','#C2B280','#848482','#008856','#E68FAC','#0067A5','#F99379','#604E97','#F6A600','#B3446C','#DCD300','#882D17','#8DB600','#654522','#E25822','#2B3D26','#FE00FA','#1CFFCE','#3283FE','#5A5156'];
function lab(hex){const[r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 const f=t=>t>.008856?Math.cbrt(t):7.787*t+16/116,x=f((r*.4124+g*.3576+b*.1805)/.95047),y=f(r*.2126+g*.7152+b*.0722),z=f((r*.0193+g*.1192+b*.9505)/1.08883);
 return[116*y-16,500*(x-y),200*(y-z)]}
const dE=(a,b)=>{const p=lab(a),q=lab(b);return Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])};
const colOf=e=>(e&&CR[e]&&CR[e].color)||'#8A8F94';
function assignColours(){
 const act=ENG.filter(e=>CR[e]&&!CR[e].removed),need=act.filter(e=>!CR[e].color);if(!need.length)return;
 const base=(PL&&BASES[PL.day])||{};
 for(const e of need){
  const used=new Set(Object.values(CR).filter(c=>c.color&&!c.removed).map(c=>c.color.toUpperCase()));
  let cands=PAL.filter(c=>!used.has(c));if(!cands.length)cands=PAL.slice();
  const pe=base[e],nb=pe?act.filter(o=>o!==e&&CR[o].color&&base[o]).map(o=>({c:CR[o].color,d:hav(pe.lat,pe.lon,base[o].lat,base[o].lon)})).sort((a,b)=>a.d-b.d).slice(0,5):[];
  let best=cands[0],bs=-1;
  if(nb.length)for(const c of cands){const sc=Math.min(...nb.map(n=>dE(c,n.c)/Math.max(1,n.d/15)));if(sc>bs){bs=sc;best=c}}
  CR[e].color=best;
 }
 saveCR();
}
const mapEl=$('#map'),tilesEl=$('#tiles'),ov=$('#ov'),tip=$('#tip');
const proj=(lat,lon,z)=>{const s=256*2**z,r=Math.sin(lat*Math.PI/180);return[(lon+180)/360*s,(0.5-Math.log((1+r)/(1-r))/(4*Math.PI))*s]};
const unproj=(x,y,z)=>{const s=256*2**z,n=Math.PI-2*Math.PI*y/s;return[180/Math.PI*Math.atan(Math.sinh(n)),x/s*360-180]};
const scr=(lat,lon)=>{const[x,y]=proj(lat,lon,M.z);return[x-M.cx+M.w/2,y-M.cy+M.h/2]};
function measure(){M.w=mapEl.clientWidth;M.h=mapEl.clientHeight}
function fit(pts){
 measure();if(!pts.length)return;
 let z=14;for(;z>5;z--){const ps=pts.map(p=>proj(p[0],p[1],z)),xs=ps.map(p=>p[0]),ys=ps.map(p=>p[1]);
  if(Math.max(...xs)-Math.min(...xs)<M.w-70&&Math.max(...ys)-Math.min(...ys)<M.h-70){M.z=z;M.cx=(Math.max(...xs)+Math.min(...xs))/2;M.cy=(Math.max(...ys)+Math.min(...ys))/2;return}}
 M.z=5;const p=proj(pts[0][0],pts[0][1],5);M.cx=p[0];M.cy=p[1];
}
function zoomAt(px,py,dz){
 const nz=Math.min(17,Math.max(5,M.z+dz));if(nz===M.z)return;
 const f=2**(nz-M.z),wx=M.cx-M.w/2+px,wy=M.cy-M.h/2+py;
 M.cx=wx*f-px+M.w/2;M.cy=wy*f-py+M.h/2;M.z=nz;drawMap();
}
let BG=null,BGOK=false,BGTRY=false;
function bgSync(){if(!BG)return;try{const[lat,lon]=unproj(M.cx,M.cy,M.z);BG.jumpTo({center:[lon,lat],zoom:M.z-1})}catch(e){}}
function bgFail(){if(BG){try{BG.remove()}catch(e){}}BG=null;BGOK=false;$('#attr').hidden=true;$('#mapNote').hidden=!PL;drawMap()}
function loadBg(){
 if(BGTRY)return;BGTRY=true;
 const V='4.7.1',l=document.createElement('link');l.rel='stylesheet';l.href='https://unpkg.com/maplibre-gl@'+V+'/dist/maplibre-gl.css';document.head.append(l);
 const sc=document.createElement('script');sc.src='https://unpkg.com/maplibre-gl@'+V+'/dist/maplibre-gl.js';
 sc.onerror=bgFail;
 sc.onload=()=>{try{
  if(!window.maplibregl)throw 0;measure();const[lat,lon]=unproj(M.cx,M.cy,M.z);
  BG=new maplibregl.Map({container:'bgmap',style:'https://tiles.openfreemap.org/styles/positron',interactive:false,attributionControl:false,center:[lon,lat],zoom:M.z-1,fadeDuration:0});
  const to=setTimeout(()=>{if(!BGOK)bgFail()},15000);
  BG.on('load',()=>{clearTimeout(to);BGOK=true;$('#mapNote').hidden=true;$('#attr').hidden=false;bgSync();drawMap()});
  BG.on('error',()=>{if(!BGOK){clearTimeout(to);bgFail()}});
 }catch(e){bgFail()}};
 document.head.append(sc);
}
const TOWNS=RG.towns||[['Belfast',54.597,-5.930,1],['Derry',54.997,-7.309,1],['Newry',54.176,-6.338,1],['Armagh',54.348,-6.654,1],['Enniskillen',54.344,-7.632,1],['Omagh',54.600,-7.300,1,'nohome'],['Coleraine',55.133,-6.669,1],['Ballymena',54.864,-6.278,1],['Dungannon',54.503,-6.767,1],
 ['Portadown',54.423,-6.444,2],['Lisburn',54.516,-6.058,2],['Bangor',54.660,-5.668,2],['Newtownards',54.592,-5.692,2],['Downpatrick',54.328,-5.716,2],['Cookstown',54.643,-6.746,2],['Magherafelt',54.756,-6.608,2],['Strabane',54.827,-7.463,2],['Larne',54.858,-5.823,2],['Ballymoney',55.071,-6.508,2],['Antrim',54.716,-6.217,2],['Banbridge',54.349,-6.270,2],['Newcastle',54.217,-5.888,2],['Kilkeel',54.061,-5.998,2],['Limavady',55.052,-6.950,2],['Ballycastle',55.205,-6.242,2],['Carrickfergus',54.716,-5.806,2],['Dundalk',54.002,-6.405,2],['Letterkenny',54.950,-7.734,2],['Monaghan',54.249,-6.968,2],
 ['Lurgan',54.461,-6.335,3],['Portrush',55.205,-6.652,3],['Irvinestown',54.473,-7.632,3],['Crossmaglen',54.075,-6.609,3],['Warrenpoint',54.100,-6.250,3],['Maghera',54.844,-6.672,3,'home'],['Swatragh',54.908,-6.662,3,'home'],['Loughmacrory',54.626,-7.109,3,'home'],['Ballyclare',54.751,-6.000,3],['Holywood',54.638,-5.840,3],['Comber',54.549,-5.745,3],['Lisnaskea',54.250,-7.443,3],['Castlederg',54.708,-7.596,3],['Dromore',54.415,-6.149,3]];
function townLabels(){
 const lim=M.z<8?1:M.z<9?2:3;let s='';
 for(const [n,lat,lon,r] of TOWNS){if(r>lim)continue;const[x,y]=scr(lat,lon);if(x<-60||y<-20||x>M.w+60||y>M.h+20)continue;
  s+='<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="2" fill="var(--mute)"/><text class="tl'+(r===1?' b':'')+'" x="'+(x+5).toFixed(1)+'" y="'+(y-4).toFixed(1)+'">'+n+'</text>'}
 return s;
}
function drawMap(){
 if(!PL)return;measure();bgSync();
 ov.setAttribute('viewBox','0 0 '+M.w+' '+M.h);
 const P=(la,lo)=>scr(la,lo).map(v=>v.toFixed(1)).join(',');
 const chain=ll=>{const out=[];for(let x=0;x<ll.length;x++){if(x){const a=ll[x-1],b=ll[x];for(const q of viaLL(a[0],a[1],b[0],b[1]))out.push(P(q[0],q[1]))}out.push(P(ll[x][0],ll[x][1]))}return out.join(' ')};
 const pts=o=>chain(o.map(i=>[J[i].lat,J[i].lon]));
 const withStart=(e,o)=>{const st=(BASES[PL.day]||{})[e];if(!st||!o.length)return pts(o);const ll=o.map(i=>[J[i].lat,J[i].lon]);return chain([[st.lat,st.lon],...ll,[st.lat,st.lon]])};
 const old=M.runs==='old',sets=old?PL.origSets:PL.sets,asg=old?PL.orig:PL.cur,col=M.mode==='crews',sel=M.sel;
 let s=BGOK?'':townLabels();
 for(const e of ENG){if(e===sel||!crewVis(e,sets))continue;const o=rt(PL,e,sets.get(e)||[]).order;if(o.length<2)continue;const p=pts(o);
  if(col){const op=sel?.15:1;s+='<polyline points="'+p+'" fill="none" stroke="var(--halo)" stroke-width="4.5" stroke-opacity="'+(.22*op)+'" stroke-linejoin="round"/><polyline points="'+p+'" fill="none" stroke="'+colOf(e)+'" stroke-width="2.5" stroke-opacity="'+(.9*op)+'" stroke-linejoin="round"'+(old?' stroke-dasharray="7 4"':'')+'/>'}
  else s+='<polyline points="'+p+'" fill="none" stroke="var(--route)" stroke-width="1.5" stroke-opacity="'+(sel?.3:.5)+'" stroke-linejoin="round"'+(old?' stroke-dasharray="5 4"':'')+'/>';
 }
 if(sel){const c=col?colOf(sel):'var(--red)';
  const ob=rt(PL,sel,PL.origSets.get(sel)||[]).order,oa=rt(PL,sel,PL.sets.get(sel)||[]).order;
  const runPts=(e,o)=>{const st=(BASES[PL.day]||{})[e],ll=o.map(i=>[J[i].lat,J[i].lon]);if(!ll.length)return'';const w=st?[[st.lat,st.lon],...ll,[st.lat,st.lon]]:ll;const g=roadGeo(w);return g?g.map(q=>P(q[0],q[1])).join(' '):chain(w)};
  if(ob.length)s+='<polyline points="'+runPts(sel,ob)+'" fill="none" stroke="'+(col?c:'var(--route)')+'" stroke-width="2.5" stroke-dasharray="6 5" stroke-linejoin="round"/>';
  if(oa.length){const q=runPts(sel,oa);s+='<polyline points="'+q+'" fill="none" stroke="var(--bg)" stroke-width="6.5" stroke-linejoin="round"/><polyline points="'+q+'" fill="none" stroke="'+c+'" stroke-width="3.5" stroke-linejoin="round"/>'}
 }
 for(const e of ENG){const st=CR[e]&&!CR[e].removed&&CR[e].start;if(!st||!crewVis(e,sets))continue;const[x,y]=scr(st.lat,st.lon),on=e===sel;
  if(col&&sel&&!on)continue;
  s+='<rect x="'+(x-5).toFixed(1)+'" y="'+(y-5).toFixed(1)+'" width="10" height="10" rx="2" fill="'+(col?colOf(e):on?'var(--red)':'var(--bg)')+'" stroke="'+(col?'var(--halo)':on?'var(--bg)':'var(--route)')+'" stroke-width="'+(col?1.5:2)+'"/>'}
 for(const i of PL.ids){const j=J[i];if(!jobVis(i,asg))continue;const[x,y]=scr(j.lat,j.lon),a=asg[i],mine=sel&&a===sel,h=M.hi&&M.hi.includes(i),mv=PL.cur[i]!==PL.orig[i];
  if(mv)s+='<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="'+(h?12:9)+'" fill="none" stroke="'+(col?'var(--ink)':'var(--red)')+'" stroke-width="'+(h?3.5:col?2:2.5)+'"/>';
  if(col){const op=sel&&PL.orig[i]!==sel&&PL.cur[i]!==sel?.25:1;
   s+=dot(x,y,mine?6.5:5.5,failed(j),'fill="'+colOf(a)+'" fill-opacity="'+op+'" stroke="var(--halo)" stroke-opacity="'+op+'" stroke-width="1.2"',isSvc(j))}
  else s+=dot(x,y,mine?6:4.5,failed(j),'fill="'+(mine?'var(--red)':'var(--ink)')+'" stroke="var(--bg)" stroke-width="1.5"',isSvc(j))}
 ov.innerHTML=s;renderFInfo();placeJob();
}
const dot=(x,y,r,tri,at,dia)=>!tri&&dia?'<path d="M'+x.toFixed(1)+' '+(y-r*1.4).toFixed(1)+'L'+(x+r*1.4).toFixed(1)+' '+y.toFixed(1)+'L'+x.toFixed(1)+' '+(y+r*1.4).toFixed(1)+'L'+(x-r*1.4).toFixed(1)+' '+y.toFixed(1)+'Z" '+at+' stroke-linejoin="round"/>':tri?'<path d="M'+x.toFixed(1)+' '+(y-r*1.45).toFixed(1)+'L'+(x+r*1.3).toFixed(1)+' '+(y+r*.9).toFixed(1)+'L'+(x-r*1.3).toFixed(1)+' '+(y+r*.9).toFixed(1)+'Z" '+at+' stroke-linejoin="round"/>':'<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="'+r+'" '+at+'/>';
function nearest(px,py,r){let b=null,bd=r*r;const asg=asgNow();for(const i of PL.ids){const j=J[i];if(!jobVis(i,asg))continue;const[x,y]=scr(j.lat,j.lon),d=(x-px)**2+(y-py)**2;if(d<bd){bd=d;b=i}}return b}
function showTip(i,px,py){
 if(i==null){tip.hidden=true;return}
 const j=J[i],a=PL.orig[i]||'Unassigned',b=PL.cur[i]||'Unassigned',z=zoneOf(j);
 const sw=n=>M.mode==='crews'?'<span class="sw" style="background:'+colOf(n==='Unassigned'?'':n)+'"></span>':'';
 tip.innerHTML='<b>'+esc(j.wo)+'</b><br>'+esc((j.num?j.num+' ':'')+j.street)+', '+esc(j.town)+'<br>'+(a===b?sw(a)+esc(a):sw(a)+esc(a)+' → '+sw(b)+'<b>'+esc(b)+'</b>')+'<br>'+esc([j.feed,j.len?Math.round(j.len)+' m':'',z!=='Either'?z:j.zone,kindOf(j)].filter(Boolean).join(' · '))+(failed(j)?'<br><b>Failed before:</b> '+esc(failText(j)):'')+(j.note?'<br><i>Desk note: '+esc(j.note.slice(0,140))+'</i>':'');
 tip.hidden=false;const tw=tip.offsetWidth,th=tip.offsetHeight;
 tip.style.left=Math.min(M.w-tw-6,Math.max(6,px+14))+'px';tip.style.top=(py-th-12<6?py+16:py-th-12)+'px';
}
{
 const P=new Map();let drag=null,pinch=null;
 const pos=e=>{const r=mapEl.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};
 const dist=()=>{const v=[...P.values()];return Math.hypot(v[0][0]-v[1][0],v[0][1]-v[1][1])};
 mapEl.addEventListener('pointerdown',e=>{if(e.target.closest('button,a,#jobBox'))return;mapEl.setPointerCapture(e.pointerId);P.set(e.pointerId,[e.clientX,e.clientY]);
  if(P.size===1)drag={x:e.clientX,y:e.clientY,cx:M.cx,cy:M.cy,moved:false};else if(P.size===2){pinch={d:dist()};drag=null}});
 mapEl.addEventListener('pointermove',e=>{
  if(P.has(e.pointerId))P.set(e.pointerId,[e.clientX,e.clientY]);
  if(pinch&&P.size===2){const r=dist()/pinch.d;if(r>1.5||r<.67){const v=[...P.values()],b=mapEl.getBoundingClientRect();zoomAt((v[0][0]+v[1][0])/2-b.left,(v[0][1]+v[1][1])/2-b.top,r>1?1:-1);pinch.d=dist()}return}
  if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4){drag.moved=true;mapEl.classList.add('drag');tip.hidden=true}
   if(drag.moved){M.cx=drag.cx-dx;M.cy=drag.cy-dy;drawMap()}return}
  if(e.target.closest('#jobBox')){tip.hidden=true;return}
  if(e.pointerType==='mouse'&&PL&&!M.pick){const[px,py]=pos(e);showTip(nearest(px,py,10),px,py)}});
 const up=e=>{
  const d=drag;P.delete(e.pointerId);if(P.size<2)pinch=null;mapEl.classList.remove('drag');
  if(d&&!d.moved&&e.type==='pointerup'&&PL){const[px,py]=pos(e);
   if(M.pick){const[lat,lon]=unproj(M.cx-M.w/2+px,M.cy-M.h/2+py,M.z);const who=M.pick;endPick();setStart(who,{lat:+lat.toFixed(5),lon:+lon.toFixed(5),label:'Map pin'});return}
   const i=nearest(px,py,16);if(i!=null){tip.hidden=true;JB=i;select(PL.cur[i]||null,[i]);renderJob()}else{showTip(i,px,py);if(JB!=null){JB=null;renderJob()}}}
  drag=null};
 mapEl.addEventListener('pointerup',up);mapEl.addEventListener('pointercancel',up);
 mapEl.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')tip.hidden=true});
 let wt=0;mapEl.addEventListener('wheel',e=>{if(e.target.closest('#jobBox'))return;e.preventDefault();const now=Date.now();if(now-wt<180)return;wt=now;const[px,py]=pos(e);zoomAt(px,py,e.deltaY<0?1:-1)},{passive:false});
 $('#zIn').onclick=()=>zoomAt(M.w/2,M.h/2,1);$('#zOut').onclick=()=>zoomAt(M.w/2,M.h/2,-1);
 $('#zFit').onclick=()=>{fitDay(true);drawMap()};
 $('#pickX').onclick=()=>endPick();
 new ResizeObserver(()=>{if(BG)try{BG.resize()}catch(e){}if(PL)drawMap()}).observe(mapEl);
}
function fitDay(vis){const asg=asgNow(),v=vis?PL.ids.filter(i=>jobVis(i,asg)):[];fit((v.length?v:PL.ids.filter(i=>J[i].hasXY)).map(i=>[J[i].lat,J[i].lon]))}
function startPick(e){M.pick=e;mapEl.classList.add('pick');$('#pickT').textContent='Click where '+e+' starts the day';$('#pickBar').hidden=false;mapEl.scrollIntoView({behavior:'smooth',block:'center'})}
function endPick(){M.pick=null;mapEl.classList.remove('pick');$('#pickBar').hidden=true}
