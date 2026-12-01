/* Job reallocator: xlsx.js (loaded in order by index.html; all files share one global scope) */
/* ---------- zip ---------- */
const u16=(b,o)=>b[o]|b[o+1]<<8,u32=(b,o)=>(b[o]|b[o+1]<<8|b[o+2]<<16|b[o+3]<<24)>>>0;
function readZip(buf){
 const b=new Uint8Array(buf);let e=-1;
 for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--)if(u32(b,i)===0x06054b50){e=i;break}
 if(e<0)throw new Error('That doesn\'t look like an .xlsx file.');
 const n=u16(b,e+10);let p=u32(b,e+16);const out=[];
 for(let k=0;k<n;k++){
  if(u32(b,p)!==0x02014b50)throw new Error('The file looks damaged.');
  const nl=u16(b,p+28),xl=u16(b,p+30),cl=u16(b,p+32),off=u32(b,p+42),csize=u32(b,p+20);
  const nameB=b.slice(p+46,p+46+nl);const ds=off+30+u16(b,off+26)+u16(b,off+28);
  out.push({name:new TextDecoder().decode(nameB),nameB,flags:u16(b,p+8)&0x800,method:u16(b,p+10),time:u16(b,p+12),date:u16(b,p+14),crc:u32(b,p+16),csize,usize:u32(b,p+24),data:b.subarray(ds,ds+csize)});
  p+=46+nl+xl+cl;
 }
 return out;
}
async function inflate(en){
 if(en.method===0)return en.data;
 if(en.method!==8)throw new Error('Unsupported compression in the file.');
 if(typeof DecompressionStream==='undefined')throw new Error('This browser can\'t open .xlsx files. Use Edge or Chrome.');
 const s=new Blob([en.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
 return new Uint8Array(await new Response(s).arrayBuffer());
}
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^c>>>1:c>>>1;t[n]=c>>>0}return t})();
function crc32(b){let c=0xffffffff;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^c>>>8;return(c^0xffffffff)>>>0}
function writeZip(entries){
 const w16=v=>[v&255,v>>>8&255],w32=v=>[v&255,v>>>8&255,v>>>16&255,v>>>24&255];
 const parts=[],cd=[];let off=0;
 for(const en of entries){
  const lh=new Uint8Array([...w32(0x04034b50),...w16(20),...w16(en.flags),...w16(en.method),...w16(en.time),...w16(en.date),...w32(en.crc),...w32(en.csize),...w32(en.usize),...w16(en.nameB.length),...w16(0)]);
  parts.push(lh,en.nameB,en.data);
  cd.push(new Uint8Array([...w32(0x02014b50),...w16(20),...w16(20),...w16(en.flags),...w16(en.method),...w16(en.time),...w16(en.date),...w32(en.crc),...w32(en.csize),...w32(en.usize),...w16(en.nameB.length),...w16(0),...w16(0),...w16(0),...w16(0),...w32(0),...w32(off)]),en.nameB);
  off+=lh.length+en.nameB.length+en.data.length;
 }
 const cds=cd.reduce((s,x)=>s+x.length,0);
 const end=new Uint8Array([...w32(0x06054b50),...w16(0),...w16(0),...w16(entries.length),...w16(entries.length),...w32(cds),...w32(off),...w16(0)]);
 return new Blob([...parts,...cd,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}

/* ---------- xlsx ---------- */
const NSR='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const xmlDoc=s=>{const d=new DOMParser().parseFromString(s.replace(/^﻿/,''),'application/xml');if(d.getElementsByTagName('parsererror').length)throw new Error('Couldn\'t read the spreadsheet.');return d};
const kids=(el,n)=>[...el.getElementsByTagNameNS('*',n)];
const normPath=t=>{t=t.replace(/^\//,'');return t.startsWith('xl/')?t:'xl/'+t};
async function loadXlsx(buf){
 const entries=readZip(buf),get=n=>entries.find(e=>e.name===n);
 const text=async(n,raw)=>{const e=get(n);return e?new TextDecoder('utf-8',{ignoreBOM:!!raw}).decode(await inflate(e)):null};
 const wbx=await text('xl/workbook.xml'),relx=await text('xl/_rels/workbook.xml.rels');
 if(!wbx||!relx)throw new Error('That doesn\'t look like an Excel workbook.');
 const rel={};let sstPath=null;
 kids(xmlDoc(relx),'Relationship').forEach(r=>{const t=normPath(r.getAttribute('Target'));rel[r.getAttribute('Id')]=t;if(/sharedStrings$/.test(r.getAttribute('Type')))sstPath=t});
 const sheets=kids(xmlDoc(wbx),'sheet').map(s=>({name:s.getAttribute('name'),state:s.getAttribute('state')||'visible',path:rel[s.getAttributeNS(NSR,'id')||s.getAttribute('r:id')]}));
 const sh=sheets.find(s=>s.state==='visible'&&get(s.path))||sheets.find(s=>get(s.path));
 if(!sh)throw new Error('No worksheet found in the file.');
 const sst=[];if(sstPath&&get(sstPath))kids(xmlDoc(await text(sstPath)),'si').forEach(si=>sst.push(kids(si,'t').map(t=>t.textContent).join('')));
 const raw=await text(sh.path,true);
 const rows=[];
 kids(xmlDoc(raw),'row').forEach(r=>{const cells={};
  kids(r,'c').forEach(c=>{const ref=c.getAttribute('r')||'',col=ref.replace(/\d+/g,''),t=c.getAttribute('t');let v;
   if(t==='inlineStr')v=kids(c,'t').map(x=>x.textContent).join('');
   else{const ve=kids(c,'v')[0],tx=ve?ve.textContent:'';v=t==='s'?(sst[+tx]??''):(t==='str'||t==='e'||t==='b')?tx:(tx===''?'':Number(tx))}
   cells[col]=v});
  rows.push({r:+r.getAttribute('r'),cells})});
 return {entries,path:sh.path,raw,rows};
}
function setCell(raw,ref,text){
 const p=(raw.match(/<(\w+:)?sheetData\b/)||[])[1]||'';
 const v=String(text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 const re=new RegExp('<'+p+'c\\b[^>]*\\br="'+ref+'"[^>]*?(?:/>|>[\\s\\S]*?</'+p+'c>)');
 const m=raw.match(re);
 const mk=s=>'<'+p+'c r="'+ref+'"'+(s?' s="'+s+'"':'')+' t="inlineStr"><'+p+'is><'+p+'t xml:space="preserve">'+v+'</'+p+'t></'+p+'is></'+p+'c>';
 if(m){const s=(m[0].match(/\bs="(\d+)"/)||[])[1];return raw.replace(m[0],mk(s))}
 const rn=ref.replace(/\D+/g,''),col=ref.replace(/\d+/g,'');
 const rr=new RegExp('(<'+p+'row\\b[^>]*\\br="'+rn+'"[^>]*>)([\\s\\S]*?)(</'+p+'row>)');
 const rm=raw.match(rr);if(!rm)return raw;
 const ci=c=>[...c].reduce((a,ch)=>a*26+ch.charCodeAt(0)-64,0);
 let body=rm[2];const cells=[...body.matchAll(new RegExp('<'+p+'c\\b[^>]*\\br="([A-Z]+)\\d+"','g'))];
 const after=cells.find(x=>ci(x[1])>ci(col));
 body=after?body.slice(0,after.index)+mk('')+body.slice(after.index):body+mk('');
 return raw.replace(rm[0],rm[1]+body+rm[3]);
}
