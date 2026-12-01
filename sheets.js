/* Shared helpers for the Surveys, Build work, Install forecast and Time off pages:
   reading any Excel workbook (values and cell fill colours), dates, and working days. */
const SH = {};

SH.colNum = ref => { const m = /^([A-Z]+)/.exec(ref); let n = 0; for (const ch of m[1]) n = n * 26 + ch.charCodeAt(0) - 64; return n; };

// Excel serial number to a UTC-midnight Date (time of day kept in the fraction).
SH.serial = (v, d1904) => typeof v === 'number' && v > 1000 && v < 80000 ? new Date(Math.round((v - (d1904 ? 24107 : 25569)) * 864e5)) : null;
SH.dayOnly = d => d ? new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())) : null;
SH.iso = d => d ? d.toISOString().slice(0, 10) : '';
SH.fromIso = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null; };
SH.today = () => { const t = new Date(); return new Date(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())); };
SH.fmt = (d, o) => d ? d.toLocaleDateString('en-GB', Object.assign({ weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }, o || {})) : '';
SH.addDays = (d, n) => new Date(d.getTime() + n * 864e5);

// Northern Ireland bank holidays (gov.uk), used when counting working days.
SH.BH = new Set(['2026-01-01', '2026-03-17', '2026-04-03', '2026-04-06', '2026-05-04', '2026-05-25', '2026-07-13', '2026-08-31', '2026-12-25', '2026-12-28',
  '2027-01-01', '2027-03-17', '2027-03-26', '2027-03-29', '2027-05-03', '2027-05-31', '2027-07-12', '2027-08-30', '2027-12-27', '2027-12-28']);
SH.isWork = d => { const w = d.getUTCDay(); return w > 0 && w < 6 && !SH.BH.has(SH.iso(d)); };
SH.addWork = (d, n) => { let x = d, k = 0; while (k < n) { x = SH.addDays(x, 1); if (SH.isWork(x)) k++; } return x; };
// Working days from a to b: 0 if the same day, negative if b is before a.
SH.workBetween = (a, b) => {
  if (+a === +b) return 0;
  const s = b > a ? 1 : -1; let x = a, k = 0;
  while (+x !== +b) { x = SH.addDays(x, s); if (SH.isWork(x)) k += s; }
  return k;
};

// Pick a column from a header row by pattern (first match wins).
SH.col = (heads, re) => heads.findIndex(h => re.test(String(h || '').trim()));

// Open a workbook. read(name) gives a sheet with val(r,c), fill(r,c), maxR, maxC (1-based).
async function openBook(buf) {
  const entries = readZip(buf), get = n => entries.find(e => e.name === n);
  const text = async n => { const e = get(n); return e ? new TextDecoder('utf-8').decode(await inflate(e)) : null; };
  const wbx = await text('xl/workbook.xml'), relx = await text('xl/_rels/workbook.xml.rels');
  if (!wbx || !relx) throw new Error('That doesn\'t look like an Excel workbook.');
  const rel = {}; let sstPath = null, stPath = null;
  kids(xmlDoc(relx), 'Relationship').forEach(r => {
    const t = normPath(r.getAttribute('Target')), ty = r.getAttribute('Type') || '';
    rel[r.getAttribute('Id')] = t; if (/sharedStrings$/.test(ty)) sstPath = t; if (/\/styles$/.test(ty)) stPath = t;
  });
  const wd = xmlDoc(wbx);
  const d1904 = kids(wd, 'workbookPr').some(p => /^(1|true)$/.test(p.getAttribute('date1904') || ''));
  const sheets = kids(wd, 'sheet').map(s => ({ name: s.getAttribute('name'), state: s.getAttribute('state') || 'visible', path: rel[s.getAttributeNS(NSR, 'id') || s.getAttribute('r:id')] })).filter(s => s.path && get(s.path));
  const sst = []; if (sstPath && get(sstPath)) kids(xmlDoc(await text(sstPath)), 'si').forEach(si => sst.push(kids(si, 't').map(t => t.textContent).join('')));
  const xfFill = [];
  if (stPath && get(stPath)) {
    const sd = xmlDoc(await text(stPath)), fl = kids(sd, 'fills')[0], cx = kids(sd, 'cellXfs')[0];
    const fills = fl ? kids(fl, 'fill').map(f => {
      const p = kids(f, 'patternFill')[0]; if (!p || (p.getAttribute('patternType') || 'none') === 'none') return null;
      const fg = kids(p, 'fgColor')[0]; if (!fg) return null;
      return fg.getAttribute('rgb') ? fg.getAttribute('rgb').toUpperCase() : fg.getAttribute('theme') != null ? 'theme' + fg.getAttribute('theme') : fg.getAttribute('indexed') != null ? 'idx' + fg.getAttribute('indexed') : null;
    }) : [];
    if (cx) kids(cx, 'xf').forEach(x => xfFill.push(fills[+(x.getAttribute('fillId') || 0)] || null));
  }
  async function read(name) {
    const sh = sheets.find(s => s.name === name); if (!sh) return null;
    const doc = xmlDoc(await text(sh.path)), cells = new Map(); let maxR = 0, maxC = 0;
    kids(doc, 'row').forEach(r => kids(r, 'c').forEach(c => {
      const ref = c.getAttribute('r'); if (!ref) return;
      const col = SH.colNum(ref), row = +ref.replace(/^[A-Z]+/, ''), t = c.getAttribute('t'), fill = xfFill[+(c.getAttribute('s') || 0)] || null;
      let v = null;
      if (t === 'inlineStr') v = kids(c, 't').map(x => x.textContent).join('');
      else { const ve = kids(c, 'v')[0]; if (ve) { const x = ve.textContent; if (t === 's') v = sst[+x] ?? ''; else if (t === 'str' || t === 'e') v = x; else if (t === 'b') v = x === '1'; else { const n = Number(x); v = isNaN(n) ? x : n; } } }
      if (typeof v === 'string' && !v.trim()) v = null;
      if (v === null && !fill) return;
      cells.set(row * 20000 + col, { v, fill }); if (row > maxR) maxR = row; if (col > maxC) maxC = col;
    }));
    const at = (r, c) => cells.get(r * 20000 + c) || null;
    return { name, maxR, maxC, val: (r, c) => { const x = at(r, c); return x ? x.v : null; }, fill: (r, c) => { const x = at(r, c); return x ? x.fill : null; } };
  }
  return { sheets, read, d1904 };
}

// Read a Dynamics export (first visible sheet, headers in row 1) into plain rows.
async function readExport(buf) {
  const bk = await openBook(buf);
  const sh = bk.sheets.find(s => s.state === 'visible') || bk.sheets[0];
  if (!sh) throw new Error('No worksheet found in the file.');
  const ws = await bk.read(sh.name), heads = [];
  for (let c = 1; c <= ws.maxC; c++) heads.push(String(ws.val(1, c) ?? '').trim());
  const rows = [];
  for (let r = 2; r <= ws.maxR; r++) {
    const row = []; let any = false;
    for (let c = 1; c <= ws.maxC; c++) { const v = ws.val(r, c); row.push(v); if (v !== null) any = true; }
    if (any) rows.push(row);
  }
  return { heads, rows, d1904: bk.d1904, sheet: sh.name };
}

// Drop a file anywhere on a page, or pick one with a file input.
function fileLoader(pane, input, onFile) {
  input.addEventListener('change', () => { const f = input.files[0]; if (f) onFile(f); input.value = ''; });
  pane.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); pane.classList.add('dragging'); } });
  pane.addEventListener('dragleave', e => { if (e.target === pane || !pane.contains(e.relatedTarget)) pane.classList.remove('dragging'); });
  pane.addEventListener('drop', e => { if (!e.dataTransfer.files.length) return; e.preventDefault(); pane.classList.remove('dragging'); onFile(e.dataTransfer.files[0]); });
}

// Copy text, falling back to a hidden textarea where the clipboard isn't allowed.
async function copyText(t, done) {
  try { await navigator.clipboard.writeText(t); toast(done); }
  catch (_) { const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.append(ta); ta.select(); try { document.execCommand('copy'); toast(done); } catch (__) { toast('Couldn\'t copy here.'); } ta.remove(); }
}

// A small sortable table: cols = [{k, t, v(row)->sortValue, h(row)->html, n(numeric)}].
function sortTable(el, cols, rows, st, onRow) {
  const c = cols.find(x => x.k === st.sort) || cols[0];
  const sorted = rows.slice().sort((a, b) => { const x = c.v(a), y = c.v(b); return st.dir * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''))); });
  el.innerHTML = '<thead><tr>' + cols.map(x => '<th' + (x.n ? ' class="n"' : '') + ' data-sk="' + x.k + '"' + (x.k === st.sort ? ' aria-sort="' + (st.dir > 0 ? 'ascending' : 'descending') + '"' : '') + '>' + x.t + '</th>').join('') + '</tr></thead><tbody>' +
    sorted.map((r, i) => '<tr' + (r.cls ? ' class="' + r.cls + '"' : '') + ' data-ri="' + rows.indexOf(r) + '">' + cols.map(x => '<td' + (x.n || x.c ? ' class="' + [x.n ? 'n' : '', x.c || ''].join(' ').trim() + '"' : '') + '>' + x.h(r) + '</td>').join('') + '</tr>').join('') + '</tbody>';
  if (!el.dataset.wired) {
    el.dataset.wired = '1';
    el.addEventListener('click', e => {
      const th = e.target.closest('th[data-sk]'); if (th) { const k = th.dataset.sk; st.dir = st.sort === k ? -st.dir : 1; st.sort = k; st.redraw(); return; }
      if (e.target.closest('select,input,button,a,label')) return; // controls in a row do their own thing
      const tr = e.target.closest('tr[data-ri]'); if (tr && st.onRow) st.onRow(+tr.dataset.ri);
    });
  }
  return sorted;
}

// Dynamics sends some addresses in capitals: "OLD PORTGLENONE ROAD" reads better as "Old Portglenone Road".
const titleCase = s => { s = String(s || ''); return s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s\-/(])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\bMc([a-z])/g, (m, a) => 'Mc' + a.toUpperCase()) : s; };
