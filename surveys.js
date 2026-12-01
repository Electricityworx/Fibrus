/* Surveys page: the "Survey required" export, with each survey's SLA counted from the day it was authorised.
   The export holds customer details, so it's only kept in memory: nothing is saved or shared. */
(() => {
  const pane = $('#pane-surveys');
  const SV = { rows: [], file: '', at: null, buf: null, st: { sort: 'due', dir: 1 } };
  const opt = Object.assign({ sla: 5, count: 'work', mins: 45 }, LS.get('ew.surveys', {}));
  $('#svSla').value = opt.sla; $('#svCount').value = opt.count; $('#svMins').value = opt.mins;
  const byIst = k => SV.rows.find(r => r.ist === k);
  const hasLL = r => isFinite(r.lat) && isFinite(r.lon) && r.lat !== 0;
  const ctl = planView({
    pre: 'sv', roles: ['Survey'], noun: 'survey', nouns: 'surveys', Nouns: 'Surveys', personWord: 'surveyor', peopleWord: 'surveyors', dueWord: 'SLA date', dueWordShort: 'SLA',
    peopleOpts: { perLabel: 'Surveys a day', none: 'No surveyors yet. Add each one with their home postcode, so their day starts from home.', addLabel: 'Add surveyor' },
    has: () => SV.rows.length > 0,
    jobs: ({ from, keep }) => SV.rows.filter(r => r.state !== 'done').map(r => ({ k: r.ist, r, ll: hasLL(r) ? [r.lat, r.lon] : null, mins: +opt.mins || 45, due: r.due ? SH.iso(r.due) : null, role: 'Survey', fix: keep && r.planned && SH.iso(r.planned) >= from ? SH.iso(r.planned) : null })),
    statusPts: () => (SV.view || []).filter(hasLL).map(r => ({ k: r.ist, lat: r.lat, lon: r.lon, color: STATUS_COL[r.state], title: r.ist + ' ' + r.town, html: '<b>' + esc(r.ist) + '</b> · ' + esc(r.ord) + '<br>' + esc(r.cust) + '<br>' + addr(r) + '<br>SLA due <b>' + esc(SH.fmt(r.due)) + '</b> (' + esc(leftTxt(r) || STATE[r.state]) + ')<br>Booked: ' + bookTxt(r) })),
    statusLegend: () => ['over', 'today', 'soon', 'ok', 'done'].map(k => '<span><i style="background:' + STATUS_COL[k] + '"></i>' + STATE[k] + '</span>').join(''),
    short: j => j.r.ist + ' ' + j.r.town,
    town: j => j ? titleCase(j.r.town) : '',
    stopHtml: j => '<b>' + esc(j.r.ist) + '</b> ' + esc(titleCase(j.r.town)) + ', ' + esc([j.r.num, titleCase(j.r.street)].filter(Boolean).join(' ')) + ' <span class="mute">' + esc(j.r.pc) + '</span>',
    text: j => j.r.ist + ' ' + [j.r.num, titleCase(j.r.street), titleCase(j.r.town)].filter(Boolean).join(' ') + ' ' + j.r.pc + ' (' + j.r.cust + ')',
    rowHeads: ['Survey', 'ORD', 'Customer', 'Address', 'Post code', 'SLA due'],
    rowCells: j => [j.r.ist, j.r.ord, j.r.cust, [j.r.num, j.r.street, j.r.town].filter(Boolean).join(' '), j.r.pc, j.r.due ? SH.fmt(j.r.due) : ''],
    planFile: 'Survey plan',
    highlight: k => { const r = byIst(k); if (r) highlight(r); },
    redraw: () => render(true),
    buf: () => SV.buf, file: () => SV.file, dynCol: /^planned survey date$/i,
    dynDates: P => { const m = new Map(); for (const r of P.routes) for (const s of r.stops) if (!s.cont && !m.has(s.j.k)) m.set(s.j.k, r.iso); return m; }
  });
  ctl.bindTable($('#svT'));

  function parse(x) {
    const H = x.heads, c = re => SH.col(H, re);
    const C = {
      ist: c(/^name$/i), ord: c(/order ref/i), status: c(/status reason/i), olt: c(/^olt/i), num: c(/building number/i),
      street: c(/^street/i), town: c(/town|city/i), pc: c(/post ?code/i), created: c(/^created on$/i), auth: c(/authori[sz]/i),
      planned: c(/planned survey date/i), contacted: c(/customer contacted/i), cust: c(/^customer$/i), outcome: c(/survey outcome/i),
      installer: c(/assigned installer/i), modBy: c(/modified by/i), lat: c(/latitude/i), lon: c(/longitude/i)
    };
    if (C.ist < 0 || (C.created < 0 && C.auth < 0)) throw new Error('This doesn\'t look like the survey export. It needs the Name and Created On columns.');
    const g = (r, k) => C[k] < 0 ? null : r[C[k]];
    const d = v => SH.serial(typeof v === 'number' ? v : null, x.d1904);
    return x.rows.map(r => {
      const auth = d(g(r, 'auth')) || d(g(r, 'created'));
      return {
        ist: String(g(r, 'ist') || ''), ord: String(g(r, 'ord') || ''), status: String(g(r, 'status') || ''), olt: String(g(r, 'olt') || ''),
        num: String(g(r, 'num') ?? ''), street: String(g(r, 'street') || ''), town: String(g(r, 'town') || ''), pc: String(g(r, 'pc') || ''),
        authAt: auth, auth: SH.dayOnly(auth), authFrom: C.auth >= 0 ? 'auth' : 'created',
        planned: SH.dayOnly(d(g(r, 'planned'))), contacted: String(g(r, 'contacted') || ''), cust: String(g(r, 'cust') || ''),
        outcome: String(g(r, 'outcome') || ''), installer: String(g(r, 'installer') || ''), modBy: String(g(r, 'modBy') || ''),
        lat: +g(r, 'lat'), lon: +g(r, 'lon')
      };
    }).filter(r => r.ist);
  }

  function compute() {
    const T = SH.today(), n = Math.max(1, +opt.sla || 5);
    for (const r of SV.rows) {
      r.due = r.auth ? (opt.count === 'cal' ? SH.addDays(r.auth, n) : SH.addWork(r.auth, n)) : null;
      r.left = r.due ? (opt.count === 'cal' ? Math.round((r.due - T) / 864e5) : SH.workBetween(T, r.due)) : null;
      r.state = r.outcome ? 'done' : !r.due ? 'ok' : r.due < T ? 'over' : +r.due === +T ? 'today' : r.left <= 2 ? 'soon' : 'ok';
      r.book = !r.planned ? 'nobook' : r.due && r.planned > r.due ? 'late' : r.planned < T && !r.outcome ? 'passed' : 'ok';
    }
  }

  const STATE = { over: 'Over SLA', today: 'Due today', soon: 'Due soon', ok: 'On track', done: 'Outcome in' };
  const pill = r => '<span class="pill" style="--pc:' + STATUS_COL[r.state] + '">' + STATE[r.state] + '</span>';
  const leftTxt = r => r.state === 'done' ? '' : r.left == null ? '' : r.left < 0 ? Math.abs(r.left) + (opt.count === 'cal' ? ' day' : ' working day') + (Math.abs(r.left) === 1 ? '' : 's') + ' over' : r.left === 0 ? 'today' : r.left + ' left';
  const bookTxt = r => r.book === 'nobook' ? '<span class="warn">Not booked</span>' : (r.book === 'late' ? '<span class="warn">' : '') + esc(SH.fmt(r.planned)) + (r.book === 'late' ? ', after the SLA</span>' : r.book === 'passed' ? ' <span class="mute">(date passed)</span>' : '');
  const addr = r => esc([r.num, r.street].filter(Boolean).join(' ')) + ', ' + esc(r.town) + ' <span class="mute">' + esc(r.pc) + '</span>';

  function filtered() {
    const q = $('#svQ').value.trim().toLowerCase(), show = $('#svShow').value;
    return SV.rows.filter(r => {
      if (q && !(r.ist + ' ' + r.ord + ' ' + r.cust + ' ' + r.street + ' ' + r.town + ' ' + r.pc + ' ' + r.olt).toLowerCase().includes(q)) return false;
      if (!show) return r.state !== 'done';
      if (show === 'nobook') return r.book === 'nobook' && r.state !== 'done';
      if (show === 'late') return r.book === 'late' && r.state !== 'done';
      return r.state === show;
    });
  }

  function render(noPlan) {
    const has = SV.rows.length > 0;
    $('#svEmpty').hidden = has; $('#svBody').hidden = !has; $('#svStats').hidden = !has;
    if (!has) return;
    compute();
    if (!noPlan) ctl.run();
    const open = SV.rows.filter(r => r.state !== 'done'), cnt = k => open.filter(r => r.state === k).length, nb = open.filter(r => r.book === 'nobook').length;
    const unit = opt.count === 'cal' ? 'calendar' : 'working';
    $('#svLede').textContent = open.length + ' open survey' + (open.length === 1 ? '' : 's') + '. The SLA is ' + opt.sla + ' ' + unit + ' days from the day ' + (SV.rows[0].authFrom === 'auth' ? 'each was authorised' : 'Fibrus authorised it (the Created On date)') + '.';
    $('#svStats').innerHTML = [['over', cnt('over'), 'over SLA'], ['today', cnt('today'), 'due today'], ['soon', cnt('soon'), 'due in the next 2 days'], ['nobook', nb, 'not booked yet']]
      .map(([k, v, l]) => '<button type="button" class="ph-stat' + (v && k !== 'soon' ? ' hot' : '') + '" data-show="' + k + '"><b>' + v + '</b><span>' + l + '</span></button>').join('');
    const rows = filtered();
    SV.view = rows;
    SV.st.redraw = render;
    sortTable($('#svT'), [
      { k: 'due', t: 'SLA due', c: 'nw', v: r => r.due ? +r.due : 9e15, h: r => '<b>' + esc(SH.fmt(r.due)) + '</b><div class="sub">' + esc(leftTxt(r)) + '</div>' },
      { k: 'state', t: 'Status', c: 'nw', v: r => ['over', 'today', 'soon', 'ok', 'done'].indexOf(r.state), h: pill },
      { k: 'ist', t: 'Survey', c: 'nw', v: r => r.ist, h: r => '<b>' + esc(r.ist) + '</b><div class="sub">' + esc(r.ord) + (r.olt ? ', ' + esc(r.olt) : '') + '</div>' },
      { k: 'addr', t: 'Customer and address', v: r => r.town + r.street, c: 'wide', h: r => '<b>' + esc(r.cust) + '</b><div class="sub">' + addr(r) + '</div>' },
      { k: 'auth', t: 'Authorised', c: 'nw', v: r => r.auth ? +r.auth : 0, h: r => esc(SH.fmt(r.auth)) },
      { k: 'book', t: 'Booked in Dynamics', v: r => r.planned ? +r.planned : 9e15, h: r => bookTxt(r) + (r.contacted ? '<div class="sub">Customer contacted: ' + esc(r.contacted) + '</div>' : '') + (r.outcome ? '<div class="sub">Outcome: ' + esc(r.outcome) + '</div>' : '') + (r.modBy ? '<div class="sub">Last changed by ' + esc(r.modBy) + '</div>' : '') },
      { k: 'plan', t: 'Plan', c: 'plcell', v: r => { const w = ctl.where(r.ist); return w ? w.iso + (w.stop ? String(w.stop.arr).padStart(5, '0') : '') : 'z'; }, h: r => r.state === 'done' ? '' : ctl.cell(r.ist) },

    ], rows.map(r => Object.assign(r, { cls: 'st-' + r.state })), SV.st);
    SV.st.onRow = i => ctl.focus(SV.view[i] ? SV.view[i].ist : '');
    ctl.draw();
  }
  function highlight(r) { const tr = [...$('#svT').querySelectorAll('tbody tr')].find(t => t.textContent.includes(r.ist)); if (tr) { tr.scrollIntoView({ block: 'center', behavior: 'smooth' }); tr.classList.add('flash'); setTimeout(() => tr.classList.remove('flash'), 1600); } }

  async function load(f) {
    try {
      const buf = await f.arrayBuffer(); SV.buf = buf.slice(0);
      const x = await readExport(buf);
      SV.rows = parse(x); SV.file = f.name; SV.at = new Date(); ctl.clearLocks();
      $('#svFileS').textContent = f.name + ' · ' + SV.rows.length + ' survey' + (SV.rows.length === 1 ? '' : 's') + ' · loaded ' + SV.at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + '. Only kept until you close the page.';
      $('#svShow').value = ''; render(); toast('Loaded ' + SV.rows.length + ' surveys');
    } catch (e) { toast(e.message || 'Couldn\'t read that file.'); }
  }
  fileLoader(pane, $('#svFile'), load);
  $('#svQ').addEventListener('input', () => render(true));
  $('#svShow').addEventListener('change', () => render(true));
  $('#svMins').addEventListener('change', () => { opt.mins = Math.min(240, Math.max(10, Math.round(+$('#svMins').value || 45))); $('#svMins').value = opt.mins; LS.set('ew.surveys', opt); render(); });
  $('#svSla').addEventListener('change', () => { opt.sla = Math.min(30, Math.max(1, Math.round(+$('#svSla').value || 5))); $('#svSla').value = opt.sla; LS.set('ew.surveys', opt); render(); });
  $('#svCount').addEventListener('change', () => { opt.count = $('#svCount').value; LS.set('ew.surveys', opt); render(); });
  $('#svStats').addEventListener('click', e => { const b = e.target.closest('[data-show]'); if (!b) return; $('#svShow').value = b.dataset.show; render(); $('#svT').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  $('#svCopy').addEventListener('click', () => {
    const rows = SV.view || [];
    const pl = r => { const w = ctl.where(r.ist); return w ? (PP[w.pid] || {}).name + ' ' + SH.fmt(SH.fromIso(w.iso)) : ''; };
    const t = [['SLA due', 'Status', 'Survey', 'ORD', 'Customer', 'Address', 'Post code', 'OLT', 'Authorised', 'Booked in Dynamics', 'Plan', 'Customer contacted', 'Outcome'].join('\t'),
      ...rows.map(r => [SH.fmt(r.due), STATE[r.state] + (leftTxt(r) ? ' (' + leftTxt(r) + ')' : ''), r.ist, r.ord, r.cust, [r.num, r.street, r.town].filter(Boolean).join(' '), r.pc, r.olt, SH.fmt(r.auth), r.planned ? SH.fmt(r.planned) : 'Not booked', pl(r), r.contacted, r.outcome].join('\t'))].join('\n');
    copyText(t, 'Copied ' + rows.length + ' surveys');
  });
  window.SURVEYS = { load, rows: () => SV.rows };
})();
