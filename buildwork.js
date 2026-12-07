/* Build work page: the "Build work required" export (poles and civils needed before an install).
   Customer details stay in memory only: nothing is saved or shared. */
(() => {
  const pane = $('#pane-build');
  const BW = { rows: [], file: '', buf: null, st: { sort: 'req', dir: 1 }, sumSt: { sort: 'tasks', dir: -1 } };
  // Hours on site for one of each work item. Change them in the "Work to do" table; they're kept on this computer.
  const HRS0 = { ST009: 2.5, ST005: 1, ST015: 1.5, ST016: 0.5, ST021: 1, ST026: 1.5, ST048: 1, ST032: 1.5 };
  const HRS = LS.get('ew.bwhours', {});
  const hKey = i => (i.code || '') + '|' + i.what;
  const hrsOf = i => HRS[hKey(i)] != null ? +HRS[hKey(i)] : HRS0[i.code] != null ? HRS0[i.code] : 1;
  const hasLL = r => isFinite(r.lat) && isFinite(r.lon) && r.lat !== 0;

  /* ---------- TTROs (temporary traffic regulation orders), where the region needs them (region.js) ----------
     Tick "TTRO required" on a task, then track the submission. Work waiting on a TTRO isn't planned until it's accepted.
     Shared with the team like the crew list (task numbers and TTRO status only). */
  const TTRO_ON = !!(typeof REGION !== 'undefined' && REGION.ttro);
  const TTS = { '': 'Not submitted yet', sub: 'Submitted, pending approval', rej: 'Rejected', acc: 'Accepted' };
  const ttClean = o => { const out = {}; for (const [k, v] of Object.entries(o && typeof o === 'object' && !Array.isArray(o) ? o : {})) { if (!/^[\w-]{1,40}$/.test(k) || !v || !v.req) continue; const st = x => (x in TTS ? x : ''); const d = x => (/^\d{4}-\d\d-\d\d$/.test(x || '') ? x : ''); let from = d(v.from), to = d(v.to); if (!from && to) { from = to; to = ''; } if (to && to < from) [from, to] = [to, from]; out[k] = { req: true, s1: st(v.s1), s2: v.s1 === 'rej' ? st(v.s2) : '', from, to: to === from ? '' : to }; } return out; };
  // the days the TTRO covers: one date, or from and to
  const ttWin = r => { const t = TTRO_ON && TT[r.ist]; return t && t.from ? { from: t.from, to: t.to || t.from } : null; };
  const ttDates = w => w.to === w.from ? SH.fmt(SH.fromIso(w.from)) : SH.fmt(SH.fromIso(w.from)) + ' to ' + SH.fmt(SH.fromIso(w.to));
  let TT = ttClean(LS.get('ew.ttro', {}));
  const saveTT = () => { LS.set('ew.ttro', TT); teamPush('ttro'); };
  if (window.APP) { APP.ttro = () => TT; APP.setTtro = o => { TT = ttClean(o); LS.set('ew.ttro', TT); if (BW.rows.length) render(); }; }
  // why a task can't be planned yet because of its TTRO ('' if it can)
  const ttHold = r => {
    const t = TTRO_ON && TT[r.ist]; if (!t) return '';
    if (t.s1 === 'acc' || (t.s1 === 'rej' && t.s2 === 'acc')) { const w = ttWin(r); return w && w.to < SH.iso(SH.today()) ? 'TTRO dates have passed (' + ttDates(w) + ')' : ''; }
    if (t.s1 === '') return 'Waiting on TTRO: not submitted yet';
    if (t.s1 === 'sub') return 'Waiting on TTRO: pending approval';
    return t.s2 === '' ? 'TTRO rejected: not resubmitted yet' : t.s2 === 'sub' ? 'Waiting on TTRO: resubmitted, pending approval' : 'TTRO rejected twice';
  };
  const ttWord = r => { const t = TT[r.ist]; if (!t) return ''; const f = t.s1 === 'rej' ? (t.s2 ? t.s2 : 'rej') : t.s1; return f === 'acc' ? 'TTRO accepted' : f === 'sub' ? (t.s1 === 'rej' ? 'TTRO resubmitted' : 'TTRO pending') : f === 'rej' ? (t.s2 === 'rej' ? 'TTRO rejected twice' : 'TTRO rejected') : 'TTRO not submitted'; };
  const ttCol = r => { const w = ttWord(r); return /accepted/.test(w) ? '#2E9E8F' : /rejected/.test(w) ? '#D7261E' : '#E8890C'; };
  const ttCell = r => {
    const t = TT[r.ist], k = esc(r.ist);
    if (!t) return '<label class="ttq"><input type="checkbox" data-tt="' + k + '" data-f="req"> TTRO required</label>';
    const opts = (sel, first) => Object.entries(TTS).map(([v, l]) => '<option value="' + v + '"' + (v === sel ? ' selected' : '') + '>' + esc(v === '' ? first : l) + '</option>').join('');
    return '<div class="ttc"><label class="ttq"><input type="checkbox" checked data-tt="' + k + '" data-f="req"> TTRO required</label>' +
      '<select data-tt="' + k + '" data-f="s1" aria-label="TTRO submission">' + opts(t.s1, 'Not submitted yet') + '</select>' +
      (t.s1 === 'rej' ? '<span class="ttl">Second submission</span><select data-tt="' + k + '" data-f="s2" aria-label="TTRO second submission">' + opts(t.s2, 'Not resubmitted yet') + '</select>' : '') +
      '<div class="ttd"><label>TTRO date<input type="date" data-tt="' + k + '" data-f="from" value="' + esc(t.from) + '"></label><label>To <span class="mute">(if more than one day)</span><input type="date" data-tt="' + k + '" data-f="to" value="' + esc(t.to) + '"' + (t.from ? ' min="' + esc(t.from) + '"' : '') + '></label></div>' +
      '<span class="pill" style="--pc:' + ttCol(r) + '">' + esc(ttWord(r)) + (ttWin(r) ? ', ' + esc(ttDates(ttWin(r))) : '') + '</span></div>';
  };
  /* ---------- Permit or public, chosen for each task.
     Shared with the team like the TTROs (task numbers and the choice only). */
  const PMS = ['Permit', 'Public'];
  const pmClean = o => { const out = {}; for (const [k, v] of Object.entries(o && typeof o === 'object' && !Array.isArray(o) ? o : {})) if (/^[\w-]{1,40}$/.test(k) && PMS.includes(v)) out[k] = v; return out; };
  let PM = pmClean(LS.get('ew.permit', {}));
  const savePM = () => { LS.set('ew.permit', PM); teamPush('permit'); };
  if (window.APP) { APP.permit = () => PM; APP.setPermit = o => { PM = pmClean(o); LS.set('ew.permit', PM); if (BW.rows.length) render(true); }; }
  const pmCell = r => '<select class="pmsel' + (PM[r.ist] ? '' : ' unset') + '" data-pm="' + esc(r.ist) + '" aria-label="Permit or public for ' + esc(r.ist) + '"><option value="">Choose</option>' + PMS.map(v => '<option' + (PM[r.ist] === v ? ' selected' : '') + '>' + v + '</option>').join('') + '</select>';
  /* ---------- Poling or civils done on a task that's still open in Dynamics (waiting on the other part).
     Shared with the team: task numbers, which part and the day it was marked, nothing else. */
  const PARTS = ['Poling', 'Civils'];
  const dnClean = o => { const out = {}; for (const [k, v] of Object.entries(o && typeof o === 'object' && !Array.isArray(o) ? o : {})) { if (!/^[\w-]{1,40}$/.test(k) || !v || typeof v !== 'object') continue; const x = {}; for (const t of PARTS) if (typeof v[t] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v[t])) x[t] = v[t]; if (Object.keys(x).length) out[k] = x; } return out; };
  let DN = dnClean(LS.get('ew.bwdone', {}));
  const isDone = (r, t) => !!(DN[r.ist] && DN[r.ist][t]);
  const toDo = r => r.teams.filter(t => !isDone(r, t));
  const partDone = r => r.teams.some(t => isDone(r, t)) && toDo(r).length > 0;
  const saveDN = () => { LS.set('ew.bwdone', DN); teamPush('bwdone'); };
  if (window.APP) { APP.bwdone = () => DN; APP.setBwdone = o => { DN = dnClean(o); LS.set('ew.bwdone', DN); if (BW.rows.length) render(); }; }
  const TEAMWORD = { Poling: 'Poles', Civils: 'Civils' };
  const byIst = k => BW.rows.find(r => r.ist === k.split('|')[0]);
  const taskHtml = r => '<b>' + esc(r.ist) + '</b><br>' + esc(r.cust) + '<br>' + addr(r) + '<br>Required by <b>' + esc(SH.fmt(r.req)) + '</b> (' + esc(leftTxt(r)) + ')<br>Planned in Dynamics: ' + planTxt(r) + '<br>' + r.items.map(i => esc((i.code ? i.code + ' ' : '') + i.what + (i.qty !== 1 ? ' ×' + i.qty : '')) + (isDone(r, i.team) ? ' <span class="mute">(done)</span>' : '')).join('<br>');
  const partItems = (r, team) => r.items.filter(i => i.team === team);
  const itemsTxt = its => its.map(i => (i.code ? i.code + ' ' : '') + i.what + (i.qty && i.qty !== 1 ? ' ×' + i.qty : '')).join(', ');
  const ctl = planView({
    pre: 'bw', roles: ['Poling', 'Civils'], manual: true, ignoreNote: 'Dates already planned in Dynamics are being ignored.', noun: 'job', nouns: 'jobs', Nouns: 'Build work', personWord: 'team', peopleWord: 'teams', dueWord: 'required date', dueWordShort: 'Needed',
    peopleOpts: { perLabel: 'Jobs a day', none: 'No build teams yet. Add your poling and civils teams with where they start from.', addLabel: 'Add team' },
    has: () => BW.rows.length > 0,
    jobs: ({ from, keep }) => BW.rows.flatMap(r => toDo(r).map(team => {
      const its = partItems(r, team), mins = Math.max(30, Math.round(its.reduce((m, i) => m + (i.qty || 1) * hrsOf(i) * 60, 0)));
      return { k: r.ist + '|' + team, r, team, its, ll: hasLL(r) ? [r.lat, r.lon] : null, mins, due: r.req ? SH.iso(r.req) : null, role: team, hold: ttHold(r), win: ttWin(r), fix: keep && r.plan && SH.iso(r.plan) >= from && (!r.req || r.plan <= r.req) && (!ttWin(r) || (SH.iso(r.plan) >= ttWin(r).from && SH.iso(r.plan) <= ttWin(r).to)) ? SH.iso(r.plan) : null }; // a date after the required date gets re-planned
    })),
    statusPts: () => (BW.view || []).filter(hasLL).map(r => ({ k: r.ist + '|' + r.teams[0], lat: r.lat, lon: r.lon, color: STATUS_COL[r.state], title: r.ist + ' ' + r.town, html: taskHtml(r) })),
    // the box beside a job clicked on the map: the task, then who and which day for each part still to do
    info: k => { const r = byIst(k); return r ? taskHtml(r) : ''; },
    parts: k => { const r = byIst(k); return r ? toDo(r).map(t => r.ist + '|' + t) : [k]; },
    partLabel: k => { const t = k.split('|')[1]; return '<span class="wk" data-team="' + esc(t) + '">' + esc(TEAMWORD[t] || t) + '</span>'; },
    statusLegend: () => ['over', 'today', 'soon', 'ok'].map(k => '<span><i style="background:' + STATUS_COL[k] + '"></i>' + STATE[k] + (k === 'soon' ? ' (5 working days)' : '') + '</span>').join(''),
    short: j => j.r.ist + ' ' + TEAMWORD[j.team].toLowerCase() + ', ' + titleCase(j.r.town),
    town: j => j ? titleCase(j.r.town) : '',
    stopHtml: j => '<b>' + esc(j.r.ist) + '</b> ' + esc(titleCase(j.r.town)) + ', ' + esc([j.r.num, titleCase(j.r.street)].filter(Boolean).join(' ')) + ' <span class="mute">' + esc(j.r.pc) + '</span><div class="sub">' + esc(itemsTxt(j.its)) + ', about ' + (Math.round(j.mins / 30) / 2) + ' h</div>',
    text: j => j.r.ist + ' ' + [j.r.num, titleCase(j.r.street), titleCase(j.r.town)].filter(Boolean).join(' ') + ' ' + j.r.pc + ': ' + itemsTxt(j.its),
    rowHeads: ['Task', 'Work', 'Hours (about)', 'Customer', 'Address', 'Post code', 'Required by'],
    rowCells: j => [j.r.ist, itemsTxt(j.its), Math.round(j.mins / 30) / 2, j.r.cust, [j.r.num, j.r.street, j.r.town].filter(Boolean).join(' '), j.r.pc, j.r.req ? SH.fmt(j.r.req) : ''],
    planFile: 'Build work plan',
    afterDraw: () => drawPoles(),
    highlight: k => { const r = byIst(k); if (r) highlight(r); },
    redraw: () => render(true),
    buf: () => BW.buf, file: () => BW.file, dynCol: /^planned completion date 1$/i,
    // Planned Completion Date 1 is when the last of a task's work is done, once all of it is planned.
    dynDates: P => {
      const m = new Map();
      for (const r of BW.rows) {
        const ds = toDo(r).map(t => { const l = P.at.get(r.ist + '|' + t); return l ? l[l.length - 1].iso : null; }); // parts already done don't count
        if (ds.length && ds.every(Boolean)) m.set(r.ist, ds.sort().pop());
      }
      return m;
    }
  });
  ctl.bindTable($('#bwT'));

  /* ---------- poling job sheets: pole sizes, then a PDF for the poling team ---------- */
  const SIZES = LS.get('ew.polesizes', {}); // pole sizes by task (IST), kept on this computer
  const poleCount = j => Math.max(1, Math.round(j.its.reduce((n, i) => n + (+i.qty || 1), 0)));
  const poleRoutes = () => { const P = ctl.plan(), d = ctl.day(); return P ? P.routes.filter(r => r.p.role === 'Poling' && (!d || r.iso === d)) : []; };
  const poleStops = () => { const out = []; poleRoutes().forEach(r => r.stops.forEach(s => { if (!s.cont) out.push([r, s]); })); return out; };
  function poleCountText() {
    const st = poleStops(); let filled = 0, total = 0;
    st.forEach(([, s]) => { const n = poleCount(s.j), v = SIZES[s.j.r.ist] || []; total += n; filled += v.slice(0, n).filter(Boolean).length; });
    $('#bwPoleN').textContent = st.length ? filled + ' of ' + total + ' pole size' + (total === 1 ? '' : 's') + ' filled in' + (ctl.day() ? ' for ' + SH.fmt(SH.fromIso(ctl.day())) : '') + '. Any left blank get a line to write on.' : 'No poling planned' + (ctl.day() ? ' on ' + SH.fmt(SH.fromIso(ctl.day())) : '') + '.';
  }
  function drawPoles() {
    const P = ctl.plan(), sec = $('#bwPoles');
    sec.hidden = !P || !P.routes.some(r => r.p.role === 'Poling'); if (sec.hidden) return;
    const st = poleStops();
    $('#bwPoleT').innerHTML = '<thead><tr><th>Day</th><th>Team</th><th class="n">Stop</th><th>Job</th><th>Pole sizes</th></tr></thead><tbody>' + st.map(([r, s]) => {
      const j = s.j, n = poleCount(j), v = SIZES[j.r.ist] || [];
      return '<tr><td class="nw">' + esc(SH.fmt(SH.fromIso(r.iso))) + '</td><td>' + esc(r.p.name) + '</td><td class="n">' + s.n + '</td><td><b>' + esc(j.r.ist) + '</b> ' + esc(titleCase(j.r.town)) + '<div class="sub">' + esc(itemsTxt(j.its)) + '</div></td><td><div class="psz">' +
        Array.from({ length: n }, (_, k) => '<label>' + (n > 1 ? 'Pole ' + (k + 1) : 'Size') + '<input type="text" list="poleSizes" maxlength="30" autocomplete="off" placeholder="e.g. 9m medium" data-ist="' + esc(j.r.ist) + '" data-n="' + k + '" value="' + esc(v[k] || '') + '"></label>').join('') + '</div></td></tr>';
    }).join('') + '</tbody>';
    poleCountText();
  }
  $('#bwPoleT').addEventListener('input', e => { const i = e.target.closest('[data-ist]'); if (!i) return; const a = SIZES[i.dataset.ist] = SIZES[i.dataset.ist] || []; a[+i.dataset.n] = i.value.trim(); LS.set('ew.polesizes', SIZES); poleCountText(); });
  const f5 = v => v.toFixed(5);
  const gmap = ll => 'https://www.google.com/maps/search/?api=1&query=' + f5(ll[0]) + ',' + f5(ll[1]);
  // The day's run in Google Maps: from home (or last night's stop) through each job, and home again if the run ends that day
  const gdir = r => {
    const ll = v => f5(v[0]) + ',' + f5(v[1]), pts = r.stops.map(s => ll(s.j.ll)), home = r.p.ll ? ll(r.p.ll) : '';
    const dest = r.goesHome && home ? home : pts[pts.length - 1], way = r.goesHome && home ? pts : pts.slice(0, -1);
    return 'https://www.google.com/maps/dir/?api=1' + (r.fromHome ? (home ? '&origin=' + home : '') : '&origin=' + ll(r.from)) + '&destination=' + dest + (way.length ? '&waypoints=' + way.join('%7C') : '') + '&travelmode=driving';
  };
  async function polePdf() {
    const rs = poleRoutes(); if (!rs.length) { toast('There\'s no poling planned' + (ctl.day() ? ' on that day' : '') + '.'); return; }
    const btn = $('#bwPolePdf'); btn.disabled = true; toast('Making the PDF, with a map of each run…');
    const doc = PDFW.create(), logo = await PDFW.logo(), M = 40, PH = doc.H, R = doc.W - M, CW = R - M, INK = '#0a0a0a', MUTE = '#50566e', BLUE = '#1f4fd1', NAVY = '#08082A';
    const made = new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const longDay = iso => SH.fromIso(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
    const sizesTxt = j => { const n = poleCount(j), v = SIZES[j.r.ist] || []; return Array.from({ length: n }, (_, k) => v[k] || '____').join(', '); };
    const addrTxt = j => [j.r.num, titleCase(j.r.street)].filter(Boolean).join(' ') + ', ' + titleCase(j.r.town) + '  ' + j.r.pc;
    function top(title, sub) {
      doc.page();
      if (logo) doc.image(logo, M, 32, 118);
      doc.text(R - doc.width(title, 15, true), 34, title, { size: 15, bold: true, color: INK });
      if (sub) doc.text(R - doc.width(sub, 10), 53, sub, { size: 10, color: MUTE });
      ['#52B2B2', '#3D7FCD', '#304BDA', '#3A09EE'].forEach((c, i) => doc.rect(M + i * CW / 4, 70, CW / 4 + 0.5, 2.5, { fill: c }));
      return 86;
    }
    // A map of one or more runs, with each run's line and numbered stops drawn on top
    async function mapBlock(y, h, runs) {
      const pts = []; runs.forEach(({ r }) => { if (r.p.ll && (r.fromHome || r.goesHome)) pts.push(r.p.ll); pts.push(r.from); r.stops.forEach(s => pts.push(s.j.ll)); });
      const shot = await PDFMAP.shot(pts, 1000, Math.round(1000 * h / CW));
      let proj;
      if (shot) { doc.image(shot.img, M, y, CW); proj = shot.proj; }
      else {
        const pl = PDFMAP.plain(pts, CW / h); proj = pl.proj;
        doc.rect(M, y, CW, h, { fill: '#eef1f6' });
        pl.towns.forEach(t => { const [fx, fy] = proj([t[1], t[2]]); doc.circle(M + fx * CW, y + fy * h, 1.3, { fill: '#9aa0b4' }); doc.text(M + fx * CW + 3, y + fy * h - 4, t[0], { size: 7, color: '#7a8094' }); });
      }
      doc.rect(M, y, CW, h, { stroke: '#c9ccd8', w: 0.6 });
      const P = ll => { const [fx, fy] = proj(ll); return [M + fx * CW, y + fy * h]; };
      runs.forEach(({ r, color }) => doc.poly([r.from, ...r.stops.map(s => s.j.ll), ...(r.goesHome && r.p.ll ? [r.p.ll] : [])].map(P), { w: 2.2, color }));
      const homes = new Set();
      runs.forEach(({ r }) => { if (!r.p.ll || homes.has(r.p.id) || !(r.fromHome || r.goesHome)) return; homes.add(r.p.id); const [hx, hy] = P(r.p.ll); doc.rect(hx - 5, hy - 5, 10, 10, { fill: '#ffffff', stroke: NAVY, w: 1.6 }); const ht = r.p.name + ' (home)', htw = doc.width(ht, 7.5, true); doc.text(hx + 8 + htw > R - 4 ? hx - 8 - htw : hx + 8, hy - 5, ht, { size: 7.5, bold: true, color: NAVY }); });
      if (runs.length === 1 && !runs[0].r.fromHome) { const r = runs[0].r, [sx, sy] = P(r.from); doc.rect(sx - 5, sy - 5, 10, 10, { fill: '#ffffff', stroke: NAVY, w: 1.6 }); const st = 'Start: stayed out near ' + titleCase(r.fromJ.r.town), stw = doc.width(st, 7.5, true); doc.text(sx + 8 + stw > R - 4 ? sx - 8 - stw : sx + 8, sy + 3, st, { size: 7.5, bold: true, color: NAVY }); }
      runs.forEach(({ r, color, label }) => r.stops.forEach(s => { const [px, py] = P(s.j.ll), t = label(r, s), tw = doc.width(t, 8, true), rad = Math.max(7.5, tw / 2 + 3); doc.circleS(px, py, rad, { fill: color, stroke: '#ffffff', w: 1.4 }); doc.text(px - tw / 2, py - 4.2, t, { size: 8, bold: true, color: '#ffffff' }); }));
      if (shot) doc.text(M, y + h + 3, shot.credit, { size: 6.5, color: MUTE });
      return y + h + 24;
    }
    try {
      // 1. When there's more than one run: the whole plan on one map, then the whole plan as a list
      const days = [...new Set(rs.map(r => r.iso))];
      if (rs.length > 1) {
        let y = top('Poling plan', days.length > 1 ? SH.fmt(SH.fromIso(days[0])) + ' to ' + SH.fmt(SH.fromIso(days[days.length - 1])) : longDay(days[0]));
        const all = []; rs.forEach(r => r.stops.forEach(s => { if (!s.cont) all.push([r, s]); }));
        const poles = all.reduce((n, [, s]) => n + poleCount(s.j), 0), teams = [...new Set(rs.map(r => r.p.name))];
        doc.text(M, y, 'The whole poling plan', { size: 18, bold: true, color: INK }); y += 25;
        doc.text(M, y, all.length + ' job' + (all.length === 1 ? '' : 's') + ' · ' + poles + ' pole' + (poles === 1 ? '' : 's') + ' · ' + days.length + ' day' + (days.length === 1 ? '' : 's') + ' · ' + teams.join(', '), { size: 11, color: INK }); y += 20;
        const dayCol = iso => PLAN_COL[days.indexOf(iso) % PLAN_COL.length];
        const num = new Map(); all.forEach(([, s], i) => num.set(s, String(i + 1)));
        y = await mapBlock(y, 300, rs.map(r => ({ r, color: dayCol(r.iso), label: (r, s) => num.get(s) || '' })));
        let lx = M; days.forEach(d => { const t = SH.fmt(SH.fromIso(d)), tw = doc.width(t, 8.5); if (lx + tw + 22 > R) { lx = M; y += 13; } doc.circle(lx + 4, y + 4.5, 4, { fill: dayCol(d) }); doc.text(lx + 11, y, t, { size: 8.5, color: INK }); lx += tw + 24; }); y += 20;
        // the list
        const cols = [['#', 20], ['Day', 58], ['Arrive', 34], ['Team', 62], ['Job', 160], ['Poles', 135], ['Needed by', 46]];
        const head = yy => { let x = M; doc.rect(M, yy - 3, CW, 16, { fill: '#eef0f7' }); cols.forEach(([t, w]) => { doc.text(x + 3, yy, t, { size: 8, bold: true, color: MUTE }); x += w; }); return yy + 17; };
        y = head(y);
        for (const [r, s] of all) {
          const j = s.j, jobL = doc.wrap(j.r.ist + ' ' + titleCase(j.r.town) + ', ' + [j.r.num, titleCase(j.r.street)].filter(Boolean).join(' '), 8.5, 154), poleL = doc.wrap(poleCount(j) + ': ' + sizesTxt(j), 8.5, 129);
          const rh = Math.max(jobL.length, poleL.length) * 11 + 6;
          if (y + rh > PH - 50) { y = top('Poling plan', 'continued'); y = head(y); }
          const late = j.due && r.iso > j.due, cells = [[num.get(s)], [SH.fmt(SH.fromIso(r.iso))], [hhmm(roundTo5(s.arr))], doc.wrap(r.p.name, 8.5, 58), jobL, poleL, [j.due ? SH.fmt(SH.fromIso(j.due), { weekday: undefined }) : '']];
          let x = M; cells.forEach((lines, ci) => { lines.forEach((l, li) => doc.text(x + (ci === 0 ? 9 : 3), y + li * 11, l, { size: 8.5, bold: ci === 0, color: ci === 6 && late ? '#B3261E' : INK })); x += cols[ci][1]; });
          doc.circle(M + 4, y + 4.5, 2.6, { fill: dayCol(r.iso) });
          y += rh; doc.line(M, y - 3, R, y - 3, { w: 0.4, color: '#e1e3ec' });
        }
      }
      // 2. A page for each team and day: its map, then each job
      for (const r of rs) {
        let y = top('Poling job sheet', r.p.name);
        doc.text(M, y, longDay(r.iso), { size: 18, bold: true, color: INK }); y += 25;
        const poles = r.stops.filter(s => !s.cont).reduce((n, s) => n + poleCount(s.j), 0);
        doc.text(M, y, r.p.name + ' · ' + r.stops.length + ' job' + (r.stops.length === 1 ? '' : 's') + ' · ' + poles + ' pole' + (poles === 1 ? '' : 's') + ' · about ' + Math.round(r.km) + ' km driving', { size: 11, color: INK }); y += 15;
        doc.text(M, y, (r.fromHome ? 'Leave home about ' : 'Carry on from ' + titleCase(r.fromJ.r.town) + ', leave about ') + hhmm(roundTo5(r.leave)) + ' · first job ' + hhmm(roundTo5(r.stops[0].arr)) + ' · done about ' + hhmm(roundTo5(r.done)) + (r.goesHome ? ' · home about ' + hhmm(roundTo5(r.end)) : ' · stay out'), { size: 10, color: MUTE });
        y += 15; const lt = 'Open the whole run in Google Maps', lw = doc.text(M, y, lt, { size: 10, bold: true, color: BLUE, underline: true }); doc.link(M, y - 3, lw, 16, gdir(r)); y += 18;
        y = await mapBlock(y, 230, [{ r, color: BLUE, label: (r, s) => String(s.n) }]);
        for (const s of r.stops) {
          const j = s.j, n = s.cont ? 0 : poleCount(j), sz = SIZES[j.r.ist] || [], civ = j.r.items.filter(i => i.team !== 'Poling'), x = M + 34, tw = R - x;
          const work = doc.wrap('Work: ' + itemsTxt(j.its), 10, tw), civL = civ.length ? doc.wrap('Civils also needed here: ' + itemsTxt(civ), 9, tw) : [];
          const h = 18 + 15 + 13 + work.length * 13 + 4 + Math.ceil(n / 2) * 20 + civL.length * 12 + (TTRO_ON && TT[j.r.ist] ? 12 : 0) + (PM[j.r.ist] ? 12 : 0) + 18 + 20 + 12;
          if (y + h > PH - 50) { y = top('Poling job sheet', r.p.name); doc.text(M, y, longDay(r.iso) + ' (continued)', { size: 14, bold: true, color: INK }); y += 24; }
          doc.circle(M + 12, y + 8, 11, { fill: BLUE }); const nt = String(s.n); doc.text(M + 12 - doc.width(nt, 11, true) / 2, y + 3, nt, { size: 11, bold: true, color: '#ffffff' });
          doc.text(x, y, hhmm(roundTo5(s.arr)) + '    ' + j.r.ist + (s.cont ? '    (carrying on from the day before)' : ''), { size: 13, bold: true, color: INK });
          if (j.due) { const late = r.iso > j.due, need = 'Needed by ' + SH.fmt(SH.fromIso(j.due)); doc.text(R - doc.width(need, 10, true), y + 2, need, { size: 10, bold: true, color: late ? '#B3261E' : MUTE }); }
          y += 18;
          doc.text(x, y, addrTxt(j), { size: 11, color: INK }); y += 15;
          doc.text(x, y, 'Customer: ' + j.r.cust, { size: 10, color: MUTE }); y += 13;
          work.forEach(l => { doc.text(x, y, l, { size: 10, color: INK }); y += 13; }); y += 4;
          for (let k = 0; k < n; k++) {
            const c = k % 2, cx = x + c * 240; if (k && !c) y += 20;
            const lab = (n > 1 ? 'Pole ' + (k + 1) : 'Pole size') + ':', lbw = doc.width(lab, 10, true) + 6;
            doc.text(cx, y, lab, { size: 10, bold: true, color: INK });
            if (sz[k]) doc.text(cx + lbw, y - 1, sz[k], { size: 11, bold: true, color: INK }); else doc.line(cx + lbw, y + 11, cx + 210, y + 11, { w: 0.6, color: '#8a90a6' });
          }
          if (n) y += 20;
          civL.forEach(l => { doc.text(x, y, l, { size: 9, color: MUTE }); y += 12; });
          if (PM[j.r.ist]) { doc.text(x, y, 'Permit/Public: ' + PM[j.r.ist], { size: 9, bold: true, color: INK }); y += 12; }
          if (TTRO_ON && TT[j.r.ist]) { const w = ttWin(j.r); doc.text(x, y, 'TTRO: ' + ttWord(j.r).replace(/^TTRO /, '') + (w ? ', ' + ttDates(w) : ''), { size: 9, bold: true, color: '#9A6700' }); y += 12; }
          const ml = 'Open in Google Maps', mw = doc.text(x, y, ml, { size: 10, bold: true, color: BLUE, underline: true }); doc.link(x, y - 3, mw, 16, gmap(j.ll));
          doc.text(x + mw + 12, y + 1, f5(j.ll[0]) + ', ' + f5(j.ll[1]), { size: 9, color: MUTE }); y += 20;
          doc.text(x, y, 'Notes:', { size: 9, color: MUTE }); doc.line(x + 34, y + 9, R, y + 9, { w: 0.5, color: '#b9bccb' }); y += 20;
          doc.line(M, y, R, y, { w: 0.5, color: '#d9dbe8' }); y += 12;
        }
      }
      const N = doc.count();
      for (let i = 0; i < N; i++) { doc.goto(i); doc.text(M, PH - 30, 'Electricityworx · Poling ' + (i === 0 && rs.length > 1 ? 'plan' : 'job sheets') + ' · made ' + made + ' · page ' + (i + 1) + ' of ' + N, { size: 8, color: MUTE }); }
      await save('Poling job sheets ' + (ctl.day() || 'all days') + '.pdf', new Blob([doc.bytes()], { type: 'application/pdf' }));
    } finally { PDFMAP.stop(); btn.disabled = false; }
  }
  $('#bwPolePdf').addEventListener('click', () => polePdf().catch(e => toast('Couldn\'t make the PDF (' + (e && e.message || 'error') + ').')));
  const planCell = r => r.teams.map(t => { const k = r.ist + '|' + t, d = isDone(r, t);
    return '<div class="part' + (d ? ' done' : '') + '"><span class="wk" data-team="' + t + '">' + TEAMWORD[t] + '</span><div>' + (d ? '<span class="dnw">Done ' + esc(SH.fmt(SH.fromIso(DN[r.ist][t]))) + '</span>' : ctl.cell(k)) +
      '<label class="dnt"><input type="checkbox" data-dn="' + esc(k) + '"' + (d ? ' checked' : '') + ' aria-label="' + esc(TEAMWORD[t]) + ' done on ' + esc(r.ist) + '"> ' + esc(TEAMWORD[t]) + ' done</label></div></div>'; }).join('');

  const teamOf = w => /pole/i.test(w) ? 'Poling' : 'Civils';
  function parse(x) {
    const H = x.heads, c = re => SH.col(H, re);
    const C = { ist: c(/^name$/i), status: c(/status reason/i), cust: c(/^customer$/i), num: c(/building number/i), street: c(/^street/i), town: c(/town|city/i), pc: c(/post ?code/i), lat: c(/latitude/i), lon: c(/longitude/i), req: c(/required completion date/i), plan: c(/planned completion date/i), owner: c(/^owner$/i) };
    if (C.ist < 0 || C.req < 0) throw new Error('This doesn\'t look like the build work export. It needs the Name and Required Completion Date columns.');
    const works = [];
    H.forEach((h, i) => { const m = /^planned work\s*(\d+)/i.exec(h); if (m) works.push({ i, n: +m[1], q: H.findIndex(x => new RegExp('^quantity.*\\b' + m[1] + '$', 'i').test(x)) }); });
    const g = (r, k) => C[k] < 0 ? null : r[C[k]], d = v => SH.dayOnly(SH.serial(typeof v === 'number' ? v : null, x.d1904));
    return x.rows.map(r => {
      const items = works.map(w => { const t = String(r[w.i] || '').trim(); if (!t) return null; const m = /^([A-Z]{1,4}\d{2,4})\s*-?\s*(.*)$/i.exec(t); return { code: m ? m[1].toUpperCase() : '', what: (m ? m[2] : t).trim() || t, qty: w.q >= 0 && r[w.q] != null ? +r[w.q] || 0 : 1, team: teamOf(t) }; }).filter(Boolean);
      return { ist: String(g(r, 'ist') || ''), status: String(g(r, 'status') || ''), cust: String(g(r, 'cust') || ''), num: String(g(r, 'num') ?? ''), street: String(g(r, 'street') || ''), town: String(g(r, 'town') || ''), pc: String(g(r, 'pc') || ''), lat: +g(r, 'lat'), lon: +g(r, 'lon'), req: d(g(r, 'req')), plan: d(g(r, 'plan')), items, teams: [...new Set(items.map(i => i.team))] };
    }).filter(r => r.ist);
  }

  function compute() {
    const T = SH.today();
    for (const r of BW.rows) {
      r.left = r.req ? SH.workBetween(T, r.req) : null;
      r.state = !r.req ? 'ok' : r.req < T ? 'over' : +r.req === +T ? 'today' : r.left <= 5 ? 'soon' : 'ok';
      r.planState = !r.plan ? 'noplan' : r.req && r.plan > r.req ? 'late' : r.plan < T ? 'passed' : 'ok';
    }
  }
  const STATE = { over: 'Past required date', today: 'Required today', soon: 'Required soon', ok: 'On track' };
  const pill = r => '<span class="pill" style="--pc:' + STATUS_COL[r.state] + '">' + STATE[r.state] + '</span>';
  const leftTxt = r => r.left == null ? '' : r.left < 0 ? Math.abs(r.left) + ' working day' + (r.left === -1 ? '' : 's') + ' late' : r.left === 0 ? 'today' : r.left + ' working day' + (r.left === 1 ? '' : 's') + ' left';
  const planTxt = r => r.planState === 'noplan' ? '<span class="warn">Not planned</span>' : (r.planState === 'late' ? '<span class="warn">' + esc(SH.fmt(r.plan)) + ', after the required date</span>' : esc(SH.fmt(r.plan)) + (r.planState === 'passed' ? ' <span class="mute">(date passed)</span>' : ''));
  const addr = r => esc([r.num, r.street].filter(Boolean).join(' ')) + ', ' + esc(r.town) + ' <span class="mute">' + esc(r.pc) + '</span>';
  const workTxt = r => r.items.map(i => '<span class="wk' + (isDone(r, i.team) ? ' done' : '') + '" data-team="' + i.team + '"' + (isDone(r, i.team) ? ' title="Done"' : '') + '>' + esc(i.code ? i.code + ' ' : '') + esc(i.what) + (i.qty && i.qty !== 1 ? ' ×' + esc(i.qty) : '') + '</span>').join('');

  function filtered() {
    const q = $('#bwQ').value.trim().toLowerCase(), show = $('#bwShow').value, team = $('#bwTeam').value;
    return BW.rows.filter(r => {
      if (q && !(r.ist + ' ' + r.cust + ' ' + r.street + ' ' + r.town + ' ' + r.pc + ' ' + r.items.map(i => i.code + ' ' + i.what).join(' ')).toLowerCase().includes(q)) return false;
      if (team && !toDo(r).includes(team)) return false;
      if (show === 'pdone') return partDone(r);
      if (show === 'over') return r.state === 'over';
      if (show === 'soon') return r.state === 'today' || r.state === 'soon';
      if (show === 'noplan') return r.planState === 'noplan';
      if (show === 'late') return r.planState === 'late';
      if (show === 'ttro') return !!ttHold(r);
      if (show === 'permit') return PM[r.ist] === 'Permit';
      if (show === 'public') return PM[r.ist] === 'Public';
      if (show === 'pmnone') return !PM[r.ist];
      return true;
    });
  }

  function render(noPlan) {
    const has = BW.rows.length > 0;
    $('#bwEmpty').hidden = has; $('#bwBody').hidden = !has; $('#bwStats').hidden = !has;
    if (!has) return;
    compute();
    if (!noPlan) ctl.run();
    const all = BW.rows, over = all.filter(r => r.state === 'over').length, np = all.filter(r => r.planState === 'noplan').length, late = all.filter(r => r.planState === 'late').length;
    const poles = all.reduce((s, r) => s + r.items.filter(i => /pole/i.test(i.what) && !isDone(r, i.team)).reduce((a, i) => a + (i.qty || 0), 0), 0), pd = all.filter(partDone).length;
    $('#bwLede').textContent = all.length + ' task' + (all.length === 1 ? '' : 's') + ' waiting on build work: ' + all.filter(r => toDo(r).includes('Poling')).length + ' with poling to do and ' + all.filter(r => toDo(r).includes('Civils')).length + ' with civils to do.' + (pd ? ' ' + pd + ' part done, waiting on the rest.' : '');
    $('#bwStats').innerHTML = [['over', over, 'past the required date'], ['noplan', np, 'not planned'], ['late', late, 'planned too late'], ...(TTRO_ON ? [['ttro', all.filter(r => ttHold(r)).length, 'waiting on a TTRO']] : []), ['pdone', pd, 'part done, waiting on the rest'], ['', poles, 'poles to erect']]
      .map(([k, v, l]) => '<button type="button" class="ph-stat' + (v && k ? ' hot' : '') + '"' + (k ? ' data-show="' + k + '"' : ' disabled') + '><b>' + v + '</b><span>' + l + '</span></button>').join('');
    // work summary
    const sum = new Map();
    for (const r of all) for (const i of r.items) { if (isDone(r, i.team)) continue; const k = (i.code || '') + '|' + i.what; const s = sum.get(k) || { code: i.code, what: i.what, team: i.team, tasks: 0, qty: 0, first: null, over: 0 }; s.tasks++; s.qty += i.qty || 0; if (r.req && (!s.first || r.req < s.first)) s.first = r.req; if (r.state === 'over') s.over++; sum.set(k, s); }
    BW.sumSt.redraw = render;
    sortTable($('#bwSum'), [
      { k: 'what', t: 'Work', v: s => s.code + s.what, h: s => '<b>' + esc(s.code) + '</b> ' + esc(s.what) },
      { k: 'team', t: 'Team', v: s => s.team, h: s => esc(s.team) },
      { k: 'tasks', t: 'Tasks', n: 1, v: s => s.tasks, h: s => String(s.tasks) },
      { k: 'qty', t: 'Quantity', n: 1, v: s => s.qty, h: s => String(s.qty) },
      { k: 'over', t: 'Past required date', n: 1, v: s => s.over, h: s => s.over ? '<span class="warn">' + s.over + '</span>' : '0' },
      { k: 'first', t: 'Earliest required', v: s => s.first ? +s.first : 9e15, h: s => esc(SH.fmt(s.first)) },
      { k: 'hrs', t: 'Hours each', n: 1, v: s => hrsOf(s), h: s => '<input type="number" class="hrs" min="0.25" max="40" step="0.25" value="' + hrsOf(s) + '" data-hk="' + esc(hKey(s)) + '" aria-label="Hours for each ' + esc(s.what) + '">' }
    ], [...sum.values()], BW.sumSt);
    const rows = filtered(); BW.view = rows; BW.st.redraw = render;
    sortTable($('#bwT'), [
      { k: 'req', t: 'Required by', c: 'nw', v: r => r.req ? +r.req : 9e15, h: r => '<b>' + esc(SH.fmt(r.req)) + '</b><div class="sub">' + esc(leftTxt(r)) + '</div>' },
      { k: 'state', t: 'Status', v: r => ['over', 'today', 'soon', 'ok'].indexOf(r.state), h: pill },
      { k: 'ist', t: 'Task and work', c: 'wide', v: r => r.ist, h: r => '<b>' + esc(r.ist) + '</b><div class="wks">' + workTxt(r) + '</div>' },
      { k: 'addr', t: 'Customer and address', c: 'wide', v: r => r.town + r.street, h: r => '<b>' + esc(r.cust) + '</b><div class="sub">' + addr(r) + '</div>' },
      { k: 'plan', t: 'Planned in Dynamics', v: r => r.plan ? +r.plan : 9e15, h: planTxt },
      { k: 'pm', t: 'Permit/Public', c: 'pmcell', v: r => PM[r.ist] || 'zz', h: pmCell },
      ...(TTRO_ON ? [{ k: 'ttro', t: 'TTRO', c: 'ttcell', v: r => ({ '': 9 }[ttWord(r)] ?? ['TTRO not submitted', 'TTRO rejected twice', 'TTRO rejected', 'TTRO resubmitted', 'TTRO pending', 'TTRO accepted'].indexOf(ttWord(r))), h: ttCell }] : []),
      { k: 'mine', t: 'Plan', c: 'plcell', v: r => { const t = toDo(r)[0], w = t && ctl.where(r.ist + '|' + t); return w ? w.iso : t ? 'z' : 'zz'; }, h: planCell }
    ], rows.map(r => Object.assign(r, { cls: 'st-' + r.state })), BW.st);
    BW.st.onRow = i => ctl.focus(BW.view[i] ? BW.view[i].ist + '|' + BW.view[i].teams[0] : '');
    ctl.draw();
  }
  function highlight(r) { const tr = [...$('#bwT').querySelectorAll('tbody tr')].find(t => t.textContent.includes(r.ist)); if (tr) { tr.scrollIntoView({ block: 'center', behavior: 'smooth' }); tr.classList.add('flash'); setTimeout(() => tr.classList.remove('flash'), 1600); } }

  async function load(f) {
    try {
      const buf = await f.arrayBuffer(); BW.buf = buf.slice(0); BW.file = f.name;
      const x = await readExport(buf);
      BW.rows = parse(x); ctl.clearLocks();
      $('#bwFileS').textContent = f.name + ' · ' + BW.rows.length + ' task' + (BW.rows.length === 1 ? '' : 's') + ' · loaded ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + '. Only kept until you close the page.';
      $('#bwShow').value = ''; $('#bwTeam').value = ''; render(); toast('Loaded ' + BW.rows.length + ' build work tasks');
    } catch (e) { toast(e.message || 'Couldn\'t read that file.'); }
  }
  fileLoader(pane, $('#bwFile'), load);
  ['#bwQ'].forEach(s => $(s).addEventListener('input', () => render(true)));
  ['#bwShow', '#bwTeam'].forEach(s => $(s).addEventListener('change', () => render(true)));
  $('#bwSum').addEventListener('change', e => {
    const i = e.target.closest('[data-hk]'); if (!i) return;
    const v = Math.min(40, Math.max(0.25, Math.round((+i.value || 1) * 4) / 4)); HRS[i.dataset.hk] = v; LS.set('ew.bwhours', HRS); render();
    toast('Re-planned with ' + v + ' hours each');
  });
  $('#bwStats').addEventListener('click', e => { const b = e.target.closest('[data-show]'); if (!b) return; $('#bwShow').value = b.dataset.show; render(); $('#bwT').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  $('#bwCopy').addEventListener('click', () => {
    const rows = BW.view || [];
    const t = [['Required by', 'Status', 'Planned', 'Task', 'Work', 'Customer', 'Address', 'Post code', 'Permit/Public', 'Done', ...(TTRO_ON ? ['TTRO'] : [])].join('\t'),
      ...rows.map(r => [SH.fmt(r.req), STATE[r.state] + (leftTxt(r) ? ' (' + leftTxt(r) + ')' : ''), r.plan ? SH.fmt(r.plan) : 'Not planned', r.ist, r.items.map(i => (i.code ? i.code + ' ' : '') + i.what + (i.qty !== 1 ? ' x' + i.qty : '')).join('; '), r.cust, [r.num, r.street, r.town].filter(Boolean).join(' '), r.pc, PM[r.ist] || '', r.teams.filter(t => isDone(r, t)).map(t => TEAMWORD[t] + ' ' + SH.fmt(SH.fromIso(DN[r.ist][t]))).join(', '), ...(TTRO_ON ? [(ttWord(r) || 'Not needed') + (ttWin(r) ? ', ' + ttDates(ttWin(r)) : '')] : [])].join('\t'))].join('\n');
    copyText(t, 'Copied ' + rows.length + ' build work tasks');
  });
  // TTRO choices in the table
  if (TTRO_ON) { const o = document.createElement('option'); o.value = 'ttro'; o.textContent = 'Waiting on a TTRO'; $('#bwShow').append(o); }
  // Permit/Public choices
  [['pdone', 'Part done, waiting on the rest'], ['permit', 'Permit'], ['public', 'Public'], ['pmnone', 'Permit/Public not chosen']].forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; $('#bwShow').append(o); });
  $('#bwT').addEventListener('change', e => {
    const dn = e.target.closest('[data-dn]');
    if (dn) {
      const [ist, t] = dn.dataset.dn.split('|'), r = BW.rows.find(x => x.ist === ist); if (!r) return;
      if (dn.checked) { DN[ist] = Object.assign({}, DN[ist], { [t]: SH.iso(SH.today()) }); } else if (DN[ist]) { delete DN[ist][t]; if (!Object.keys(DN[ist]).length) delete DN[ist]; }
      DN = dnClean(DN); saveDN(); render();
      const left = toDo(r).map(x => TEAMWORD[x].toLowerCase());
      toast(dn.checked ? ist + ': ' + TEAMWORD[t].toLowerCase() + ' marked done' + (left.length ? '. ' + left.join(' and ') + ' still to do, and the plan has been updated.' : '. All its build work is done, so it\'s out of the plan.') : ist + ': ' + TEAMWORD[t].toLowerCase() + ' back to do, and the plan has been updated.');
      return;
    }
    const p = e.target.closest('[data-pm]');
    if (p) { const k = p.dataset.pm; if (PMS.includes(p.value)) PM[k] = p.value; else delete PM[k]; PM = pmClean(PM); savePM(); render(true); toast(k + ': ' + (PM[k] || 'Permit/Public cleared')); return; }
    const el = e.target.closest('[data-tt]'); if (!el) return;
    const k = el.dataset.tt, f = el.dataset.f;
    if (f === 'req') { if (el.checked) TT[k] = { req: true, s1: '', s2: '', from: '', to: '' }; else delete TT[k]; }
    else if (TT[k]) { TT[k][f] = el.value; if (f === 's1' && el.value !== 'rej') TT[k].s2 = ''; }
    TT = ttClean(TT); saveTT(); render();
    const r = BW.rows.find(x => x.ist === k), h = r && ttHold(r);
    if (f === 'from' || f === 'to') { const w = r && ttWin(r); toast(w ? k + ': TTRO ' + (w.to === w.from ? 'on ' : 'from ') + ttDates(w) + (h ? '. It\'s planned within those dates once the TTRO is accepted.' : '. Planned within those dates.') : k + ': TTRO date cleared.'); return; }
    toast(f === 'req' && !el.checked ? 'No TTRO needed for ' + k + '. It\'s back in the plan.' : h ? k + ': ' + h.charAt(0).toLowerCase() + h.slice(1) + '. It\'s left out of the plan until the TTRO is accepted.' : k + ': TTRO accepted. It\'s in the plan.');
  });
  window.BUILDWORK = { load, rows: () => BW.rows };
})();
