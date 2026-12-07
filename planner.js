/* Plans surveys and build work: who does each job, on which day, and in what order.
   Most urgent first (against the SLA or required date), grouped by area, within each person's day and limit.
   Distances are straight lines × 1.25 at 45 km/h, plus a few minutes to park: close enough to group jobs sensibly. */
const PLAN_COL = ['#2E6FD8', '#D9480F', '#2B8A3E', '#9C36B5', '#C2255C', '#0B7285', '#9A6700', '#5F3DC4', '#495057', '#A61E4D'];
const NI_MID = REGION.mid; // where a run starts if someone's home isn't set (region.js)
const gkm = (a, b) => { const t = Math.PI / 180, dl = (b[0] - a[0]) * t, dn = (b[1] - a[1]) * t, x = Math.sin(dl / 2) ** 2 + Math.cos(a[0] * t) * Math.cos(b[0] * t) * Math.sin(dn / 2) ** 2; return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(x))) * 1.25; };
const dmin = k => k <= 0.05 ? 0 : k / 45 * 60 + 4;
const hhmm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.round(m % 60)).padStart(2, '0');
const roundTo5 = m => Math.round(m / 5) * 5;

/* jobs:   [{k, ll:[lat,lon]|null, mins, due:iso|null, role, fix:iso|null, lock:{pid, iso, n?}|null}]
   A lock with n is part of a run you've set yourself: that run keeps exactly those jobs, in that order.
   people: [{id, name, role, ll:[lat,lon]|null, per, s, f (minutes from midnight), works(iso), away}]
   Someone who stays away overnight (away) starts each day where they finished the day before, and only goes home
   when the run is done, before a day off and at the weekend. */
function planWork(o) {
  const days = [];
  for (let d = SH.fromIso(o.from), i = 0; days.length < (o.nDays || 30) && i < 120; i++, d = SH.addDays(d, 1)) { const iso = SH.iso(d); if (o.people.some(p => p.works(iso))) days.push(iso); }
  const R = new Map(), at = new Map(), P = Object.fromEntries(o.people.map(p => [p.id, p]));
  const route = (p, iso) => { const k = p.id + '|' + iso; if (!R.has(k)) R.set(k, { p, iso, stops: [], block: false }); return R.get(k); };
  const home = p => p.ll || NI_MID, dayLen = p => p.f - p.s;
  const dayBefore = iso => SH.iso(SH.addDays(SH.fromIso(iso), -1)), dayAfter = iso => SH.iso(SH.addDays(SH.fromIso(iso), 1));
  const lastOf = r => r.stops[r.stops.length - 1];
  // where a day's run starts: home, or where they finished yesterday if they stay out
  const before = r => { if (!r.p.away) return null; const pr = R.get(r.p.id + '|' + dayBefore(r.iso)); return pr && pr.stops.length ? pr : null; };
  const startOf = r => { const pr = before(r); return pr ? lastOf(pr).j.ll : home(r.p); };
  const jobs = o.jobs.filter(j => j.ll && !j.skip && !j.hold), noLoc = o.jobs.filter(j => !j.ll && !j.skip && !j.hold), held = o.jobs.filter(j => j.hold && !j.skip);
  // The working day runs from arriving at the first job to finishing the last; the drives from and to home are outside it.
  function stats(p, stops) { let t = 0, prev = null; for (const s of stops) { if (prev) t += dmin(gkm(prev, s.j.ll)); t += s.m; prev = s.j.ll; } return { t }; }
  // cheapest place to fit a job into a day's run; a run that stays out doesn't come back home at the end
  function bestIns(r, j) {
    const p = r.p, pts = [r.from || home(p), ...r.stops.map(s => s.j.ll)]; if (!p.away) pts.push(home(p));
    let i0 = 0, bd = Infinity;
    for (let i = 0; i < pts.length - 1; i++) { const d = gkm(pts[i], j.ll) + gkm(j.ll, pts[i + 1]) - gkm(pts[i], pts[i + 1]); if (d < bd) { bd = d; i0 = i; } }
    if (p.away) { const d = gkm(pts[pts.length - 1], j.ll); if (d < bd) { bd = d; i0 = r.stops.length; } }
    return { i: i0, d: bd };
  }
  function fits(r, j, ins) { if (r.block || r.stops.length >= r.p.per) return false; const st = r.stops.slice(); st.splice(ins.i, 0, { j, m: j.mins }); return stats(r.p, st).t <= dayLen(r.p) + 10; }
  const onSite = p => Math.max(60, dayLen(p)); // a day's work on site, for a job that takes days
  const isLong = (p, j) => j.mins > onSite(p, j);
  function put(r, j, ins) { r.stops.splice(ins ? ins.i : r.stops.length, 0, { j, m: j.mins }); at.set(j.k, [r]); }
  function putLong(r, j) { // a job longer than a day: this day and the person's next working days
    const a = onSite(r.p, j); let rem = j.mins; const list = [];
    for (const iso of days) {
      if (iso < r.iso || !r.p.works(iso)) continue;
      const x = route(r.p, iso); if (iso !== r.iso && x.stops.length) break;
      const m = Math.min(rem, a); x.stops.push({ j, m, cont: iso !== r.iso }); x.block = true; list.push(x); rem -= m;
      if (rem <= 0) break;
    }
    at.set(j.k, list);
  }
  // 1. what you've fixed yourself: runs you've set in your order first, then single jobs where they fit best
  const mine = jobs.filter(j => j.lock && P[j.lock.pid]).sort((a, b) => (a.lock.n ?? 1e9) - (b.lock.n ?? 1e9));
  for (const j of mine) {
    const r = route(P[j.lock.pid], j.lock.iso), set = j.lock.n != null;
    if (set) r.manual = true;
    if (isLong(r.p, j) && !r.stops.length) putLong(r, j); else put(r, j, set ? { i: r.stops.length } : bestIns(r, j));
    j.locked = true;
  }
  const last = days[days.length - 1] || o.from;
  const later = jobs.filter(j => !at.has(j.k) && j.fix && j.fix > last);
  // 2. day by day
  const W = 6; // km a day of slack is worth: the most urgent work goes first, then what's nearby
  for (const iso of days) {
    const avail = o.people.filter(p => p.works(iso)), D = SH.fromIso(iso);
    for (const p of avail) { const r = route(p, iso); r.from = startOf(r); }
    // urgency: working days left before the due date, or before the last day the job is allowed (a TTRO's end)
    const lastDay = j => j.win && (!j.due || j.win.to < j.due) ? j.win.to : j.due;
    const slack = new Map(jobs.filter(j => !at.has(j.k) && lastDay(j)).map(j => [j.k, Math.max(-10, Math.min(20, SH.workBetween(D, SH.fromIso(lastDay(j)))))]));
    // booked on this day: keep the date, choose who
    for (const j of jobs) {
      if (at.has(j.k) || j.fix !== iso) continue;
      let best = null, bc = Infinity;
      for (const p of avail) { if (p.role !== j.role) continue; const r = route(p, iso); if (r.manual) continue; const ins = bestIns(r, j), c = (r.block ? 5000 : 0) + (fits(r, j, ins) ? 0 : 1000) + ins.d; if (c < bc) { bc = c; best = { r, ins }; } }
      if (best) { if (isLong(best.r.p, j) && !best.r.stops.length) putLong(best.r, j); else put(best.r, j, best.ins); }
    }
    for (let moved = true; moved;) {
      moved = false;
      const order = avail.map(p => route(p, iso)).filter(r => !r.block && !r.manual).sort((a, b) => a.stops.length - b.stops.length || a.p.name.localeCompare(b.p.name));
      for (const r of order) {
        if (r.block || r.stops.length >= r.p.per) continue;
        let best = null, bc = Infinity;
        for (const j of jobs) {
          if (at.has(j.k) || j.role !== r.p.role || j.fix) continue;
          if (j.win && (iso < j.win.from || iso > j.win.to)) continue; // only on the days it's allowed
          const sl = slack.has(j.k) ? slack.get(j.k) : 20, long = isLong(r.p, j);
          if (long && r.stops.length) continue;
          const ins = bestIns(r, j);
          if (r.stops.length && ins.d > 40 && sl > 1) continue; // no big detours for work that can wait
          if (!long && !fits(r, j, ins)) continue;
          const c = (r.stops.length ? ins.d : gkm(r.from || home(r.p), j.ll)) + W * sl;
          if (c < bc) { bc = c; best = { j, ins, long }; }
        }
        if (best) { if (best.long) putLong(r, best.j); else put(r, best.j, best.ins); moved = true; }
      }
    }
    for (const p of avail) { const r = R.get(p.id + '|' + iso); if (r && r.stops.length && !r.manual) { r.stops = order(r, r.stops); r.ordered = true; } }
  }
  // 3. the best order for each run, and times
  function order(r, st) {
    if (st.length < 2 || r.block) return st;
    const p = r.p, start = r.from || home(p), open = !!p.away;
    const len = a => { let k = 0, prev = start; for (const s of a) { k += gkm(prev, s.j.ll); prev = s.j.ll; } return k + (open ? 0 : gkm(prev, home(p))); };
    const rest = st.slice(), out = []; let cur = start;
    while (rest.length) { let bi = 0, bd = Infinity; rest.forEach((s, i) => { const d = gkm(cur, s.j.ll); if (d < bd) { bd = d; bi = i; } }); const s = rest.splice(bi, 1)[0]; out.push(s); cur = s.j.ll; }
    let best = out, bl = len(out);
    for (let imp = true, n = 0; imp && n < 50; n++) { imp = false; for (let i = 0; i < best.length - 1; i++) for (let k = i + 1; k < best.length; k++) { const c = best.slice(0, i).concat(best.slice(i, k + 1).reverse(), best.slice(k + 1)), l = len(c); if (l < bl - 0.01) { best = c; bl = l; imp = true; } } }
    // a run from home and back: start with whichever end is nearer home, so the drive before the first job is the shorter one
    if (!open && best.length > 1 && gkm(start, best[0].j.ll) > gkm(start, best[best.length - 1].j.ll) + 0.5) best = best.slice().reverse();
    return best;
  }
  const routes = [...R.values()].filter(r => r.stops.length);
  routes.sort((a, b) => a.iso.localeCompare(b.iso) || a.p.name.localeCompare(b.p.name));
  for (const r of routes) {
    const pr = before(r), nx = r.p.away ? R.get(r.p.id + '|' + dayAfter(r.iso)) : null;
    r.from = pr ? lastOf(pr).j.ll : home(r.p); r.fromHome = !pr; r.fromJ = pr ? lastOf(pr).j : null;
    r.goesHome = !(nx && nx.stops.length);
    if (!r.ordered && !r.manual) r.stops = order(r, r.stops);
    let t = r.p.s, prev = null, km = 0; // at the first job at the start time
    r.stops.forEach((s, i) => { if (prev) { const g = gkm(prev, s.j.ll); km += g; t += dmin(g); } else { const g = gkm(r.from, s.j.ll); km += g; r.leave = t - dmin(g); } s.arr = t; t += s.m; s.dep = t; s.n = i + 1; prev = s.j.ll; });
    const g = r.goesHome ? gkm(prev, home(r.p)) : 0; r.km = km + g; r.done = t; r.end = t + dmin(g); r.over = r.done > r.p.f + 5;
  }
  const unplanned = jobs.filter(j => !at.has(j.k) && !later.includes(j)).concat(noLoc, held);
  return { days, routes, at, unplanned, later, noLoc };
}

/* ---------- a few file helpers ---------- */
// Put a date into an exported cell, keeping the column's date format so Dynamics reads it back as a date.
function setDateCell(raw, ref, iso) {
  const serial = Math.round((SH.fromIso(iso) - Date.UTC(1899, 11, 30)) / 864e5);
  raw = setCell(raw, ref, 'x'); // makes sure the cell exists
  const p = (raw.match(/<(\w+:)?sheetData\b/) || [])[1] || '', col = ref.replace(/\d+/g, '');
  const re = new RegExp('<' + p + 'c\\b[^>]*\\br="' + ref + '"[^>]*?(?:/>|>[\\s\\S]*?</' + p + 'c>)'), m = raw.match(re); if (!m) return raw;
  let s = (m[0].match(/\bs="(\d+)"/) || [])[1];
  if (!s) { const o = raw.match(new RegExp('<' + p + 'c\\b[^>]*\\br="' + col + '(?!1")\\d+"[^>]*\\bs="(\\d+)"')) || raw.match(new RegExp('<' + p + 'c\\b[^>]*\\bs="(\\d+)"[^>]*\\br="' + col + '(?!1")\\d+"')); s = o ? o[1] : ''; }
  return raw.replace(m[0], '<' + p + 'c r="' + ref + '"' + (s ? ' s="' + s + '"' : '') + '><' + p + 'v>' + serial + '</' + p + 'v></' + p + 'c>');
}
// Write planned dates back into the export, for importing into Dynamics. dates: Map of Name (IST) -> iso date.
async function dynamicsFile(buf, file, colRe, dates) {
  const x = await loadXlsx(buf);
  const head = x.rows.find(r => Object.values(r.cells).some(v => /^name$/i.test(String(v).trim())));
  if (!head) throw new Error('Couldn\'t find the Name column in the export.');
  const colOf = re => Object.keys(head.cells).find(c => re.test(String(head.cells[c]).trim()));
  const nc = colOf(/^name$/i), dc = colOf(colRe);
  if (!dc) throw new Error('The export has no ' + colRe.source.replace(/\\b|\^|\$|\\s\*|\\/g, '') + ' column.');
  let raw = x.raw, n = 0;
  for (const r of x.rows) {
    if (r.r <= head.r) continue;
    const iso = dates.get(String(r.cells[nc] || '').trim()); if (!iso) continue;
    const cur = r.cells[dc], serial = Math.round((SH.fromIso(iso) - Date.UTC(1899, 11, 30)) / 864e5);
    if (typeof cur === 'number' && Math.floor(cur) === serial) continue;
    raw = setDateCell(raw, dc + r.r, iso); n++;
  }
  if (!n) return 0;
  const data = new TextEncoder().encode(raw);
  const entries = x.entries.map(e => e.name === x.path ? { ...e, flags: 0, method: 0, crc: crc32(data), csize: data.length, usize: data.length, data } : e);
  await save(file.replace(/\.xlsx$/i, '') + ' - planned.xlsx', writeZip(entries));
  return n;
}
// A plain workbook from rows of values (first row is the heading).
function simpleXlsx(rows, sheet) {
  const enc = new TextEncoder(), xe = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const cn = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const body = rows.map((r, ri) => '<row r="' + (ri + 1) + '">' + r.map((v, ci) => typeof v === 'number' ? '<c r="' + cn(ci) + (ri + 1) + '"><v>' + v + '</v></c>' : '<c r="' + cn(ci) + (ri + 1) + '" t="inlineStr"' + (ri === 0 ? ' s="1"' : '') + '><is><t xml:space="preserve">' + xe(v) + '</t></is></c>').join('') + '</row>').join('');
  const widths = rows[0].map((_, ci) => Math.min(48, Math.max(8, ...rows.map(r => String(r[ci] ?? '').length + 2))));
  const files = {
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + xe(sheet).slice(0, 31) + '" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    'xl/styles.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0"/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>',
    'xl/worksheets/sheet1.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' + widths.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols><sheetData>' + body + '</sheetData><autoFilter ref="A1:' + cn(rows[0].length - 1) + rows.length + '"/></worksheet>'
  };
  const now = new Date(), time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, date = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
  return writeZip(Object.entries(files).map(([name, s]) => { const data = enc.encode(s); return { name, nameB: enc.encode(name), flags: 0, method: 0, time, date, crc: crc32(data), csize: data.length, usize: data.length, data }; }));
}

/* ---------- the Plan section on Surveys and Build work ---------- */
function planView(cfg) {
  const pre = cfg.pre, el = id => $('#' + pre + id);
  const opt = Object.assign({ from: 1, keep: true }, LS.get('ew.plan.' + pre, {}));
  // With cfg.manual you can set runs yourself; what you set is kept in this browser until its day has passed.
  const LKEY = 'ew.plan.locks.' + pre;
  function loadLocks() {
    const o = LS.get(LKEY, {}), t = SH.iso(SH.today()), out = {};
    for (const [k, v] of Object.entries(o && typeof o === 'object' && !Array.isArray(o) ? o : {})) {
      if (v === '-') out[k] = v;
      else if (v && typeof v.pid === 'string' && typeof v.iso === 'string' && v.iso >= t) out[k] = Object.assign({ pid: v.pid, iso: v.iso }, Number.isFinite(v.n) ? { n: v.n } : {});
    }
    return out;
  }
  const S = { plan: null, day: '', locks: cfg.manual ? loadLocks() : {}, people: [], col: {}, pts: [] };
  const saveOpt = () => LS.set('ew.plan.' + pre, opt);
  const kv = el('Keep'), keepGet = () => kv.type === 'checkbox' ? kv.checked : kv.value === '1';
  el('From').value = String(opt.from); if (kv.type === 'checkbox') kv.checked = !!opt.keep; else kv.value = opt.keep ? '1' : '0';
  const map = MiniMap.create(el('Map'), i => { const p = S.pts[i]; if (p && p.k) cfg.highlight(p.k); }, i => popNode(i));
  const people = peopleList(el('People'), cfg.roles, cfg.peopleOpts);

  function startDay() { let d = SH.today(); if (opt.from == 1 || !SH.isWork(d)) { d = SH.addDays(d, 1); while (!SH.isWork(d) && !Object.values(PP).some(p => cfg.roles.includes(p.role) && p.sat && d.getUTCDay() === 6)) d = SH.addDays(d, 1); } return SH.iso(d); }
  function run() {
    const ids = Object.keys(PP).filter(id => cfg.roles.includes(PP[id].role)).sort((a, b) => PP[a].name.localeCompare(PP[b].name));
    S.col = {}; ids.forEach((id, i) => { S.col[id] = PLAN_COL[i % PLAN_COL.length]; });
    S.people = ids.map(id => { const p = PP[id]; return { id, name: p.name, role: p.role, ll: p.lat != null ? [p.lat, p.lon] : null, per: p.per, s: hm(p.start), f: hm(p.fin), works: iso => ppWorks(p, iso), away: !!p.away }; });
    if (cfg.manual) LS.set(LKEY, S.locks);
    const from = startDay(), jobs = cfg.jobs({ from, keep: !!opt.keep });
    for (const j of jobs) { const l = S.locks[j.k]; if (l === '-') j.skip = true; else if (l) j.lock = l; }
    S.plan = S.people.length ? planWork({ jobs, people: S.people, from, nDays: 30 }) : null;
    S.jobs = jobs; S.byK = new Map(jobs.map(j => [j.k, j]));
    if (S.plan && S.day && !(cfg.manual ? S.plan.days.includes(S.day) : S.plan.routes.some(r => r.iso === S.day))) S.day = '';
  }
  const who = pid => (PP[pid] || {}).name || '';
  const dayChip = iso => SH.fmt(SH.fromIso(iso));
  function where(k) { const l = S.plan && S.plan.at.get(k); return l ? { pid: l[0].p.id, iso: l[0].iso, days: l.length, stop: l[0].stops.find(s => s.j.k === k) } : null; }

  // The planned column in the table: who and which day, both changeable.
  function cell(k) {
    const j = S.byK && S.byK.get(k); if (!j) return '';
    if (!S.people.length) return '<span class="mute">Add ' + esc(cfg.peopleWord) + '</span>';
    const w = where(k), lk = S.locks[k];
    if (j.hold) return '<span class="sub warn">' + esc(j.hold) + '</span>';
    if (lk === '-') return '<span class="mute">Left out</span> <button type="button" class="linkb" data-unlock="' + esc(k) + '">Plan it</button>';
    const ppl = S.people.filter(p => p.role === j.role);
    const days = S.plan ? S.plan.days.slice(0, 20) : [];
    const di = w ? w.iso : '';
    if (di && !days.includes(di)) days.unshift(di);
    const late = w && j.due && w.iso > j.due;
    return '<div class="plc' + (lk ? ' locked' : '') + '"><select data-lk="' + esc(k) + '" data-f="pid" aria-label="Who"><option value="">' + (w ? 'Not planned' : 'Not planned') + '</option>' + ppl.map(p => '<option value="' + p.id + '"' + (w && w.pid === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '<option value="-">Leave it out</option></select>' +
      '<select data-lk="' + esc(k) + '" data-f="iso" aria-label="Day">' + (w ? '' : '<option value="">Pick a day</option>') + days.map(d => '<option value="' + d + '"' + (d === di ? ' selected' : '') + '>' + esc(dayChip(d)) + '</option>').join('') + '</select>' +
      (w && w.stop ? '<span class="sub">' + (w.days > 1 ? w.days + ' days, ' : '') + 'stop ' + w.stop.n + ', about ' + hhmm(roundTo5(w.stop.arr)) + (late ? ' <span class="warn">after the due date</span>' : '') + '</span>' : !w && j.fix ? '<span class="sub">Booked ' + esc(dayChip(j.fix)) + '</span>' : !w ? '<span class="sub warn">' + esc(whyNot(j)) + '</span>' : '') +
      (lk ? '<button type="button" class="linkb sm" data-unlock="' + esc(k) + '">Unlock</button>' : '') + '</div>';
  }
  /* ---------- runs you set yourself (cfg.manual) ---------- */
  const routeOf = (pid, iso) => S.plan && S.plan.routes.find(x => x.p.id === pid && x.iso === iso);
  const runKeys = (pid, iso) => { const r = routeOf(pid, iso); return r ? r.stops.filter(s => !s.cont).map(s => s.j.k) : []; };
  // a run you've set keeps exactly these jobs, in this order
  function setRun(pid, iso, keys) {
    for (const [k, l] of Object.entries(S.locks)) if (l && l !== '-' && l.pid === pid && l.iso === iso && !keys.includes(k)) delete S.locks[k];
    keys.forEach((k, n) => { S.locks[k] = { pid, iso, n }; });
  }
  // where a job adds the least driving to a run
  function insertAt(r, p, keys, k) {
    const j = S.byK.get(k); if (!j || !j.ll || !keys.length) return keys.length;
    const start = (r && r.from) || p.ll || NI_MID, pts = [start, ...keys.map(x => (S.byK.get(x) || {}).ll || start)];
    if (!p.away) pts.push(p.ll || NI_MID);
    let bi = keys.length, bd = Infinity;
    for (let i = 0; i < pts.length - 1; i++) { const d = gkm(pts[i], j.ll) + gkm(j.ll, pts[i + 1]) - gkm(pts[i], pts[i + 1]); if (d < bd) { bd = d; bi = i; } }
    if (p.away && gkm(pts[pts.length - 1], j.ll) < bd) bi = keys.length;
    return Math.min(bi, keys.length);
  }
  // jobs this person could add to a run, nearest first
  function addOpts(r, p) {
    const last = r && r.stops.length ? r.stops[r.stops.length - 1].j.ll : (r && r.from) || p.ll || NI_MID, inRun = new Set(r ? r.stops.map(s => s.j.k) : []);
    const L = S.jobs.filter(j => j.role === p.role && j.ll && !j.hold && !inRun.has(j.k)).map(j => [j, gkm(last, j.ll)]).sort((a, b) => a[1] - b[1]).slice(0, 80);
    return '<option value="">Add a ' + esc(cfg.noun) + ' to this run…</option>' + L.map(([j, d]) => { const w = where(j.k);
      return '<option value="' + esc(j.k) + '">' + esc(cfg.short(j)) + ' · ' + Math.round(d) + ' km' + (j.due ? ' · ' + esc(cfg.dueWordShort) + ' ' + esc(dayChip(j.due)) : '') + (w ? ' · now ' + esc(who(w.pid)) + ', ' + esc(dayChip(w.iso)) : S.locks[j.k] === '-' ? ' · left out' : ' · not planned') + '</option>'; }).join('');
  }
  function whyNot(j) {
    if (j.hold) return j.hold;
    if (!j.ll) return 'No location in the export';
    if (S.plan && S.plan.later.includes(j)) return 'Booked for ' + dayChip(j.fix);
    if (j.fix) return 'Booked ' + dayChip(j.fix) + ', but nobody is working';
    if (!S.people.some(p => p.role === j.role)) return 'No ' + PP_ROLES[j.role].toLowerCase() + ' added';
    if (j.win) return 'Doesn\'t fit on the TTRO date' + (j.win.to === j.win.from ? ' (' + SH.fmt(SH.fromIso(j.win.from)) + ')' : 's (' + SH.fmt(SH.fromIso(j.win.from)) + ' to ' + SH.fmt(SH.fromIso(j.win.to)) + ')');
    return 'Doesn\'t fit in the next 30 working days';
  }
  function onLockChange(e) {
      const s = e.target.closest('[data-lk]'); if (!s) return;
      const k = s.dataset.lk, w = where(k);
      if (s.dataset.f === 'iso' && !s.value) return;
      if (s.dataset.f === 'pid') {
        if (s.value === '-') S.locks[k] = '-';
        else if (!s.value) delete S.locks[k];
        else S.locks[k] = { pid: s.value, iso: w && ppWorks(PP[s.value], w.iso) ? w.iso : (S.plan.days.find(d => ppWorks(PP[s.value], d)) || S.plan.days[0]) };
      } else S.locks[k] = { pid: w ? w.pid : (S.people.find(p => p.role === S.byK.get(k).role) || S.people[0]).id, iso: s.value };
      refresh(true);
      const l = S.locks[k]; toast(l === '-' ? 'Left out of the plan' : l ? 'Locked to ' + who(l.pid) + ' on ' + dayChip(l.iso) + '. The rest has been re-planned.' : 'Unlocked');
  }
  function onLockClick(e) { const b = e.target.closest('[data-unlock]'); if (!b) return; delete S.locks[b.dataset.unlock]; refresh(true); toast('Unlocked. The rest has been re-planned.'); }
  function bindTable(t) { t.addEventListener('change', onLockChange); t.addEventListener('click', onLockClick); }

  /* ---------- the box beside a job you click on the map: who and which day, for each part of it ---------- */
  function popNode(i) {
    const p = S.pts[i]; if (!p || !p.k || !S.byK || !S.byK.has(p.k) && !(cfg.parts && cfg.parts(p.k).length)) return null;
    const node = document.createElement('div'); node.className = 'mmpop'; node.dataset.k = p.k;
    node.innerHTML = '<div class="mmi">' + (cfg.info ? cfg.info(p.k) : p.html) + '</div><div class="mmc"></div><button type="button" class="linkb sm mmt">Show in the table</button>';
    node.addEventListener('change', onLockChange); node.addEventListener('click', e => { if (e.target.closest('.mmt')) { cfg.highlight(node.dataset.k); return; } onLockClick(e); });
    S.pop = node; fillPop(); return node;
  }
  function fillPop() {
    const node = S.pop; if (!node) return;
    const keys = cfg.parts ? cfg.parts(node.dataset.k) : [node.dataset.k];
    node.querySelector('.mmc').innerHTML = !S.people.length ? '<p class="sm mute">Add ' + esc(cfg.peopleWord) + ' to plan this.</p>' : keys.map(k => '<div class="mmrow' + (cfg.partLabel ? '' : ' one') + '">' + (cfg.partLabel ? cfg.partLabel(k) : '') + cell(k) + '</div>').join('') || '<p class="sm mute">Nothing left to plan.</p>';
  }

  function draw() { draw0(); if (cfg.afterDraw) cfg.afterDraw(); }
  function draw0() {
    const P = S.plan, chips = el('Days'), runs = el('Runs');
    if (!cfg.has()) { el('PlanSec').hidden = true; return; }
    el('PlanSec').hidden = false;
    if (!P) {
      el('PlanSum').innerHTML = 'Add ' + esc(cfg.peopleWord) + ' above, and the ' + esc(cfg.nouns) + ' are planned straight away.';
      chips.innerHTML = ''; runs.innerHTML = '';
      S.pts = cfg.statusPts(); map.set(S.pts); el('Legend').innerHTML = cfg.statusLegend();
      return;
    }
    const planned = S.jobs.filter(j => P.at.has(j.k)).length, late = P.routes.reduce((n, r) => n + r.stops.filter(s => !s.cont && s.j.due && r.iso > s.j.due).length, 0);
    const usedDays = [...new Set(P.routes.map(r => r.iso))], overDay = P.routes.filter(r => r.over).length;
    el('PlanSum').innerHTML = '<b>' + planned + ' ' + esc(planned === 1 ? cfg.noun : cfg.nouns) + '</b> planned over ' + usedDays.length + ' working day' + (usedDays.length === 1 ? '' : 's') + ' for ' + S.people.length + ' ' + esc(S.people.length === 1 ? cfg.personWord : cfg.peopleWord) + ', from ' + esc(dayChip(startDay())) + '.' +
      (late ? ' <span class="warn">' + late + ' after the ' + esc(cfg.dueWord) + '.</span>' : '') +
      (P.unplanned.length ? ' <span class="warn">' + P.unplanned.length + ' couldn\'t be planned.</span>' : '') +
      (overDay ? ' <span class="warn">' + overDay + (overDay === 1 ? ' run finishes' : ' runs finish') + ' late.</span>' : '') +
      (P.later.length ? ' ' + P.later.length + ' already booked further ahead.' : '');
    const cnt = iso => P.routes.filter(r => r.iso === iso).reduce((n, r) => n + r.stops.length, 0);
    const chipDays = cfg.manual ? P.days.filter((d, i) => i < 10 || d <= (usedDays[usedDays.length - 1] || '')).slice(0, 20) : usedDays.slice(0, 15);
    if (cfg.manual && !opt.keep && cfg.ignoreNote) el('PlanSum').innerHTML += ' ' + esc(cfg.ignoreNote);
    {const mine = new Set(P.routes.filter(r => r.manual).map(r => r.p.id + '|' + r.iso)).size; if (cfg.manual && mine) el('PlanSum').innerHTML += ' You\'ve set ' + mine + ' run' + (mine === 1 ? '' : 's') + ' yourself.';}
    chips.innerHTML = '<button type="button" class="chip" data-day="" aria-pressed="' + (!S.day) + '">Everything</button>' + chipDays.map(d => '<button type="button" class="chip" data-day="' + d + '" aria-pressed="' + (S.day === d) + '">' + esc(dayChip(d)) + ' <span class="cn">' + cnt(d) + '</span></button>').join('');
    if (!S.day) {
      S.pts = cfg.statusPts(); map.set(S.pts); el('Legend').innerHTML = cfg.statusLegend();
      const days = usedDays.slice(0, 10);
      runs.innerHTML = '<div class="pb-table"><table class="dtable who-days"><thead><tr><th>Who</th>' + days.map(d => '<th class="n">' + esc(dayChip(d)) + '</th>').join('') + '</tr></thead><tbody>' +
        S.people.map(p => '<tr><th><i class="sw" style="background:' + S.col[p.id] + '"></i>' + esc(p.name) + '</th>' + days.map(d => { const r = P.routes.find(x => x.p.id === p.id && x.iso === d), off = ppOffWhy(PP[p.id], d); return '<td class="n">' + (r ? '<button type="button" class="linkb" data-day="' + d + '">' + r.stops.length + '</button>' + (r.over ? ' <span class="warn" title="Finishes late">!</span>' : '') : off ? '<span class="mute">' + esc(off) + '</span>' : !p.works(d) ? '<span class="mute">–</span>' : '0') + '</td>'; }).join('') + '</tr>').join('') + '</tbody></table></div>' +
        (P.unplanned.length ? '<div class="unpl"><h3>Not planned</h3><ul>' + P.unplanned.map(j => '<li><b>' + esc(cfg.short(j)) + '</b> <span class="mute">' + esc(whyNot(j)) + '</span></li>').join('') + '</ul></div>' : '');
      return;
    }
    const day = S.day, rs = P.routes.filter(r => r.iso === day);
    S.pts = []; const lines = [];
    rs.forEach(r => {
      const c = S.col[r.p.id], h = r.p.ll || NI_MID;
      if (r.fromHome || r.goesHome) S.pts.push({ lat: h[0], lon: h[1], color: c, home: true, title: r.p.name + ': home', html: '<b>' + esc(r.p.name) + '</b><br>Home' });
      if (!r.fromHome) S.pts.push({ lat: r.from[0], lon: r.from[1], color: c, home: true, title: r.p.name + ': stayed out near ' + cfg.town(r.fromJ), html: '<b>' + esc(r.p.name) + '</b><br>Carries on from near ' + esc(cfg.town(r.fromJ)) });
      r.stops.forEach(s => S.pts.push({ k: s.j.k, lat: s.j.ll[0], lon: s.j.ll[1], color: c, title: r.p.name + ' ' + s.n + ': ' + cfg.short(s.j), html: '<b>' + esc(r.p.name) + ', stop ' + s.n + '</b> about ' + hhmm(roundTo5(s.arr)) + '<br>' + cfg.stopHtml(s.j) }));
      lines.push({ color: c, line: [r.from, ...r.stops.map(s => s.j.ll), ...(r.goesHome ? [h] : [])] });
    });
    map.set(S.pts, lines);
    el('Legend').innerHTML = rs.map(r => '<span><i style="background:' + S.col[r.p.id] + '"></i>' + esc(r.p.name) + '</span>').join('') + '<span><i class="hm"></i>Home</span>';
    const idle = S.people.filter(p => p.works(day) && !rs.some(r => r.p.id === p.id)), off = S.people.filter(p => !p.works(day) && ppOffWhy(PP[p.id], day));
    const ed = !!cfg.manual;
    const runCard = r => {
      const id = r.p.id + '|' + r.iso, edit = ed && !r.block;
      return '<section class="run' + (ed ? ' ed' : '') + '" data-run="' + esc(id) + '" style="--pc:' + S.col[r.p.id] + '"><header><i></i><b>' + esc(r.p.name) + '</b>' + '<span>' + (r.block && r.stops.length === 1 ? esc(r.stops[0].cont ? 'carrying on' : 'all day') : r.stops.length + ' ' + esc(r.stops.length === 1 ? cfg.noun : cfg.nouns)) + ', ' + Math.round(r.km) + ' km, ' + (r.fromHome ? 'leaves home about ' : 'carries on from ' + esc(cfg.town(r.fromJ)) + ', leaves about ') + hhmm(roundTo5(r.leave)) + ', done about ' + hhmm(roundTo5(r.done)) + (r.over ? ' <span class="warn">after ' + esc(PP[r.p.id].fin) + '</span>' : '') + (r.goesHome ? ', home about ' + hhmm(roundTo5(r.end)) : ', stays out') + '</span>' +
        (r.manual ? '<span class="mine">Set by you</span><button type="button" class="linkb sm" data-auto="' + esc(id) + '">Let the planner do it</button>' : '') + '</header><ol>' +
        r.stops.map((s, i) => '<li data-k="' + esc(s.j.k) + '"><span class="t">' + hhmm(roundTo5(s.arr)) + '</span><span class="w">' + cfg.stopHtml(s.j) + (s.cont ? ' <span class="mute">(carrying on)</span>' : '') + (s.j.locked && !r.manual ? ' <span class="mute">(locked)</span>' : '') + (ed && s.j.due ? '<span class="d' + (day > s.j.due ? ' warn' : '') + '">' + esc(cfg.dueWordShort) + ' ' + esc(dayChip(s.j.due)) + '</span>' : '') + '</span>' +
          (ed ? '' : s.j.due ? '<span class="d' + (day > s.j.due ? ' warn' : '') + '">' + esc(cfg.dueWordShort) + ' ' + esc(dayChip(s.j.due)) + '</span>' : '') +
          (edit && !s.cont ? '<span class="ctl"><button type="button" data-mv="up" aria-label="Earlier in the run"' + (i === 0 ? ' disabled' : '') + '>↑</button><button type="button" data-mv="down" aria-label="Later in the run"' + (i === r.stops.length - 1 ? ' disabled' : '') + '>↓</button><button type="button" data-mv="out" aria-label="Take it out of this run">✕</button></span>' : ed ? '<span></span>' : '') + '</li>').join('') + '</ol>' +
        (edit ? '<div class="addw"><select class="give" data-add="' + esc(id) + '" aria-label="Add a ' + esc(cfg.noun) + ' to ' + esc(r.p.name) + '\'s run">' + addOpts(r, r.p) + '</select></div>' : '') + '</section>';
    };
    const idleCard = p => '<section class="run ed" data-run="' + esc(p.id + '|' + day) + '" style="--pc:' + S.col[p.id] + '"><header><i></i><b>' + esc(p.name) + '</b><span>Nothing planned</span></header><div class="addw"><select class="give" data-add="' + esc(p.id + '|' + day) + '" aria-label="Add a ' + esc(cfg.noun) + ' to ' + esc(p.name) + '\'s run">' + addOpts(null, p) + '</select></div></section>';
    runs.innerHTML = '<div class="runs">' + rs.map(runCard).join('') + (ed ? idle.map(idleCard).join('') : '') + '</div>' +
      ((!ed && idle.length) || off.length ? '<p class="sm mute">' + [!ed && idle.length ? 'Nothing planned: ' + idle.map(p => esc(p.name)).join(', ') + '.' : '', off.length ? 'Off: ' + off.map(p => esc(p.name) + ' (' + esc(ppOffWhy(PP[p.id], day).toLowerCase()) + ')').join(', ') + '.' : ''].filter(Boolean).join(' ') + '</p>' : '');
  }

  function refresh(table) { run(); draw(); if (table) cfg.redraw(); fillPop(); }
  el('Days').addEventListener('click', e => { const b = e.target.closest('[data-day]'); if (!b) return; S.day = b.dataset.day; draw(); });
  el('Runs').addEventListener('click', e => {
    const mv = e.target.closest('[data-mv]');
    if (mv) {
      const [pid, iso] = mv.closest('[data-run]').dataset.run.split('|'), k = mv.closest('li[data-k]').dataset.k, keys = runKeys(pid, iso), i = keys.indexOf(k);
      if (i < 0) return;
      if (mv.dataset.mv === 'out') { keys.splice(i, 1); setRun(pid, iso, keys); delete S.locks[k]; refresh(true); toast('Taken out of ' + who(pid) + '\'s run. The planner will fit it in somewhere else.'); return; }
      const t = mv.dataset.mv === 'up' ? i - 1 : i + 1; if (t < 0 || t >= keys.length) return;
      [keys[i], keys[t]] = [keys[t], keys[i]]; setRun(pid, iso, keys); refresh(true);
      const b = el('Runs').querySelector('[data-run="' + CSS.escape(pid + '|' + iso) + '"] li[data-k="' + CSS.escape(k) + '"] [data-mv="' + mv.dataset.mv + '"]'); if (b && !b.disabled) b.focus();
      return;
    }
    const au = e.target.closest('[data-auto]');
    if (au) { const [pid, iso] = au.dataset.auto.split('|'); for (const [k, l] of Object.entries(S.locks)) if (l && l !== '-' && l.pid === pid && l.iso === iso) delete S.locks[k]; refresh(true); toast(who(pid) + '\'s run on ' + dayChip(iso) + ' is back with the planner.'); return; }
    if (e.target.closest('input,select,textarea')) return; const b = e.target.closest('[data-day]'); if (b) { S.day = b.dataset.day; draw(); el('PlanSec').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; } const li = e.target.closest('li[data-k]'); if (li) cfg.highlight(li.dataset.k); });
  el('Runs').addEventListener('change', e => {
    const s = e.target.closest('[data-add]'); if (!s || !s.value) return;
    const [pid, iso] = s.dataset.add.split('|'), k = s.value, p = S.people.find(x => x.id === pid); if (!p) return;
    const keys = runKeys(pid, iso).filter(x => x !== k); keys.splice(insertAt(routeOf(pid, iso), p, keys, k), 0, k);
    setRun(pid, iso, keys); refresh(true);
    const j = S.byK.get(k); toast('Added ' + (j ? cfg.short(j) : k) + ' to ' + who(pid) + '\'s run on ' + dayChip(iso) + '.');
  });
  el('From').addEventListener('change', () => { opt.from = +el('From').value; saveOpt(); refresh(true); });
  el('Keep').addEventListener('change', () => { opt.keep = keepGet(); saveOpt(); refresh(true); });
  window.addEventListener('people-changed', () => { if (cfg.has()) refresh(true); });

  // Downloads and copying
  function planRows() {
    const P = S.plan, out = [];
    for (const r of P.routes) for (const s of r.stops) out.push([r.p.name, SH.fmt(SH.fromIso(r.iso)), s.n, hhmm(roundTo5(s.arr)), ...cfg.rowCells(s.j), s.cont ? 'carrying on' : '']);
    return [['Who', 'Day', 'Stop', 'Arrive about', ...cfg.rowHeads, 'Note'], ...out];
  }
  el('DlPlan').addEventListener('click', async () => {
    if (!S.plan || !S.plan.routes.length) { toast('There\'s no plan yet.'); return; }
    await save(cfg.planFile + ' ' + SH.iso(SH.today()) + '.xlsx', simpleXlsx(planRows(), 'Plan'));
  });
  el('CopyPlan').addEventListener('click', () => {
    if (!S.plan || !S.plan.routes.length) { toast('There\'s no plan yet.'); return; }
    const P = S.plan, days = S.day ? [S.day] : [...new Set(P.routes.map(r => r.iso))];
    let t = '';
    for (const d of days) { t += (t ? '\n' : '') + cfg.Nouns + ' for ' + SH.fmt(SH.fromIso(d), { weekday: 'long' }) + '\n'; for (const r of P.routes.filter(x => x.iso === d)) { t += '\n' + r.p.name + ' (' + r.stops.length + ')\n'; r.stops.forEach(s => { t += '  ' + s.n + '. ' + hhmm(roundTo5(s.arr)) + ' ' + cfg.text(s.j) + (s.cont ? ' (carrying on)' : '') + '\n'; }); } }
    copyText(t, 'Copied the plan' + (S.day ? ' for ' + dayChip(S.day) : ''));
  });
  el('DlDyn').addEventListener('click', async () => {
    if (!S.plan || !cfg.buf()) { toast('Load the export first.'); return; }
    try {
      const n = await dynamicsFile(cfg.buf(), cfg.file(), cfg.dynCol, cfg.dynDates(S.plan));
      if (!n) toast('Every planned date is already in Dynamics. Nothing to change.');
    } catch (e) { toast(e.message || 'Couldn\'t make the file.'); }
  });

  function focus(k) {
    const w = where(k);
    if (w && S.day && S.day !== w.iso) { S.day = w.iso; draw(); }
    const i = S.pts.findIndex(p => p.k === k); if (i >= 0) map.focus(i);
  }
  function pplSum() {
    const ids = Object.keys(PP).filter(id => cfg.roles.includes(PP[id].role)), d1 = startDay(), offs = ids.filter(id => ppOffWhy(PP[id], d1));
    el('PplSum').textContent = ids.length ? ids.length + ' ' + (ids.length === 1 ? cfg.personWord : cfg.peopleWord) + (offs.length ? '. Off ' + dayChip(d1) + ': ' + offs.map(id => PP[id].name).join(', ') : '') : 'None added yet';
    if (!ids.length) el('PplSec').open = true;
  }
  window.addEventListener('people-changed', pplSum);
  pplSum();
  return { run, draw, refresh, cell, bindTable, where, focus, people, day: () => S.day, col: id => S.col[id], clearLocks: () => { if (!cfg.manual) S.locks = {}; S.day = ''; }, plan: () => S.plan };
}
