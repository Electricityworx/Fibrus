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
  const TEAMWORD = { Poling: 'Poles', Civils: 'Civils' };
  const byIst = k => BW.rows.find(r => r.ist === k.split('|')[0]);
  const partItems = (r, team) => r.items.filter(i => i.team === team);
  const itemsTxt = its => its.map(i => (i.code ? i.code + ' ' : '') + i.what + (i.qty && i.qty !== 1 ? ' ×' + i.qty : '')).join(', ');
  const ctl = planView({
    pre: 'bw', roles: ['Poling', 'Civils'], noun: 'job', nouns: 'jobs', Nouns: 'Build work', personWord: 'team', peopleWord: 'teams', dueWord: 'required date', dueWordShort: 'Needed',
    peopleOpts: { perLabel: 'Jobs a day', none: 'No build teams yet. Add your poling and civils teams with where they start from.', addLabel: 'Add team' },
    has: () => BW.rows.length > 0,
    jobs: ({ from, keep }) => BW.rows.flatMap(r => r.teams.map(team => {
      const its = partItems(r, team), mins = Math.max(30, Math.round(its.reduce((m, i) => m + (i.qty || 1) * hrsOf(i) * 60, 0)));
      return { k: r.ist + '|' + team, r, team, its, ll: hasLL(r) ? [r.lat, r.lon] : null, mins, due: r.req ? SH.iso(r.req) : null, role: team, fix: keep && r.plan && SH.iso(r.plan) >= from && (!r.req || r.plan <= r.req) ? SH.iso(r.plan) : null }; // a date after the required date gets re-planned
    })),
    statusPts: () => (BW.view || []).filter(hasLL).map(r => ({ k: r.ist + '|' + r.teams[0], lat: r.lat, lon: r.lon, color: STATUS_COL[r.state], title: r.ist + ' ' + r.town, html: '<b>' + esc(r.ist) + '</b><br>' + esc(r.cust) + '<br>' + addr(r) + '<br>Required by <b>' + esc(SH.fmt(r.req)) + '</b> (' + esc(leftTxt(r)) + ')<br>Planned in Dynamics: ' + planTxt(r) + '<br>' + r.items.map(i => esc((i.code ? i.code + ' ' : '') + i.what + (i.qty !== 1 ? ' ×' + i.qty : ''))).join('<br>') })),
    statusLegend: () => ['over', 'today', 'soon', 'ok'].map(k => '<span><i style="background:' + STATUS_COL[k] + '"></i>' + STATE[k] + (k === 'soon' ? ' (5 working days)' : '') + '</span>').join(''),
    short: j => j.r.ist + ' ' + TEAMWORD[j.team].toLowerCase() + ', ' + j.r.town,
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
        const ds = r.teams.map(t => { const l = P.at.get(r.ist + '|' + t); return l ? l[l.length - 1].iso : null; });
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
  const gdir = r => { const pts = r.stops.map(s => f5(s.j.ll[0]) + ',' + f5(s.j.ll[1])), way = pts.slice(0, -1); return 'https://www.google.com/maps/dir/?api=1' + (r.p.ll ? '&origin=' + f5(r.p.ll[0]) + ',' + f5(r.p.ll[1]) : '') + '&destination=' + pts[pts.length - 1] + (way.length ? '&waypoints=' + way.join('%7C') : '') + '&travelmode=driving'; };
  async function polePdf() {
    const rs = poleRoutes(); if (!rs.length) { toast('There\'s no poling planned' + (ctl.day() ? ' on that day' : '') + '.'); return; }
    const doc = PDFW.create(), logo = await PDFW.logo(), M = 40, PH = doc.H, R = doc.W - M, INK = '#0a0a0a', MUTE = '#50566e', BLUE = '#1f4fd1', NAVY = '#08082A';
    const made = new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    function header(r, cont) {
      doc.page();
      let y = 34;
      if (logo) doc.image(logo, M, y - 2, 118);
      const t = 'Poling job sheet'; doc.text(R - doc.width(t, 15, true), y, t, { size: 15, bold: true, color: INK });
      doc.text(R - doc.width(r.p.name, 10), y + 19, r.p.name, { size: 10, color: MUTE });
      y = 70; ['#52B2B2', '#3D7FCD', '#304BDA', '#3A09EE'].forEach((c, i) => doc.rect(M + i * (R - M) / 4, y, (R - M) / 4 + 0.5, 2.5, { fill: c }));
      y += 16;
      const dayTxt = SH.fromIso(r.iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
      doc.text(M, y, dayTxt + (cont ? ' (continued)' : ''), { size: 18, bold: true, color: INK }); y += 26;
      if (cont) return y + 4;
      const poles = r.stops.filter(s => !s.cont).reduce((n, s) => n + poleCount(s.j), 0);
      doc.text(M, y, r.p.name + ' \u00b7 ' + r.stops.length + ' job' + (r.stops.length === 1 ? '' : 's') + ' \u00b7 ' + poles + ' pole' + (poles === 1 ? '' : 's') + ' \u00b7 about ' + Math.round(r.km) + ' km driving', { size: 11, color: INK }); y += 16;
      doc.text(M, y, 'Leave home about ' + hhmm(roundTo5(r.leave)) + ' \u00b7 first job ' + hhmm(roundTo5(r.stops[0].arr)) + ' \u00b7 done about ' + hhmm(roundTo5(r.done)), { size: 10, color: MUTE }); y += 18;
      const lt = 'Open the whole run in Google Maps', w = doc.text(M, y, lt, { size: 11, bold: true, color: BLUE, underline: true }); doc.link(M, y - 3, w, 17, gdir(r));
      return y + 26;
    }
    for (const r of rs) {
      let y = header(r, false);
      for (const s of r.stops) {
        const j = s.j, n = s.cont ? 0 : poleCount(j), sz = SIZES[j.r.ist] || [], civ = j.r.items.filter(i => i.team !== 'Poling'), x = M + 34, tw = R - x;
        const work = doc.wrap('Work: ' + itemsTxt(j.its), 10, tw), civL = civ.length ? doc.wrap('Civils also needed here: ' + itemsTxt(civ), 9, tw) : [];
        const h = 18 + 15 + 13 + work.length * 13 + 4 + Math.ceil(n / 2) * 20 + civL.length * 12 + 18 + 20 + 12;
        if (y + h > PH - 50) y = header(r, true);
        doc.circle(M + 12, y + 8, 11, { fill: NAVY }); const nt = String(s.n); doc.text(M + 12 - doc.width(nt, 11, true) / 2, y + 3, nt, { size: 11, bold: true, color: '#ffffff' });
        doc.text(x, y, hhmm(roundTo5(s.arr)) + '    ' + j.r.ist + (s.cont ? '    (carrying on from the day before)' : ''), { size: 13, bold: true, color: INK });
        if (j.due) { const late = r.iso > j.due, need = 'Needed by ' + SH.fmt(SH.fromIso(j.due)); doc.text(R - doc.width(need, 10, true), y + 2, need, { size: 10, bold: true, color: late ? '#B3261E' : MUTE }); }
        y += 18;
        doc.text(x, y, [j.r.num, titleCase(j.r.street)].filter(Boolean).join(' ') + ', ' + titleCase(j.r.town) + '  ' + j.r.pc, { size: 11, color: INK }); y += 15;
        doc.text(x, y, 'Customer: ' + j.r.cust, { size: 10, color: MUTE }); y += 13;
        work.forEach(l => { doc.text(x, y, l, { size: 10, color: INK }); y += 13; }); y += 4;
        for (let k = 0; k < n; k++) {
          const c = k % 2, cx = x + c * 240; if (k && !c) y += 20;
          const lab = (n > 1 ? 'Pole ' + (k + 1) : 'Pole size') + ':', lw = doc.width(lab, 10, true) + 6;
          doc.text(cx, y, lab, { size: 10, bold: true, color: INK });
          if (sz[k]) doc.text(cx + lw, y - 1, sz[k], { size: 11, bold: true, color: INK }); else doc.line(cx + lw, y + 11, cx + 210, y + 11, { w: 0.6, color: '#8a90a6' });
        }
        if (n) y += 20;
        civL.forEach(l => { doc.text(x, y, l, { size: 9, color: MUTE }); y += 12; });
        const ml = 'Open in Google Maps', mw = doc.text(x, y, ml, { size: 10, bold: true, color: BLUE, underline: true }); doc.link(x, y - 3, mw, 16, gmap(j.ll));
        doc.text(x + mw + 12, y + 1, f5(j.ll[0]) + ', ' + f5(j.ll[1]), { size: 9, color: MUTE }); y += 20;
        doc.text(x, y, 'Notes:', { size: 9, color: MUTE }); doc.line(x + 34, y + 9, R, y + 9, { w: 0.5, color: '#b9bccb' }); y += 20;
        doc.line(M, y, R, y, { w: 0.5, color: '#d9dbe8' }); y += 12;
      }
    }
    const N = doc.count();
    for (let i = 0; i < N; i++) { doc.goto(i); doc.text(M, PH - 30, 'Electricityworx \u00b7 Poling job sheet \u00b7 made ' + made + ' \u00b7 page ' + (i + 1) + ' of ' + N, { size: 8, color: MUTE }); }
    await save('Poling job sheets ' + (ctl.day() || 'all days') + '.pdf', new Blob([doc.bytes()], { type: 'application/pdf' }));
  }
  $('#bwPolePdf').addEventListener('click', () => polePdf().catch(e => toast('Couldn\'t make the PDF (' + (e && e.message || 'error') + ').')));
  const planCell = r => r.teams.map(t => '<div class="part"><span class="wk" data-team="' + t + '">' + TEAMWORD[t] + '</span>' + ctl.cell(r.ist + '|' + t) + '</div>').join('');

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
  const workTxt = r => r.items.map(i => '<span class="wk" data-team="' + i.team + '">' + esc(i.code ? i.code + ' ' : '') + esc(i.what) + (i.qty && i.qty !== 1 ? ' ×' + esc(i.qty) : '') + '</span>').join('');

  function filtered() {
    const q = $('#bwQ').value.trim().toLowerCase(), show = $('#bwShow').value, team = $('#bwTeam').value;
    return BW.rows.filter(r => {
      if (q && !(r.ist + ' ' + r.cust + ' ' + r.street + ' ' + r.town + ' ' + r.pc + ' ' + r.items.map(i => i.code + ' ' + i.what).join(' ')).toLowerCase().includes(q)) return false;
      if (team && !r.teams.includes(team)) return false;
      if (show === 'over') return r.state === 'over';
      if (show === 'soon') return r.state === 'today' || r.state === 'soon';
      if (show === 'noplan') return r.planState === 'noplan';
      if (show === 'late') return r.planState === 'late';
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
    const poles = all.reduce((s, r) => s + r.items.filter(i => /pole/i.test(i.what)).reduce((a, i) => a + (i.qty || 0), 0), 0);
    $('#bwLede').textContent = all.length + ' task' + (all.length === 1 ? '' : 's') + ' waiting on build work: ' + all.filter(r => r.teams.includes('Poling')).length + ' with poling and ' + all.filter(r => r.teams.includes('Civils')).length + ' with civils.';
    $('#bwStats').innerHTML = [['over', over, 'past the required date'], ['noplan', np, 'not planned'], ['late', late, 'planned too late'], ['', poles, 'poles to erect']]
      .map(([k, v, l]) => '<button type="button" class="ph-stat' + (v && k ? ' hot' : '') + '"' + (k ? ' data-show="' + k + '"' : ' disabled') + '><b>' + v + '</b><span>' + l + '</span></button>').join('');
    // work summary
    const sum = new Map();
    for (const r of all) for (const i of r.items) { const k = (i.code || '') + '|' + i.what; const s = sum.get(k) || { code: i.code, what: i.what, team: i.team, tasks: 0, qty: 0, first: null, over: 0 }; s.tasks++; s.qty += i.qty || 0; if (r.req && (!s.first || r.req < s.first)) s.first = r.req; if (r.state === 'over') s.over++; sum.set(k, s); }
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
      { k: 'mine', t: 'Plan', c: 'plcell', v: r => { const w = ctl.where(r.ist + '|' + r.teams[0]); return w ? w.iso : 'z'; }, h: planCell }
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
    const t = [['Required by', 'Status', 'Planned', 'Task', 'Work', 'Customer', 'Address', 'Post code'].join('\t'),
      ...rows.map(r => [SH.fmt(r.req), STATE[r.state] + (leftTxt(r) ? ' (' + leftTxt(r) + ')' : ''), r.plan ? SH.fmt(r.plan) : 'Not planned', r.ist, r.items.map(i => (i.code ? i.code + ' ' : '') + i.what + (i.qty !== 1 ? ' x' + i.qty : '')).join('; '), r.cust, [r.num, r.street, r.town].filter(Boolean).join(' '), r.pc].join('\t'))].join('\n');
    copyText(t, 'Copied ' + rows.length + ' build work tasks');
  });
  window.BUILDWORK = { load, rows: () => BW.rows };
})();
