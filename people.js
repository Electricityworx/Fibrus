/* Surveyors and build teams: who they are, where they start from, how much they can do in a day, and their days off.
   Shared with the team like the crew list (names, home postcodes and days off only).
   Also the "Book someone off" dialog, which works for install crews too. */
const PP_ROLES = { Survey: 'Surveyor', Poling: 'Poling team', Civils: 'Civils team' };
const PP_DEF = { Survey: { per: 5 }, Poling: { per: 4 }, Civils: { per: 4 } };
const ISO_RE = /^\d{4}-\d\d-\d\d$/, HM_RE = /^\d\d:\d\d$/;
// hm('08:30') → 510 minutes comes from data.js

function ppClean(o) {
  const out = {};
  for (const [id, p] of Object.entries(o && typeof o === 'object' && !Array.isArray(o) ? o : {})) {
    if (!p || !p.name || !/^[\w-]{1,40}$/.test(id)) continue;
    const role = PP_ROLES[p.role] ? p.role : 'Survey';
    out[id] = {
      name: String(p.name).trim().slice(0, 60), role, home: String(p.home || '').trim().slice(0, 40),
      lat: isFinite(p.lat) && p.lat !== null ? +p.lat : null, lon: isFinite(p.lon) && p.lon !== null ? +p.lon : null,
      per: Math.max(1, Math.min(30, Math.round(+p.per || PP_DEF[role].per))),
      start: HM_RE.test(p.start) ? p.start : '08:00', fin: HM_RE.test(p.fin) ? p.fin : '16:30', sat: !!p.sat,
      away: p.away === undefined ? role !== 'Survey' : !!p.away, // build teams stay out overnight unless told otherwise
      off: (Array.isArray(p.off) ? p.off : []).filter(r => r && ISO_RE.test(r.from) && ISO_RE.test(r.to) && r.from <= r.to)
        .map(r => Object.assign({ from: r.from, to: r.to }, r.why ? { why: String(r.why).slice(0, 40) } : {})).slice(0, 200)
    };
  }
  return out;
}
let PP = ppClean(LS.get('ew.people', {}));
function savePP() { LS.set('ew.people', PP); teamPush('people'); window.dispatchEvent(new Event('people-changed')); }
if (window.APP) {
  APP.people = () => PP;
  APP.setPeople = o => { PP = ppClean(o); LS.set('ew.people', PP); window.dispatchEvent(new Event('people-changed')); };
}

const ppOffWhy = (p, iso) => { const r = (p.off || []).find(r => r.from <= iso && iso <= r.to); return r ? (r.why || 'Off') : ''; };
function ppWorks(p, iso) {
  const d = SH.fromIso(iso), w = d.getUTCDay();
  if (w === 0 || SH.BH.has(iso)) return false;
  if (w === 6 && !p.sat) return false;
  return !ppOffWhy(p, iso);
}
// Book one day off or back on, splitting a longer booking if needed.
function offToggle(list, iso, on, why) {
  const out = [];
  for (const r of list || []) {
    if (r.to < iso || r.from > iso) { out.push(r); continue; }
    if (r.from < iso) out.push(Object.assign({}, r, { to: SH.iso(SH.addDays(SH.fromIso(iso), -1)) }));
    if (r.to > iso) out.push(Object.assign({}, r, { from: SH.iso(SH.addDays(SH.fromIso(iso), 1)) }));
  }
  if (on) out.push({ from: iso, to: iso, why: why || 'Off' });
  return out.sort((a, b) => a.from.localeCompare(b.from));
}
// Where someone starts from: a town name or a postcode.
async function ppLocate(q) {
  const t = String(q || '').trim(); if (!t) return null;
  const town = (typeof TOWNS !== 'undefined' ? TOWNS : []).find(x => x[0].toLowerCase() === t.toLowerCase());
  if (town) return { lat: town[1], lon: town[2] };
  try { if (typeof lookup === 'function') { const r = await lookup(t); return { lat: r.lat, lon: r.lon }; } } catch (e) {}
  return null;
}
const ppNewId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fmtRange = r => r.from === r.to ? SH.fmt(SH.fromIso(r.from)) : SH.fmt(SH.fromIso(r.from)) + ' to ' + SH.fmt(SH.fromIso(r.to));
const nextWorkDays = n => { const out = []; let d = SH.today(); while (out.length < n) { if (SH.isWork(d)) out.push(SH.iso(d)); d = SH.addDays(d, 1); } return out; };

/* ---------- the people list on Surveys and Build work ---------- */
function peopleList(el, roles, opts) {
  opts = opts || {};
  function render() {
    const ids = Object.keys(PP).filter(id => roles.includes(PP[id].role)).sort((a, b) => roles.indexOf(PP[a].role) - roles.indexOf(PP[b].role) || PP[a].name.localeCompare(PP[b].name));
    const days = nextWorkDays(10), T = SH.iso(SH.today());
    const crewOpts = Object.keys(CR || {}).filter(k => !CR[k].removed).sort((a, b) => a.localeCompare(b));
    el.innerHTML = (ids.length ? '<div class="pb-table"><table class="dtable ppl"><thead><tr><th>Name</th><th>Starts from</th><th class="n">' + esc(opts.perLabel || 'A day') + '</th><th>Next two weeks <span class="mute">(tap a day to book it off)</span></th><th></th></tr></thead><tbody>' +
      ids.map(id => {
        const p = PP[id];
        return '<tr data-pid="' + id + '"><td><b>' + esc(p.name) + '</b>' + (roles.length > 1 ? '<div class="sub">' + esc(PP_ROLES[p.role]) + '</div>' : '') + '</td>' +
          '<td>' + (p.home ? esc(p.home) : '<span class="warn">Not set</span>') + (p.home && p.lat == null ? '<div class="sub warn">Place not found</div>' : '') + '<div class="sub">First job ' + esc(p.start) + ', done by ' + esc(p.fin) + (p.sat ? ', Saturdays too' : '') + (p.away ? ', stays out overnight' : '') + '</div></td>' +
          '<td class="n">' + p.per + '</td>' +
          '<td><div class="pday">' + days.map(d => { const why = ppOffWhy(p, d), x = SH.fromIso(d); return '<button type="button" class="pd' + (why ? ' off' : '') + (d === T ? ' now' : '') + '" data-day="' + d + '" aria-pressed="' + !!why + '" title="' + esc(SH.fmt(x) + (why ? ': ' + why + '. Tap to put them back on.' : ': working. Tap to book them off.')) + '"><span>' + x.toLocaleDateString('en-GB', { weekday: 'narrow', timeZone: 'UTC' }) + '</span>' + x.getUTCDate() + '</button>'; }).join('') + '</div>' +
          (() => { const up = (p.off || []).filter(r => r.to >= T && r.to > days[days.length - 1]); return up.length ? '<div class="sub">Also off: ' + up.slice(0, 3).map(r => esc(fmtRange(r))).join(', ') + (up.length > 3 ? ' and more' : '') + '</div>' : ''; })() + '</td>' +
          '<td><button type="button" class="btn sm" data-edit="' + id + '">Edit</button></td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="empty-s">' + esc(opts.none || 'Nobody added yet.') + '</p>') +
      '<form class="ppadd" data-roles="' + roles.join(',') + '">' +
      '<input type="text" name="name" placeholder="Name" aria-label="Name" required maxlength="60">' +
      '<input type="text" name="home" placeholder="Home postcode or town" aria-label="Home postcode or town" maxlength="40">' +
      (roles.length > 1 ? '<select name="role" aria-label="Team">' + roles.map(r => '<option value="' + r + '">' + PP_ROLES[r] + '</option>').join('') + '</select>' : '') +
      '<button type="submit" class="btn pri">' + esc(opts.addLabel || 'Add') + '</button>' +
      (crewOpts.length ? '<select name="copy" aria-label="Copy someone from the install crews"><option value="">Or copy from the install crews…</option>' + crewOpts.map(k => '<option>' + esc(k) + '</option>').join('') + '</select>' : '') +
      '</form>';
  }
  el.addEventListener('click', e => {
    const b = e.target.closest('.pd[data-day]');
    if (b) { const id = b.closest('[data-pid]').dataset.pid, p = PP[id], iso = b.dataset.day, on = !ppOffWhy(p, iso); p.off = offToggle(p.off, iso, on); savePP(); toast(p.name + (on ? ' booked off ' : ' back on ') + SH.fmt(SH.fromIso(iso))); return; }
    const ed = e.target.closest('[data-edit]'); if (ed) ppEdit(ed.dataset.edit);
  });
  el.addEventListener('change', e => {
    if (e.target.name !== 'copy' || !e.target.value) return;
    const c = CR[e.target.value], f = e.target.form;
    f.name.value = e.target.value; f.home.value = (c && (c.pc || (c.start && c.start.label !== 'Map pin' ? c.start.label : ''))) || '';
    if (c && c.start && isFinite(c.start.lat)) f.dataset.ll = c.start.lat + ',' + c.start.lon; else delete f.dataset.ll;
    e.target.value = '';
  });
  el.addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, name = f.name.value.trim(); if (!name) return;
    if (Object.values(PP).some(p => p.name.toLowerCase() === name.toLowerCase() && roles.includes(p.role))) { toast(name + ' is already on the list.'); return; }
    const role = f.role ? f.role.value : roles[0], home = f.home.value.trim();
    let ll = f.dataset.ll ? f.dataset.ll.split(',').map(Number) : null;
    if (!ll && home) { const r = await ppLocate(home); if (r) ll = [r.lat, r.lon]; }
    PP[ppNewId()] = ppClean({ x: { name, role, home, lat: ll ? ll[0] : null, lon: ll ? ll[1] : null, per: PP_DEF[role].per } }).x;
    savePP();
    toast('Added ' + name + (home && !ll ? '. Couldn\'t find "' + home + '": check the postcode.' : !home ? '. Add where they start from so their runs start from home.' : ''));
  });
  window.addEventListener('people-changed', render);
  render();
  return { render };
}

/* ---------- edit someone: details and time off ---------- */
let ppEditing = null;
function ppEdit(id) {
  const p = PP[id]; if (!p) return;
  ppEditing = id;
  const f = $('#ppF');
  $('#ppH').textContent = p.name;
  f.pName.value = p.name; f.pRole.value = p.role; f.pHome.value = p.home; f.pPer.value = p.per; f.pStart.value = p.start; f.pFin.value = p.fin; f.pSat.checked = p.sat; f.pAway.checked = p.away;
  $('#ppPerL').textContent = p.role === 'Survey' ? 'Surveys a day, at most' : 'Jobs a day, at most';
  const t1 = SH.iso(SH.addWork(SH.today(), 1));
  f.oFrom.value = t1; f.oTo.value = t1; f.oWhy.value = 'Holiday';
  ppOffList();
  $('#ppDlg').showModal();
}
function ppOffList() {
  const p = PP[ppEditing], T = SH.iso(SH.today()), up = (p.off || []).filter(r => r.to >= T);
  $('#ppOff').innerHTML = up.length ? up.map(r => '<li><span>' + esc(fmtRange(r)) + ' <span class="mute">' + esc(r.why || 'Off') + '</span></span><button type="button" class="linkb" data-rm="' + r.from + '|' + r.to + '">Remove</button></li>').join('') : '<li class="mute">No time off booked.</li>';
}
(() => {
  const f = $('#ppF'), dlg = $('#ppDlg');
  $('#ppOff').addEventListener('click', e => {
    const b = e.target.closest('[data-rm]'); if (!b) return;
    const [a, z] = b.dataset.rm.split('|'), p = PP[ppEditing];
    p.off = p.off.filter(r => !(r.from === a && r.to === z)); savePP(); ppOffList();
  });
  $('#ppOffAdd').addEventListener('click', () => {
    const p = PP[ppEditing], a = f.oFrom.value, z = f.oTo.value || a;
    if (!ISO_RE.test(a) || !ISO_RE.test(z) || z < a) { toast('Pick a start date, and an end date on or after it.'); return; }
    p.off = (p.off || []).concat([{ from: a, to: z, why: f.oWhy.value }]).sort((x, y) => x.from.localeCompare(y.from)); savePP(); ppOffList();
    toast(p.name + ' booked off ' + fmtRange({ from: a, to: z }));
  });
  $('#ppDel').addEventListener('click', () => { const p = PP[ppEditing]; if (!p) return; delete PP[ppEditing]; savePP(); dlg.close(); toast('Removed ' + p.name); });
  $('#ppCancel').addEventListener('click', () => dlg.close());
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const p = PP[ppEditing]; if (!p) return;
    const home = f.pHome.value.trim();
    if (home !== p.home) { const r = home ? await ppLocate(home) : null; p.lat = r ? r.lat : null; p.lon = r ? r.lon : null; if (home && !r) toast('Couldn\'t find "' + home + '". Check the postcode.'); }
    Object.assign(p, { name: f.pName.value.trim() || p.name, role: f.pRole.value, home, per: +f.pPer.value || p.per, start: f.pStart.value || p.start, fin: f.pFin.value || p.fin, sat: f.pSat.checked, away: f.pAway.checked });
    PP[ppEditing] = ppClean({ x: p }).x; savePP(); dlg.close(); toast('Saved ' + p.name);
  });
})();

/* ---------- book anyone off: install crews, surveyors and build teams ---------- */
function bookOffOpen(pre) {
  const f = $('#offF'), crews = Object.keys(CR || {}).filter(k => !CR[k].removed).sort((a, b) => a.localeCompare(b));
  const grp = (label, items) => items.length ? '<optgroup label="' + esc(label) + '">' + items.map(([v, t]) => '<option value="' + esc(v) + '">' + esc(t) + '</option>').join('') + '</optgroup>' : '';
  const ofRole = r => Object.keys(PP).filter(id => PP[id].role === r).sort((a, b) => PP[a].name.localeCompare(PP[b].name)).map(id => ['p:' + id, PP[id].name]);
  f.who.innerHTML = grp('Install crews', crews.map(k => ['c:' + k, k])) + grp('Surveyors', ofRole('Survey')) + grp('Poling teams', ofRole('Poling')) + grp('Civils teams', ofRole('Civils'));
  if (!f.who.options.length) { toast('Add some crews, surveyors or build teams first.'); return; }
  if (pre) f.who.value = pre;
  const t1 = SH.iso(SH.addWork(SH.today(), 1));
  f.from.value = t1; f.to.value = t1; f.why.value = 'Holiday';
  $('#offDlg').showModal();
}
(() => {
  const f = $('#offF');
  $('#offCancel').addEventListener('click', () => $('#offDlg').close());
  f.from.addEventListener('change', () => { if (!f.to.value || f.to.value < f.from.value) f.to.value = f.from.value; });
  f.addEventListener('submit', e => {
    e.preventDefault();
    const a = f.from.value, z = f.to.value || a, why = f.why.value, v = f.who.value;
    if (!ISO_RE.test(a) || !ISO_RE.test(z) || z < a) { toast('Pick a start date, and an end date on or after it.'); return; }
    let name = '';
    if (v.startsWith('c:')) {
      const k = v.slice(2), c = CR[k]; if (!c) return; name = k;
      c.off = (c.off || []).concat([{ from: a, to: z, why }]).sort((x, y) => x.from.localeCompare(y.from));
      saveCR(); if (typeof BOOK !== 'undefined' && BOOK) rerun(); else renderCrews();
      if (window.HOME) HOME.update();
    } else {
      const p = PP[v.slice(2)]; if (!p) return; name = p.name;
      p.off = (p.off || []).concat([{ from: a, to: z, why }]).sort((x, y) => x.from.localeCompare(y.from)); savePP();
    }
    $('#offDlg').close(); toast(name + ' booked off ' + fmtRange({ from: a, to: z }));
    window.dispatchEvent(new Event('timeoff-changed'));
  });
})();

// Everyone's time off booked by hand (not from the forecast sheet), from today on.
function bookedOff() {
  const T = SH.iso(SH.today()), out = [];
  for (const [k, c] of Object.entries(CR || {})) { if (c.removed) continue; (c.off || []).forEach(r => { if (r.src !== 'forecast' && r.to >= T) out.push({ kind: 'c', key: k, name: k, role: 'Install crew', r }); }); }
  for (const [id, p] of Object.entries(PP)) (p.off || []).forEach(r => { if (r.to >= T) out.push({ kind: 'p', key: id, name: p.name, role: PP_ROLES[p.role], r }); });
  return out.sort((a, b) => a.r.from.localeCompare(b.r.from) || a.name.localeCompare(b.name));
}
function bookedOffRemove(kind, key, from, to) {
  if (kind === 'c') { const c = CR[key]; if (!c) return; c.off = (c.off || []).filter(r => !(r.from === from && r.to === to && r.src !== 'forecast')); saveCR(); if (typeof BOOK !== 'undefined' && BOOK) rerun(); else renderCrews(); if (window.HOME) HOME.update(); }
  else { const p = PP[key]; if (!p) return; p.off = (p.off || []).filter(r => !(r.from === from && r.to === to)); savePP(); }
  window.dispatchEvent(new Event('timeoff-changed'));
}

/* ---------- Time off page: everyone booked off by hand ---------- */
(() => {
  const box = $('#toBooked'); if (!box) return;
  function render() {
    const list = bookedOff();
    box.innerHTML = list.length ? '<div class="pb-table"><table class="dtable"><thead><tr><th>Who</th><th>Does</th><th>When</th><th>Why</th><th></th></tr></thead><tbody>' +
      list.map(x => '<tr><td><b>' + esc(x.name) + '</b></td><td>' + esc(x.role) + '</td><td class="nw">' + esc(fmtRange(x.r)) + '</td><td>' + esc(x.r.why || 'Off') + '</td><td><button type="button" class="linkb" data-rmoff="' + esc([x.kind, x.key, x.r.from, x.r.to].join('|')) + '">Remove</button></td></tr>').join('') + '</tbody></table></div>'
      : '<p class="empty-s">Nobody is booked off from today on. Use "Book someone off" for holidays, sickness or training.</p>';
  }
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-rmoff]'); if (!b) return;
    const parts = b.dataset.rmoff.split('|'), kind = parts.shift(), to = parts.pop(), from = parts.pop();
    bookedOffRemove(kind, parts.join('|'), from, to); toast('Taken off the list');
  });
  ['#toBook', '#toBook2'].forEach(s => { const b = $(s); if (b) b.addEventListener('click', () => bookOffOpen()); });
  ['people-changed', 'timeoff-changed', 'tabshown'].forEach(ev => window.addEventListener(ev, render));
  render();
})();
