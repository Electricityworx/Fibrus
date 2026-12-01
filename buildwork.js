/* Build work page: the "Build work required" export (poles and civils needed before an install).
   Customer details stay in memory only: nothing is saved or shared. */
(() => {
  const pane = $('#pane-build');
  const BW = { rows: [], st: { sort: 'req', dir: 1 }, sumSt: { sort: 'tasks', dir: -1 } };
  const map = MiniMap.create($('#bwMap'), i => { const r = BW.view && BW.view[i]; if (r) highlight(r); });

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

  function render() {
    const has = BW.rows.length > 0;
    $('#bwEmpty').hidden = has; $('#bwBody').hidden = !has; $('#bwStats').hidden = !has;
    if (!has) return;
    compute();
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
      { k: 'first', t: 'Earliest required', v: s => s.first ? +s.first : 9e15, h: s => esc(SH.fmt(s.first)) }
    ], [...sum.values()], BW.sumSt);
    const rows = filtered(); BW.view = rows; BW.st.redraw = render;
    sortTable($('#bwT'), [
      { k: 'req', t: 'Required by', c: 'nw', v: r => r.req ? +r.req : 9e15, h: r => '<b>' + esc(SH.fmt(r.req)) + '</b><div class="sub">' + esc(leftTxt(r)) + '</div>' },
      { k: 'state', t: 'Status', v: r => ['over', 'today', 'soon', 'ok'].indexOf(r.state), h: pill },
      { k: 'plan', t: 'Planned', c: 'nw', v: r => r.plan ? +r.plan : 9e15, h: planTxt },
      { k: 'ist', t: 'Task', c: 'nw', v: r => r.ist, h: r => '<b>' + esc(r.ist) + '</b>' },
      { k: 'work', t: 'Work', c: 'wide', v: r => r.items.map(i => i.code).join(), h: workTxt },
      { k: 'addr', t: 'Customer and address', c: 'wide', v: r => r.town + r.street, h: r => '<b>' + esc(r.cust) + '</b><div class="sub">' + addr(r) + '</div>' }
    ], rows.map(r => Object.assign(r, { cls: 'st-' + r.state })), BW.st);
    BW.st.onRow = i => map.focus(i);
    map.set(rows.map(r => ({ lat: r.lat, lon: r.lon, color: STATUS_COL[r.state], title: r.ist + ' ' + r.town, html: '<b>' + esc(r.ist) + '</b><br>' + esc(r.cust) + '<br>' + addr(r) + '<br>Required by <b>' + esc(SH.fmt(r.req)) + '</b> (' + esc(leftTxt(r)) + ')<br>Planned: ' + planTxt(r) + '<br>' + r.items.map(i => esc((i.code ? i.code + ' ' : '') + i.what + (i.qty !== 1 ? ' ×' + i.qty : ''))).join('<br>') })));
    $('#bwLegend').innerHTML = ['over', 'today', 'soon', 'ok'].map(k => '<span><i style="background:' + STATUS_COL[k] + '"></i>' + STATE[k] + (k === 'soon' ? ' (5 working days)' : '') + '</span>').join('');
  }
  function highlight(r) { const tr = [...$('#bwT').querySelectorAll('tbody tr')].find(t => t.textContent.includes(r.ist)); if (tr) { tr.scrollIntoView({ block: 'center', behavior: 'smooth' }); tr.classList.add('flash'); setTimeout(() => tr.classList.remove('flash'), 1600); } }

  async function load(f) {
    try {
      const x = await readExport(await f.arrayBuffer());
      BW.rows = parse(x);
      $('#bwFileS').textContent = f.name + ' · ' + BW.rows.length + ' task' + (BW.rows.length === 1 ? '' : 's') + ' · loaded ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + '. Only kept until you close the page.';
      $('#bwShow').value = ''; $('#bwTeam').value = ''; render(); toast('Loaded ' + BW.rows.length + ' build work tasks');
    } catch (e) { toast(e.message || 'Couldn\'t read that file.'); }
  }
  fileLoader(pane, $('#bwFile'), load);
  ['#bwQ'].forEach(s => $(s).addEventListener('input', render));
  ['#bwShow', '#bwTeam'].forEach(s => $(s).addEventListener('change', render));
  $('#bwStats').addEventListener('click', e => { const b = e.target.closest('[data-show]'); if (!b) return; $('#bwShow').value = b.dataset.show; render(); $('#bwT').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  $('#bwCopy').addEventListener('click', () => {
    const rows = BW.view || [];
    const t = [['Required by', 'Status', 'Planned', 'Task', 'Work', 'Customer', 'Address', 'Post code'].join('\t'),
      ...rows.map(r => [SH.fmt(r.req), STATE[r.state] + (leftTxt(r) ? ' (' + leftTxt(r) + ')' : ''), r.plan ? SH.fmt(r.plan) : 'Not planned', r.ist, r.items.map(i => (i.code ? i.code + ' ' : '') + i.what + (i.qty !== 1 ? ' x' + i.qty : '')).join('; '), r.cust, [r.num, r.street, r.town].filter(Boolean).join(' '), r.pc].join('\t'))].join('\n');
    copyText(t, 'Copied ' + rows.length + ' build work tasks');
  });
  window.BUILDWORK = { load, rows: () => BW.rows };
})();
