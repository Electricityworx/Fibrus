/* Install forecast and Time off pages. Both read the Install forecast workbook:
   - the crew rota (the NI sheet, or the GB sheets for each month): crews and a day-by-day rota
     (1 = working, 0.5 = half day, red or OFF = off, GB, NI, ENG, closed, training or course...)
   - the FORECASTING sheet and OVERVIEW: Fibrus's monthly volumes and the delivery plan (region.js says which).
   The rota holds staff names only, so it's kept on this computer to have both pages ready next time. */
(() => {
  const CODES = { W: 'Working', H: 'Half day', O: 'Off', G: 'In GB', I: 'In NI', E: 'England', C: 'Closed', T: 'Training', A: 'Add-ons', N: 'Note', '.': 'Not on the rota', _: 'Weekend' };
  const AWAY = new Set(['O', 'G', 'I', 'E', 'C', 'T']); // not available for installs here
  let FC = LS.get('ew.fc', null);
  const opt = Object.assign({ rate: 4, month: '' }, LS.get('ew.fcopt', {}));
  const saveOpt = () => LS.set('ew.fcopt', opt);

  /* ---------- reading the workbook ---------- */
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const nearYear = m => { const t = SH.today(), Y = t.getUTCFullYear(), now = Y * 12 + t.getUTCMonth(); let best = Y, bd = 1e9; for (const y of [Y - 1, Y, Y + 1]) { const d = Math.abs(y * 12 + m - now); if (d < bd) { bd = d; best = y; } } return best; };
  const mkey = (y, m) => y + '-' + String(m + 1).padStart(2, '0');
  const labelKey = v => { // a month heading: text like "dec" or a date that Excel made from "Dec 26"
    if (typeof v === 'number') { const d = SH.serial(v); if (!d) return null; const day = d.getUTCDate(), m = d.getUTCMonth(); return mkey(day >= 20 && day <= 35 ? 2000 + day : d.getUTCFullYear(), m); }
    const t = String(v || '').trim().toLowerCase().replace(/[^a-z]/g, ''); const m = MONTHS.findIndex(x => t.startsWith(x)); return m < 0 ? null : mkey(nearYear(m), m);
  };

  const RG = typeof REGION !== 'undefined' ? REGION : {};
  const codeOf = t => /^gb\b/.test(t) ? 'G' : /^ni\b/.test(t) ? 'I' : /^eng/.test(t) ? 'E' : /closed/.test(t) ? 'C' : /train|course/.test(t) ? 'T' : /^off|holiday|^hol\b|sick|annual leave|^al$/.test(t) ? 'O' : /add ?on/.test(t) ? 'A' : /work/.test(t) ? 'W' : 'N';
  const normName = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
  // "Joshua Chester - new team starts 16.11.26" → "Joshua Chester"; the rest is kept as a note
  const cleanName = s => { s = String(s).trim(); const t = s.split(/\s+[-\u2013]\s*|\s*\(|\//)[0].replace(/\s+(start|starts|new|working|arriving|training|on)\b.*$/i, '').trim(); return t || s; };
  // Reads the crew rota. NI has one sheet (crew label, name, skills, type, home, then a column a day);
  // GB has a sheet a month (name, crew label, then a column a day). Crews are matched across sheets by name.
  async function parse(buf) {
    const bk = await openBook(buf);
    const rotaRe = RG.rota || /^ni$/i, sheets = bk.sheets.filter(s => rotaRe.test(s.name.trim()));
    if (!sheets.length) throw new Error('Couldn\'t find the ' + (RG.short || 'NI') + ' crew rota in that workbook.');
    const crews = [], byName = new Map(), bookings = {}, dates = new Set();
    // read the sheets oldest first, so the latest month has the last word on crew labels
    const read = [];
    for (const sh of sheets) {
      const ws = await bk.read(sh.name), dc = [];
      for (let c = 1; c <= ws.maxC; c++) { const v = ws.val(1, c); if (typeof v === 'number' && v > 40000 && v < 60000) dc.push({ c, iso: SH.iso(SH.dayOnly(SH.serial(v, bk.d1904))) }); }
      if (dc.length) read.push({ ws, dc });
    }
    read.sort((a, b) => a.dc[0].iso.localeCompare(b.dc[0].iso));
    for (const { ws, dc } of read) {
      dc.forEach(d => dates.add(d.iso));
      let skillsC = -1, homeC = -1;
      for (let c = 1; c < dc[0].c; c++) { const t = String(ws.val(1, c) || '').toLowerCase(); if (/skill/.test(t)) skillsC = c; if (/home/.test(t)) homeC = c; }
      // which column has the crew labels ("crew 3") and which has the names
      const cnt = {}; for (let c = 1; c < dc[0].c; c++) { cnt[c] = { crew: 0, txt: 0 }; for (let r = 2; r <= Math.min(ws.maxR, 80); r++) { const v = ws.val(r, c); if (typeof v !== 'string' || !v.trim()) continue; if (/^(crew\s*\d+|gone)\s*$/i.test(v.trim())) cnt[c].crew++; else if (/[a-z]{2,}/i.test(v)) cnt[c].txt++; } }
      let labelC = 1; for (const c in cnt) if (cnt[c].crew > cnt[labelC].crew) labelC = +c;
      let nameC = skillsC > 1 ? skillsC - 1 : -1;
      if (nameC < 0) { for (let c = 1; c < Math.min(dc[0].c, 4); c++) if (c !== labelC && (nameC < 0 || cnt[c].txt > cnt[nameC].txt)) nameC = c; }
      const typeC = skillsC > 0 && skillsC + 1 < dc[0].c && skillsC + 1 !== homeC ? skillsC + 1 : -1;
      let prev = null;
      for (let r = 2; r <= ws.maxR; r++) {
        const name = String(ws.val(r, nameC) ?? '').trim(), label = String(ws.val(r, labelC) ?? '').trim();
        if (!name && !label) { prev = null; continue; }
        if (/^bookings/i.test(name) || /^bookings/i.test(label)) { dc.forEach(d => { const v = ws.val(r, d.c); if (typeof v === 'number') bookings[d.iso] = v; }); break; } // the crews end here
        if (/total|@|per crew/i.test(name)) break;
        if (!name) continue;
        const map = {}, notes = {}; let nums = 0;
        for (const d of dc) {
          const v = ws.val(r, d.c), f = ws.fill(r, d.c), x = SH.fromIso(d.iso), wk = !SH.isWork(x) && [0, 6].includes(x.getUTCDay());
          let k;
          if (typeof v === 'number') { k = v >= 1 ? 'W' : v > 0 ? 'H' : (wk ? '_' : '.'); if (v > 0) nums++; }
          else if (typeof v === 'string' && v.trim()) { k = codeOf(v.trim().toLowerCase()); if (k === 'N') notes[d.iso] = v.trim(); if (k === 'W' || k === 'A') nums++; }
          else k = f === 'FFFF0000' ? 'O' : wk ? '_' : '.';
          map[d.iso] = k;
        }
        // The row under a crew is its mate. If the mate has days of their own, they went out on their own those days.
        const mateRow = !label && prev && !prev.mate && !prev.partOf;
        if (mateRow) { prev.mate = name; if (!nums) continue; }
        if (!label && !nums) continue;
        const skills = skillsC > 0 ? String(ws.val(r, skillsC) || '').trim() : '';
        const nm = cleanName(name), key = normName(nm.split(/\s+/).slice(0, 2).join(' ')) + (mateRow ? '|mate' : '');
        let c = byName.get(key);
        if (!c) { c = { label: '', gone: false, name: nm, note: '', mate: '', partOf: '', skills: '', type: '', home: '', pp: false, map: {}, notes: {} }; byName.set(key, c); crews.push(c); }
        if (nm !== name) c.note = name;
        // later sheets fill in and update what earlier ones said
        Object.assign(c.map, map); Object.assign(c.notes, notes);
        if (label) { c.label = /^gone$/i.test(label) ? '' : label; c.gone = /^gone$/i.test(label); }
        if (mateRow) { c.partOf = prev.label || prev.name; c.gone = c.gone || prev.gone; }
        if (skills) { c.skills = skills; c.pp = /p\s*&\s*p|add ?on/i.test(skills); }
        if (typeC > 0 && ws.val(r, typeC)) c.type = String(ws.val(r, typeC)).trim();
        if (homeC > 0 && ws.val(r, homeC)) c.home = String(ws.val(r, homeC)).trim();
        if (/p\s*&\s*p|add ?on/i.test(name)) c.pp = true;
        if (!mateRow) prev = c;
      }
    }
    const ds = [...dates].sort();
    if (!ds.length) throw new Error('The ' + (RG.short || 'NI') + ' crew rota has no dates along the top row.');
    const notes = {};
    crews.forEach((c, ci) => {
      c.days = ds.map(d => c.map[d] || (!SH.isWork(SH.fromIso(d)) && [0, 6].includes(SH.fromIso(d).getUTCDay()) ? '_' : '.')).join('');
      for (const d in c.notes) notes[ci + '|' + d] = c.notes[d];
      delete c.map; delete c.notes;
    });
    const dc = ds.map(iso => ({ iso }));
    // Fibrus's monthly forecast (NI FORECASTING) and the delivery plan (OVERVIEW)
    const fc = {};
    const put = (k, f, v) => { if (!k || typeof v !== 'number') return; (fc[k] = fc[k] || {})[f] = v; };
    const fs = bk.sheets.find(s => (RG.fcSheet || /ni\s*forecast/i).test(s.name));
    if (fs) {
      const w = await bk.read(fs.name);
      for (let r = 1; r <= Math.min(w.maxR, 12); r++) for (let c = 1; c <= 4; c++) if ((RG.fcRow || /^ew\s*ni$/i).test(String(w.val(r, c) || '').trim())) {
        for (let k = c + 1; k <= w.maxC; k++) put(labelKey(w.val(1, k)), 'fibrus', w.val(r, k));
      }
    }
    const ov = bk.sheets.find(s => /overview/i.test(s.name));
    if (ov) {
      const w = await bk.read(ov.name);
      let heads = null, block = '';
      for (let r = 1; r <= w.maxR; r++) {
        const a = String(w.val(r, 1) || '').replace(/\s+/g, ' ').trim().toLowerCase();
        const months = []; for (let c = 2; c <= Math.min(w.maxC, 12); c++) { const k = labelKey(w.val(r, c)); if (k && typeof w.val(r, c) === 'string') months.push([c, k]); }
        if (months.length >= 3) { heads = months; block = a; continue; }
        if (!heads) continue;
        const row = f => heads.forEach(([c, k]) => put(k, f, w.val(r, c)));
        if (/fibrus forecast/.test(block) && (RG.ovFibrus || /^ni volumes/).test(a)) row('fibrus2');
        if ((RG.ovPlan || /delivery plan ni/).test(block)) { if (/volumes/.test(a)) row('plan'); else if (/working days/.test(a)) row('workdays'); else if (/^crews/.test(a)) row('crews'); }
      }
    }
    for (const k in fc) if (fc[k].fibrus == null && fc[k].fibrus2 != null) fc[k].fibrus = fc[k].fibrus2;
    return { dates: dc.map(d => d.iso), crews, bookings, notes, forecast: fc };
  }

  async function load(f) {
    try {
      const x = await parse(await f.arrayBuffer());
      FC = Object.assign(x, { file: f.name, at: new Date().toISOString() });
      LS.set('ew.fc', FC);
      opt.month = ''; saveOpt();
      renderAll();
      toast('Loaded the rota for ' + FC.crews.filter(c => !c.gone && c.label && !c.partOf).length + ' crews');
    } catch (e) { toast(e.message || 'Couldn\'t read that workbook.'); }
  }
  fileLoader($('#pane-forecast'), $('#fcFile'), load);
  fileLoader($('#pane-timeoff'), $('#toFile'), load);

  /* ---------- shared bits ---------- */
  const monthsAvail = () => { const s = new Set(FC.dates.map(d => d.slice(0, 7))); return [...s].sort(); };
  const curMonth = () => { const ms = monthsAvail(), t = SH.iso(SH.today()).slice(0, 7); if (opt.month && ms.includes(opt.month)) return opt.month; return ms.includes(t) ? t : ms[ms.length - 1]; };
  const mLabel = k => { const [y, m] = k.split('-'); return new Date(Date.UTC(+y, +m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }); };
  const live = () => FC.crews.filter(c => !c.gone);
  const dayIdx = iso => FC.dates.indexOf(iso);
  const val = k => k === 'W' || k === 'A' ? 1 : k === 'H' ? 0.5 : 0;
  function monthChips(el) {
    const cur = curMonth();
    el.innerHTML = monthsAvail().map(k => '<button type="button" class="chip" data-m="' + k + '" aria-pressed="' + (k === cur) + '">' + mLabel(k).replace(/ \d{4}$/, '') + '</button>').join('');
  }
  function dayStats(iso) {
    const i = dayIdx(iso); let ins = 0, pp = 0; const away = [];
    for (const c of FC.crews) { const k = c.days[i]; if (c.pp) pp += val(k); else ins += val(k); if (!c.gone && AWAY.has(k)) away.push([c, k]); }
    return { ins, pp, away, book: FC.bookings[iso] };
  }
  const fmtN = n => Math.round(n).toLocaleString('en-GB');
  const shut = away => away.filter(a => a[1] === 'C').length >= live().length / 2;
  const awayList = (away, li) => { const s = shut(away), rest = s ? away.filter(a => a[1] !== 'C') : away; return { shut: s, rest }; };

  /* ---------- Install forecast ---------- */
  function renderForecast() {
    const has = !!FC;
    $('#fcEmpty').hidden = has; $('#fcBody').hidden = !has; $('#fcStats').hidden = !has;
    if (!has) return;
    $('#fcFileS').textContent = FC.file + ' · loaded ' + new Date(FC.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + '.';
    monthChips($('#fcMonths'));
    $('#fcRate').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.r === opt.rate)));
    const M = curMonth(), rate = opt.rate, T = SH.iso(SH.today());
    const days = FC.dates.filter(d => d.startsWith(M) && SH.isWork(SH.fromIso(d)));
    const rows = days.map(d => Object.assign({ d }, dayStats(d))).filter(r => r.ins + r.pp > 0 || r.book != null);
    const cap = rows.reduce((s, r) => s + r.ins * rate, 0), booked = rows.reduce((s, r) => s + (r.book || 0), 0);
    const f = FC.forecast[M] || {}, target = f.fibrus;
    const wd = f.workdays || rows.length;
    const left = rows.filter(r => r.d >= T), capLeft = left.reduce((s, r) => s + r.ins * rate, 0);
    $('#fcLede').textContent = mLabel(M) + ': ' + rows.length + ' working days on the rota, ' + (rows.length ? (rows.reduce((s, r) => s + r.ins, 0) / rows.length).toFixed(1) : 0) + ' install crews a day on average, at ' + rate + ' installs per crew a day.';
    const st = [];
    if (target != null) st.push(['', fmtN(target), 'Fibrus forecast']);
    st.push(['', fmtN(cap), 'install capacity']);
    if (target != null) { const g = cap - target; st.push([g < 0 ? 'hot' : '', (g < 0 ? '−' : '+') + fmtN(Math.abs(g)), g < 0 ? 'short of the forecast' : 'more than the forecast']); st.push(['', (target / Math.max(1, wd) / rate).toFixed(1), 'crews needed a day']); }
    if (booked) st.push(['', fmtN(booked), 'installs booked']);
    $('#fcStats').innerHTML = st.map(([h, v, l]) => '<div class="ph-stat' + (h ? ' ' + h : '') + '"><b>' + v + '</b><span>' + l + '</span></div>').join('');
    chart(rows, rate, T);
    $('#fcDays').innerHTML = '<thead><tr><th>Day</th><th class="n">Install crews</th><th class="n">P&amp;P</th><th class="n">Capacity</th><th class="n">Booked</th><th class="n">Spare</th><th>Not available</th></tr></thead><tbody>' +
      rows.map(r => { const c = r.ins * rate, sp = r.book != null ? c - r.book : null; return '<tr' + (r.d === T ? ' class="today"' : r.d < T ? ' class="past"' : '') + '><td>' + esc(SH.fmt(SH.fromIso(r.d))) + '</td><td class="n">' + r.ins + '</td><td class="n">' + r.pp + '</td><td class="n">' + fmtN(c) + '</td><td class="n">' + (r.book ?? '–') + '</td><td class="n">' + (sp == null ? '–' : sp < 0 ? '<span class="warn">' + sp + '</span>' : sp) + '</td><td class="sm">' + (() => { const a = awayList(r.away); return [a.shut ? '<b>Closed</b>' : '', ...a.rest.map(([c, k]) => esc(c.name) + ' <span class="mute">(' + CODES[k].toLowerCase() + ')</span>')].filter(Boolean).join(', ') || '–'; })() + '</td></tr>'; }).join('') + '</tbody>';
    const mk = [...new Set([...Object.keys(FC.forecast), ...monthsAvail()])].sort();
    $('#fcMonthsT').innerHTML = '<thead><tr><th>Month</th><th class="n">Fibrus forecast</th><th class="n">EW delivery plan</th><th class="n">Working days</th><th class="n">Crews planned</th><th class="n">Capacity on the rota</th><th class="n">Against forecast</th></tr></thead><tbody>' +
      mk.map(k => {
        const x = FC.forecast[k] || {}, ds = FC.dates.filter(d => d.startsWith(k) && SH.isWork(SH.fromIso(d)));
        const c = ds.length ? ds.reduce((s, d) => s + dayStats(d).ins * rate, 0) : null, g = c != null && x.fibrus != null ? c - x.fibrus : null;
        return '<tr' + (k === M ? ' class="today"' : '') + '><td><button type="button" class="linkb" data-m="' + k + '">' + esc(mLabel(k)) + '</button></td><td class="n">' + (x.fibrus != null ? fmtN(x.fibrus) : '–') + '</td><td class="n">' + (x.plan != null ? fmtN(x.plan) : '–') + '</td><td class="n">' + (x.workdays ?? '–') + '</td><td class="n">' + (x.crews != null ? Math.round(x.crews * 10) / 10 : '–') + '</td><td class="n">' + (c != null ? fmtN(c) : '<span class="mute">not on the rota</span>') + '</td><td class="n">' + (g == null ? '–' : g < 0 ? '<span class="warn">' + fmtN(g) + '</span>' : '+' + fmtN(g)) + '</td></tr>';
      }).join('') + '</tbody>';
  }

  function chart(rows, rate, T) {
    const el = $('#fcChart');
    if (!rows.length) { el.innerHTML = '<p class="mute">No working days for this month on the rota.</p>'; return; }
    const W = Math.max(560, el.clientWidth || 900), H = 260, pl = 44, pr = 12, pt = 16, pb = 40;
    const mx = Math.max(...rows.map(r => Math.max(r.ins * rate, r.book || 0)), 10);
    const step = mx > 150 ? 50 : mx > 60 ? 20 : 10, top = Math.ceil(mx / step) * step;
    const bw = (W - pl - pr) / rows.length, y = v => pt + (H - pt - pb) * (1 - v / top);
    let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="' + H + '" role="img" aria-label="Install capacity and bookings each working day">';
    for (let v = 0; v <= top; v += step) s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="gl"/><text x="' + (pl - 8) + '" y="' + (y(v) + 4) + '" class="ax" text-anchor="end">' + v + '</text>';
    rows.forEach((r, i) => {
      const x = pl + i * bw, c = r.ins * rate, d = SH.fromIso(r.d), over = r.book != null && r.book > c;
      const tip = SH.fmt(d) + ': ' + r.ins + ' install crews, capacity ' + c + (r.book != null ? ', ' + r.book + ' booked' : '');
      s += '<g><title>' + esc(tip) + '</title>';
      s += '<rect x="' + (x + bw * 0.12).toFixed(1) + '" y="' + y(c).toFixed(1) + '" width="' + (bw * 0.76).toFixed(1) + '" height="' + (y(0) - y(c)).toFixed(1) + '" rx="3" class="cap"/>';
      if (r.book != null) {
        // booked up to capacity in blue; only the part over capacity in red, with a small gap between
        const bx = (x + bw * 0.34).toFixed(1), bwid = (bw * 0.32).toFixed(1), inn = Math.min(r.book, c);
        if (inn > 0) s += '<rect x="' + bx + '" y="' + y(inn).toFixed(1) + '" width="' + bwid + '" height="' + (y(0) - y(inn)).toFixed(1) + '" rx="2" class="bk"/>';
        if (over) s += '<rect x="' + bx + '" y="' + y(r.book).toFixed(1) + '" width="' + bwid + '" height="' + Math.max(1, y(c) - y(r.book) - 2).toFixed(1) + '" rx="2" class="bk over"/>';
      }
      s += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - pb + 16) + '" class="ax' + (r.d === T ? ' now' : '') + '" text-anchor="middle">' + d.getUTCDate() + '</text>';
      if (d.getUTCDay() === 1 || i === 0) s += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - pb + 30) + '" class="ax sm" text-anchor="middle">' + d.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }) + '</text>';
      s += '</g>';
    });
    el.innerHTML = s + '</svg><div class="fc-key"><span><i class="cap"></i>Capacity (install crews × ' + rate + ')</span><span><i class="bk"></i>Booked</span><span><i class="bk over"></i>Booked over capacity (the extra)</span></div>';
  }

  /* ---------- Time off ---------- */
  const normN = s => String(s || '').toLowerCase().replace(/'/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  const lev = (a, b) => { const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; };
  function guess(name) {
    const t = normN(String(name).split(/\s+[-\u2013]\s*|\s*\(|\//)[0]).split(' '); if (!t[0]) return ''; // "Joshua Chester - new start" → Joshua Chester
    const fi = t[0], sf = t[t.length - 1]; let best = '', bs = 1e9;
    for (const c of Object.keys(CR)) {
      if (CR[c].removed) continue;
      const u = normN(c).split(' '), cf = u[0], cs = u[u.length - 1];
      const ds = lev(sf, cs); if (ds > Math.max(1, Math.floor(cs.length / 4))) continue;
      if (fi[0] !== cf[0] && lev(fi, cf) > 2) continue;
      const sc = ds * 3 + (fi === cf ? 0 : cf.startsWith(fi) || fi.startsWith(cf) ? 1 : 1 + lev(fi, cf));
      if (sc < bs) { bs = sc; best = c; }
    }
    return best;
  }
  const mapKey = c => (c.label || '') + '|' + c.name;
  const MAP = LS.get('ew.fcmap', {});
  // When two rows on the sheet look like the same person (an old row and their crew row), the labelled crew row
  // with the most working days ahead gets the match; the other is left as "Don't apply".
  let GUESS = new Map();
  function guessAll() {
    const T = SH.iso(SH.today()), from = FC.dates.findIndex(d => d >= T);
    const score = c => (c.label && !c.partOf ? 1000 : 0) + (from < 0 ? 0 : [...c.days.slice(from)].filter(k => k === 'W' || k === 'H' || k === 'A').length);
    const g = new Map(), best = {};
    live().forEach(c => { const m = guess(c.name); g.set(c, m); if (m && (!best[m] || score(c) > score(best[m]))) best[m] = c; });
    for (const [c, m] of g) if (m && best[m] !== c) g.set(c, '');
    GUESS = g;
  }
  const matchOf = c => { const k = mapKey(c), m = MAP[k]; if (m === '-') return ''; if (m && CR[m] && !CR[m].removed) return m; return GUESS.get(c) || ''; };

  function offRanges(c) { // from today on: runs of days that aren't available, with a reason
    const T = SH.iso(SH.today()), out = []; let cur = null;
    FC.dates.forEach((d, i) => {
      const k = c.days[i];
      if (d < T || !AWAY.has(k)) { cur = null; return; }
      const why = k === 'O' ? 'Off' : k === 'G' ? 'In GB' : k === 'I' ? 'In NI' : k === 'E' ? 'In England' : k === 'T' ? 'Training' : 'Closed';
      if (cur && cur.why === why && SH.iso(SH.addDays(SH.fromIso(cur.to), 1)) === d) cur.to = d;
      else { cur = { from: d, to: d, why, src: 'forecast' }; out.push(cur); }
    });
    return out;
  }

  function renderTimeoff() {
    const has = !!FC;
    $('#toEmpty').hidden = has; $('#toBody').hidden = !has; $('#toStats').hidden = !has;
    if (!has) return;
    $('#toFileS').textContent = FC.file + ' · loaded ' + new Date(FC.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + '.';
    monthChips($('#toMonths'));
    const M = curMonth(), T = SH.iso(SH.today()), crews = live();
    // this week and next
    const mon = SH.addDays(SH.today(), -((SH.today().getUTCDay() + 6) % 7));
    const wk = [];
    const hand = typeof bookedOff === 'function' ? bookedOff() : [];
    for (let i = 0; i < 12; i++) { const d = SH.addDays(mon, i); if (!SH.isWork(d)) continue; const iso = SH.iso(d); if (dayIdx(iso) < 0) continue; wk.push([iso, dayStats(iso).away.concat(hand.filter(x => x.r.from <= iso && iso <= x.r.to).map(x => [{ name: x.name + (x.kind === 'p' ? ' (' + x.role.toLowerCase() + ')' : '') }, 'O']))]); }
    const todayAway = (wk.find(w => w[0] === T) || [T, []])[1];
    const mDates = FC.dates.filter(d => d.startsWith(M)), activeIn = c => mDates.some(d => !'._'.includes(c.days[dayIdx(d)]));
    $('#toStats').innerHTML = [['', crews.filter(c => c.label && !c.partOf && activeIn(c)).length, 'crews on the rota in ' + mLabel(M).replace(/ \d{4}$/, '')], [todayAway.length ? 'hot' : '', todayAway.length, 'not available today'], ['', wk.filter(w => w[0] > T).reduce((s, w) => s + w[1].length, 0), 'crew-days away in the next two weeks']]
      .map(([h, v, l]) => '<div class="ph-stat' + (h ? ' hot' : '') + '"><b>' + v + '</b><span>' + l + '</span></div>').join('');
    $('#toLede').textContent = 'Who\'s working, off, away or training each day, from the ' + (RG.short || 'NI') + ' crew rota in ' + FC.file + '.';
    $('#toWeek').innerHTML = '<h2 class="pb-h">This week and next</h2><div class="to-days">' + wk.map(([iso, a0]) => { const x = awayList(a0), a = x.rest; return '<div class="wkd' + (iso === T ? ' now' : '') + (iso < T ? ' past' : '') + '"><b>' + esc(SH.fmt(SH.fromIso(iso))) + '</b>' + (x.shut ? '<p><span class="tc kC">Closed</span></p>' : '') + (a.length ? '<ul>' + a.map(([c, k]) => '<li><span class="tc k' + k + '">' + esc(CODES[k]) + '</span> ' + esc(c.name) + '</li>').join('') + '</ul>' : x.shut ? '' : '<p class="mute">Everyone on</p>') + '</div>'; }).join('') + '</div>';
        const short = { W: '', H: '½', O: 'Off', G: 'GB', I: 'NI', E: 'Eng', C: 'Shut', T: 'Trn', A: 'AO', N: '•', '.': '', _: '' };
    const used = new Set(FC.crews.map(c => c.days).join(''));
    $('#toLegend').innerHTML = ['W', 'H', 'O', 'G', 'I', 'E', 'T', 'C', 'A', 'N', '.'].filter(k => used.has(k) || 'WHO.'.includes(k)).map(k => '<span><i class="tc k' + (k === '.' ? 'blank' : k) + '">' + short[k] + '</i>' + CODES[k] + '</span>').join('');
    const ds = FC.dates.filter(d => d.startsWith(M));
    const busy = c => ds.some(d => !'._C'.includes(c.days[dayIdx(d)]));
    $('#toGrid').innerHTML = '<thead><tr><th class="who">Crew</th>' + ds.map(d => { const x = SH.fromIso(d); return '<th class="' + (SH.isWork(x) ? '' : 'we') + (d === T ? ' now' : '') + '"><span>' + x.toLocaleDateString('en-GB', { weekday: 'narrow', timeZone: 'UTC' }) + '</span>' + x.getUTCDate() + '</th>'; }).join('') + '</tr></thead><tbody>' +
      crews.filter(busy).map(c => '<tr><th class="who"><b>' + esc(c.name) + '</b><span>' + esc(c.partOf ? 'mate on ' + c.partOf : [c.label, c.mate && 'with ' + c.mate].filter(Boolean).join(', ')) + '</span></th>' + ds.map(d => { const i = dayIdx(d), k = c.days[i], ci = FC.crews.indexOf(c), nt = FC.notes[ci + '|' + d]; return '<td class="tc k' + (k === '.' ? 'blank' : k === '_' ? 'we' : k) + (d === T ? ' now' : '') + '" title="' + esc(c.name + ', ' + SH.fmt(SH.fromIso(d)) + ': ' + (nt || CODES[k])) + '">' + short[k] + '</td>'; }).join('') + '</tr>').join('') + '</tbody>';
    // matching to the crew list
    guessAll();
    const cand = Object.keys(CR).filter(k => !CR[k].removed).sort((a, b) => a.localeCompare(b));
        const T0 = FC.dates.findIndex(d => d >= T);
    const ahead = c => T0 >= 0 && /[WHAOGET]/.test(c.days.slice(T0));
    $('#toMap').innerHTML = '<thead><tr><th>On the sheet</th><th>Crew list</th><th>Away from today</th></tr></thead><tbody>' + crews.filter(c => !c.partOf && ahead(c)).map((c, i) => {
      const m = matchOf(c), rs = offRanges(c);
      return '<tr><td><b>' + esc(c.name) + '</b><div class="sub">' + esc(c.partOf ? 'Mate on ' + c.partOf : [c.label, c.skills, c.home].filter(Boolean).join(', ')) + '</div></td><td><select data-ci="' + FC.crews.indexOf(c) + '" aria-label="Crew list match for ' + esc(c.name) + '"><option value="-">Don\'t apply</option>' + cand.map(k => '<option value="' + esc(k) + '"' + (k === m ? ' selected' : '') + '>' + esc(k) + '</option>').join('') + '</select>' + (m ? '' : '<div class="sub warn">No match found</div>') + '</td><td class="sm">' + (rs.length ? rs.slice(0, 6).map(r => esc(SH.fmt(SH.fromIso(r.from))) + (r.to !== r.from ? '–' + esc(SH.fmt(SH.fromIso(r.to))) : '') + ' <span class="mute">' + esc(r.why.toLowerCase()) + '</span>').join(', ') + (rs.length > 6 ? ' and ' + (rs.length - 6) + ' more' : '') : '<span class="mute">Nothing booked</span>') + '</td></tr>';
    }).join('') + '</tbody>';
    const last = LS.get('ew.fcapplied', null);
    $('#toApplied').textContent = last ? 'Last applied ' + new Date(last).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + '.' : '';
  }

  $('#toMap').addEventListener('change', e => { const s = e.target.closest('[data-ci]'); if (!s) return; MAP[mapKey(FC.crews[+s.dataset.ci])] = s.value; LS.set('ew.fcmap', MAP); });
  $('#toApply').addEventListener('click', () => {
    if (!FC) return;
    let n = 0, days = 0;
    const touched = new Set();
    $('#toMap').querySelectorAll('select[data-ci]').forEach(s => {
      const c = FC.crews[+s.dataset.ci], e = s.value;
      if (e === '-' || !CR[e]) return;
      if (!touched.has(e)) { CR[e].off = (CR[e].off || []).filter(r => r.src !== 'forecast'); touched.add(e); }
      const rs = offRanges(c); CR[e].off.push(...rs); CR[e].off.sort((a, b) => a.from.localeCompare(b.from));
      n++; days += rs.reduce((s2, r) => s2 + (SH.fromIso(r.to) - SH.fromIso(r.from)) / 864e5 + 1, 0);
    });
    LS.set('ew.fcmap', MAP); LS.set('ew.fcapplied', new Date().toISOString());
    saveCR();
    if (typeof BOOK !== 'undefined' && BOOK) rerun(); else { renderCrews(); }
    if (window.HOME) HOME.update();
    renderTimeoff();
    toast('Applied time off for ' + n + ' crew' + (n === 1 ? '' : 's') + ' (' + days + ' day' + (days === 1 ? '' : 's') + ').');
  });

  /* ---------- wiring ---------- */
  function renderAll() { renderForecast(); renderTimeoff(); }
  document.addEventListener('click', e => {
    const b = e.target.closest('#fcMonths [data-m], #toMonths [data-m], #fcMonthsT [data-m]'); if (!b) return;
    opt.month = b.dataset.m; saveOpt(); renderAll();
  });
  $('#fcRate').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (!b) return; opt.rate = +b.dataset.r; saveOpt(); renderForecast(); });
  window.addEventListener('tabshown', e => { if (e.detail === 'forecast') renderForecast(); if (e.detail === 'timeoff') renderTimeoff(); });
  ['people-changed', 'timeoff-changed'].forEach(ev => window.addEventListener(ev, () => { if (FC && !$('#pane-timeoff').hidden) renderTimeoff(); }));
  window.addEventListener('resize', () => { if (FC && !$('#pane-forecast').hidden) renderForecast(); });
  renderAll();
  window.FORECAST = { load, data: () => FC };
})();
