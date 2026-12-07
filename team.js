// Team sharing.
// Signs planners in with Firebase and keeps the crew list, rules, zone colours and
// desk-note ticks the same for everyone on the team.
// The Dynamics exports (customers, addresses, jobs), fail reports, the TomTom key and
// each person's map and plan settings never leave the browser.
import { FIREBASE_CONFIG, OWNER_EMAIL, TEAM_ID } from './firebase-config.js';

const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const OWNER = String(OWNER_EMAIL || '').trim().toLowerCase();
const pill = $('#teamB'), dlg = $('#tdlg'), box = $('#tBody'), errEl = $('#tErr');
pill.hidden = false; // only shown when this module loads (it can't from a file opened straight off the disk)

const T = {
  state: 'loading', user: null, team: null, fb: null, auth: null, db: null,
  remote: { crews: null, settings: undefined, zones: undefined, notes: undefined, people: undefined, ttro: undefined, permit: undefined, bwdone: undefined },
  last: null, unsub: [], timers: {}, busy: false, err: ''
};

// Called by the app whenever it saves something the team shares.
window.TEAM = { changed(kind) { if (T.state === 'member') schedule(kind); } };

/* ---------- small helpers ---------- */
const clean = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
const stable = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v)
  ? Object.keys(v).sort().reduce((a, x) => (a[x] = v[x], a), {}) : v);
const same = (a, b) => stable(clean(a)) === stable(clean(b));
const me = () => (T.user && T.user.email || '').toLowerCase();
const firstName = e => { const n = String(e || '').split('@')[0].split(/[._-]/)[0]; return n ? n[0].toUpperCase() + n.slice(1) : 'someone'; };
const key = name => encodeURIComponent(name);
const ref = (...p) => T.fb.doc(T.db, 'teams', TEAM_ID, ...p);
const isOwner = () => !!T.team && T.team.owner === me();
const toast = m => { try { window.APP && window.APP.toast(m); } catch (e) {} };
const when = d => d ? d.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

function authMsg(e) {
  const c = e && e.code || '';
  if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) return 'That email and password don\'t match.';
  if (/email-already-in-use/.test(c)) return 'There\'s already an account for that email. Sign in instead.';
  if (/weak-password/.test(c)) return 'Use a password of at least 6 characters.';
  if (/invalid-email/.test(c)) return 'That email address doesn\'t look right.';
  if (/too-many-requests/.test(c)) return 'Too many tries. Wait a few minutes and try again.';
  if (/network-request-failed|unavailable/.test(c)) return 'Couldn\'t reach Firebase. Check your connection.';
  if (/api-key-not-valid|invalid-api-key/.test(c)) return 'The Firebase details in js/firebase-config.js don\'t match the Firebase project. Check the apiKey.';
  if (/operation-not-allowed/.test(c)) return 'Email sign-in isn\'t switched on yet. In Firebase, go to Authentication \u2192 Sign-in method and turn on Email/Password.';
  if (/unauthorized-domain|unauthorized-continue-uri/.test(c)) return 'This website isn\'t allowed yet. In Firebase, go to Authentication \u2192 Settings \u2192 Authorised domains and add ' + location.hostname + '.';
  if (/not-found/.test(c)) return 'The Firestore database hasn\'t been created yet. In Firebase, open Firestore and choose Create database.';
  if (/permission-denied/.test(c)) return 'You don\'t have permission to do that.';
  return (e && e.message) || 'Something went wrong.';
}
function showErr(m) { errEl.hidden = !m; errEl.textContent = m || ''; }

/* ---------- the pill and the dialog ---------- */
function paint() {
  const n = T.team && Array.isArray(T.team.members) ? T.team.members.length : 0;
  const P = {
    unconfigured: ['Team sharing: not set up', ''],
    loading: ['Team sharing…', ''],
    offline: ['Team sharing: can\'t connect', 'warn'],
    error: ['Team sharing: problem', 'warn'],
    signedout: ['Team sharing: signed out', ''],
    unverified: ['Team sharing: verify your email', 'warn'],
    noteam: ['Team sharing: create the team', 'warn'],
    notmember: ['Team sharing: not on the team', 'warn'],
    member: ['Shared with your team (' + n + ')', 'on']
  }[T.state] || ['Team sharing', ''];
  pill.textContent = P[0];
  pill.classList.toggle('on', P[1] === 'on');
  pill.classList.toggle('warn', P[1] === 'warn');
  if (dlg.open) renderBox();
}

const SHARED = '<p class="sm" style="margin:0"><b>Shared with the team:</b> the crew list and everything set on each crew (capabilities, home postcodes, time off, limits), the Rules and job times, zone colours, desk-note ticks, your surveyors and build teams with their time off, and the TTRO, Permit/Public and done choices on build work tasks (task numbers only).</p>' +
  '<p class="sm" style="margin:0"><b>Stays on this computer:</b> the Dynamics exports and everything in them (customers, addresses, jobs, surveys, build work), fail reports, the install forecast rota, your TomTom key, and your own map and plan settings. Locks and "Give to" choices are just for you, until you download the file.</p>';

function renderBox() {
  showErr(T.err); const s = T.state;
  if (s === 'unconfigured') {
    box.innerHTML = '<p>Team sharing isn\'t set up on this site yet. Everything works, but it\'s saved on this computer only.</p><p class="sm mute">To switch it on, follow step 2 in README.md: create a free Firebase project and paste its details into <code>js/firebase-config.js</code>.</p>' + SHARED;
  } else if (s === 'loading') {
    box.innerHTML = '<p class="mute">Connecting…</p>';
  } else if (s === 'offline') {
    box.innerHTML = '<p>Couldn\'t connect to team sharing from here. Your network may be blocking Firebase (gstatic.com, googleapis.com). Everything still works and saves on this computer.</p><div class="tbtns"><button type="button" class="btn" data-t="retry">Try again</button></div>';
  } else if (s === 'error') {
    box.innerHTML = '<p>Team sharing hit a problem, so changes are only being saved on this computer for now.</p><div class="tbtns"><button type="button" class="btn" data-t="retry">Try again</button><button type="button" class="btn" data-t="out">Sign out</button></div>';
  } else if (s === 'signedout') {
    box.innerHTML = '<p>Sign in to share crews and rules with the rest of the planning team.</p>' +
      '<div class="tform"><label class="fld">Email <input type="email" id="tEmail" autocomplete="username" value="' + esc(T.lastEmail || '') + '"></label>' +
      '<label class="fld">Password <input type="password" id="tPw" autocomplete="current-password"></label>' +
      '<div class="tbtns"><button type="button" class="btn pri" data-t="in">Sign in</button><button type="button" class="btn" data-t="up">Create account</button><button type="button" class="btn" data-t="reset">Forgot password</button></div></div>' +
      '<p class="sm mute" style="margin:0">New here? Use "Create account" with your work email. You\'ll get an email with a link to confirm it.' + (OWNER ? ' ' + esc(OWNER) + ' adds people to the team.' : '') + '</p>' + SHARED;
  } else if (s === 'unverified') {
    box.innerHTML = '<p>We\'ve sent a link to <b>' + esc(me()) + '</b>. Click it to confirm your email, then come back here.</p>' +
      '<div class="tbtns"><button type="button" class="btn pri" data-t="verified">I\'ve clicked the link</button><button type="button" class="btn" data-t="resend">Send the link again</button><button type="button" class="btn" data-t="out">Sign out</button></div>' +
      '<p class="sm mute" style="margin:0">Can\'t see it? Check your junk folder.</p>';
  } else if (s === 'noteam') {
    box.innerHTML = '<p>Signed in as <b>' + esc(me()) + '</b>. The team hasn\'t been created yet.</p>' +
      '<p>Creating it uploads the crew list, Rules, zone colours and desk-note ticks from this computer, so the rest of the team starts from your set-up.</p>' +
      '<div class="tbtns"><button type="button" class="btn pri" data-t="create">Create the team</button><button type="button" class="btn" data-t="out">Sign out</button></div>' + SHARED;
  } else if (s === 'notmember') {
    box.innerHTML = '<p><b>' + esc(me()) + '</b> isn\'t on the team yet, or the team hasn\'t been set up.</p><p>' + (OWNER ? 'Ask ' + esc(OWNER) + ' to add this email in Team sharing, then press "Check again".' : 'Ask the person who set up the site to add this email.') + '</p>' +
      '<div class="tbtns"><button type="button" class="btn pri" data-t="retry">Check again</button><button type="button" class="btn" data-t="out">Sign out</button></div>';
  } else if (s === 'member') {
    const mem = (T.team.members || []).slice().sort();
    box.innerHTML = '<p>Signed in as <b>' + esc(me()) + '</b>. Changes to crews, surveyors, build teams and Rules are shared with everyone below as soon as they\'re made.</p>' +
      (T.last ? '<p class="sm mute" style="margin:0">Last change: ' + esc(T.last.by === me() ? 'by you' : 'by ' + T.last.by) + ', ' + esc(when(T.last.t)) + '.</p>' : '') +
      '<h3 style="margin:6px 0 0;font-size:15px">Team (' + mem.length + ')</h3><ul class="tmem">' + mem.map(m => '<li><span>' + esc(m) + (m === T.team.owner ? ' <span class="sm mute">owner</span>' : '') + '</span>' +
        (isOwner() && m !== T.team.owner ? '<button type="button" class="btn" data-t="rm" data-m="' + esc(m) + '">Remove</button>' : '') + '</li>').join('') + '</ul>' +
      (isOwner() ? '<div class="tform"><label class="fld">Add someone (their work email) <input type="email" id="tAdd" placeholder="name@electricityworx.com"></label><div class="tbtns"><button type="button" class="btn" data-t="add">Add to team</button></div><p class="sm mute" style="margin:0">They then open this site, choose "Create account" with that email and confirm it.</p></div>' : '') +
      SHARED + '<div class="tbtns"><button type="button" class="btn" data-t="out">Sign out</button></div>';
  }
}

pill.addEventListener('click', () => { T.err = ''; renderBox(); dlg.showModal(); });
$('#tClose').addEventListener('click', () => dlg.close());
box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('#tPw')) { e.preventDefault(); act('in'); } if (e.key === 'Enter' && e.target.matches('#tAdd')) { e.preventDefault(); act('add'); } });
box.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) act(b.dataset.t, b); });

async function act(t, btn) {
  if (T.busy) return;
  const f = T.fb; T.err = ''; showErr('');
  const email = ($('#tEmail') && $('#tEmail').value || '').trim().toLowerCase(), pw = $('#tPw') ? $('#tPw').value : '';
  if (email) T.lastEmail = email;
  T.busy = true; if (btn) btn.disabled = true;
  try {
    if (t === 'retry') { T.state = 'loading'; paint(); if (!T.fb) await start(); else await onUser(T.auth.currentUser); }
    else if (t === 'in') { if (!email || !pw) throw { message: 'Type your email and password.' }; await f.signInWithEmailAndPassword(T.auth, email, pw); }
    else if (t === 'up') {
      if (!email || !pw) throw { message: 'Type your work email and choose a password.' };
      const c = await f.createUserWithEmailAndPassword(T.auth, email, pw);
      await f.sendEmailVerification(c.user);
    }
    else if (t === 'reset') { if (!email) throw { message: 'Type your email first.' }; await f.sendPasswordResetEmail(T.auth, email); toast('Password reset email sent to ' + email); }
    else if (t === 'resend') { await f.sendEmailVerification(T.user); toast('Sent the link again'); }
    else if (t === 'verified') {
      await f.reload(T.user); await T.user.getIdToken(true);
      if (!T.auth.currentUser.emailVerified) throw { message: 'Not confirmed yet. Click the link in the email, then try again.' };
      await onUser(T.auth.currentUser);
    }
    else if (t === 'out') { await f.signOut(T.auth); }
    else if (t === 'create') {
      try { await createTeam(); }
      catch (e) { if (e && e.code === 'permission-denied') throw { message: 'Firebase refused this. Check the rules are published in Firestore \u2192 Rules, with ' + me() + ' as the owner email.' }; throw e; }
    }
    else if (t === 'add') {
      const v = ($('#tAdd').value || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw { message: 'That email address doesn\'t look right.' };
      const list = Array.from(new Set([...(T.team.members || []), v]));
      await f.setDoc(ref(), { members: list }, { merge: true });
      toast('Added ' + v + ' to the team');
    }
    else if (t === 'rm') {
      const v = btn.dataset.m;
      await f.setDoc(ref(), { members: (T.team.members || []).filter(m => m !== v) }, { merge: true });
      toast('Removed ' + v + ' from the team');
    }
  } catch (e) { T.err = authMsg(e); }
  T.busy = false; if (btn) btn.disabled = false;
  paint(); if (dlg.open) renderBox();
}

/* ---------- connecting ---------- */
async function start() {
  if (!FIREBASE_CONFIG || !FIREBASE_CONFIG.apiKey || !FIREBASE_CONFIG.projectId) { T.state = 'unconfigured'; paint(); return; }
  if (location.protocol === 'file:') { T.state = 'offline'; paint(); return; }
  try {
    const [a, b, c] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')]);
    T.fb = Object.assign({}, a, b, c);
  } catch (e) { T.state = 'offline'; paint(); return; }
  const f = T.fb;
  T.app = f.initializeApp(FIREBASE_CONFIG);
  T.auth = f.getAuth(T.app);
  T.db = f.getFirestore(T.app);
  f.onAuthStateChanged(T.auth, u => { onUser(u); });
}

async function onUser(u) {
  stopSync(); T.user = u || null; T.team = null;
  if (!u) { T.state = 'signedout'; paint(); return; }
  if (!u.emailVerified) { T.state = 'unverified'; paint(); return; }
  T.state = 'loading'; paint();
  try {
    try { await u.getIdToken(true); } catch (e) {} // make sure the token knows the email is confirmed
    const s = await T.fb.getDoc(ref());
    if (!s.exists()) { T.state = OWNER && me() === OWNER ? 'noteam' : 'notmember'; paint(); return; }
    T.team = s.data();
    if (!(T.team.members || []).includes(me())) { T.state = 'notmember'; paint(); return; }
    T.state = 'member'; paint(); startSync();
  } catch (e) {
    if (e && e.code === 'permission-denied') { T.state = OWNER && me() === OWNER ? 'noteam' : 'notmember'; }
    else { T.state = 'error'; T.err = authMsg(e); }
    paint();
  }
}

async function createTeam() {
  const f = T.fb, m = me();
  await f.setDoc(ref(), { owner: m, members: [m], created: f.serverTimestamp() });
  T.team = { owner: m, members: [m] };
  T.state = 'member'; paint(); startSync();
  toast('Team created. Your crews and Rules are now shared.');
}

/* ---------- keeping in step ---------- */
function stopSync() {
  T.unsub.forEach(u => { try { u(); } catch (e) {} }); T.unsub = [];
  Object.values(T.timers).forEach(clearTimeout); T.timers = {};
  T.remote = { crews: null, settings: undefined, zones: undefined, notes: undefined, people: undefined, ttro: undefined, permit: undefined, bwdone: undefined };
  T.last = null;
}

function onErr(e) {
  stopSync();
  if (e && e.code === 'permission-denied') { T.state = 'notmember'; }
  else { T.state = 'error'; T.err = authMsg(e); }
  paint();
}

function noteLast(x) {
  const t = x && x.at && typeof x.at.toDate === 'function' ? x.at.toDate() : null;
  if (t && (!T.last || t > T.last.t)) T.last = { t, by: String(x.by || '') };
}

function heard(by, what) { if (by && by !== me()) toast(what + ' updated by ' + firstName(by)); }

function startSync() {
  const f = T.fb;
  T.unsub.push(f.onSnapshot(ref(), s => {
    if (!s.exists()) return;
    T.team = s.data();
    if (!(T.team.members || []).includes(me())) { stopSync(); T.state = 'notmember'; }
    paint();
  }, onErr));
  T.unsub.push(f.onSnapshot(f.collection(T.db, 'teams', TEAM_ID, 'crews'), onCrews, onErr));
  for (const k of ['settings', 'zones', 'notes', 'people', 'ttro', 'permit', 'bwdone']) T.unsub.push(f.onSnapshot(ref('shared', k), s => onShared(k, s), onErr));
}

function onCrews(snap) {
  const remote = {}; let by = '';
  snap.forEach(d => { const x = d.data({ serverTimestamps: 'estimate' }); if (x && x.name && x.crew) { remote[x.name] = clean(x.crew); noteLast(x); } });
  snap.docChanges().forEach(ch => { const x = ch.doc.data({ serverTimestamps: 'estimate' }); if (x && x.by && !ch.doc.metadata.hasPendingWrites) by = x.by; });
  const local = window.APP.crews(), prev = T.remote.crews, first = prev === null;
  let merged;
  if (first) merged = Object.assign({}, local, remote); // remote wins; crews only on this computer get added to the team
  else {
    merged = Object.assign({}, remote);
    for (const k of new Set([...Object.keys(local), ...Object.keys(prev)])) {
      if (!same(local[k], prev[k])) { if (local[k] === undefined) delete merged[k]; else merged[k] = local[k]; } // keep edits not sent yet
    }
  }
  T.remote.crews = remote;
  if (!same(merged, local)) { window.APP.setCrews(merged); window.APP.refresh(); if (!first) heard(by, 'Crew list'); }
  schedule('crews');
  paint();
}

function onShared(kind, snap) {
  const x = snap.exists() ? snap.data({ serverTimestamps: 'estimate' }) : null;
  if (x) noteLast(x);
  const remote = x ? clean(kind === 'notes' ? (x.ticks || {}) : (x.data || {})) : null;
  const get = { settings: () => window.APP.settings(), zones: () => window.APP.zones(), notes: () => window.APP.notes(), people: () => (window.APP.people ? window.APP.people() : {}), ttro: () => (window.APP.ttro ? window.APP.ttro() : {}), permit: () => (window.APP.permit ? window.APP.permit() : {}), bwdone: () => (window.APP.bwdone ? window.APP.bwdone() : {}) }[kind];
  const set = { settings: o => window.APP.setSettings(o), zones: o => window.APP.setZones(o), notes: o => window.APP.setNotes(o), people: o => window.APP.setPeople && window.APP.setPeople(o), ttro: o => window.APP.setTtro && window.APP.setTtro(o), permit: o => window.APP.setPermit && window.APP.setPermit(o), bwdone: o => window.APP.setBwdone && window.APP.setBwdone(o) }[kind];
  const local = get(), prev = T.remote[kind], first = prev === undefined;
  if (remote === null) { T.remote[kind] = {}; schedule(kind); paint(); return; } // nothing shared yet: send ours
  let merged;
  if (first) merged = kind === 'notes' ? Object.assign({}, local, remote) : Object.assign({}, local, remote);
  else {
    merged = Object.assign({}, remote);
    for (const k of new Set([...Object.keys(local), ...Object.keys(prev || {})])) {
      if (!same(local[k], (prev || {})[k])) { if (local[k] === undefined) delete merged[k]; else merged[k] = local[k]; }
    }
  }
  T.remote[kind] = remote;
  if (!same(merged, local)) {
    set(merged);
    if (kind !== 'notes' && kind !== 'people' && kind !== 'ttro' && kind !== 'permit' && kind !== 'bwdone') window.APP.refresh();
    if (!first && x && !snap.metadata.hasPendingWrites) heard(x.by, kind === 'settings' ? 'Rules' : kind === 'zones' ? 'Zone colours' : kind === 'people' ? 'Surveyors and build teams' : kind === 'ttro' ? 'TTROs' : kind === 'permit' ? 'Permit/Public choices' : kind === 'bwdone' ? 'Poling and civils marked done' : 'Desk-note ticks');
  }
  schedule(kind);
  paint();
}

function schedule(kind) {
  clearTimeout(T.timers[kind]);
  T.timers[kind] = setTimeout(() => push(kind).catch(onErr), 500);
}

async function push(kind) {
  if (T.state !== 'member') return;
  const f = T.fb, by = me();
  if (kind === 'crews') {
    if (T.remote.crews === null) return;
    const local = window.APP.crews(), prev = T.remote.crews, batch = f.writeBatch(T.db); let n = 0;
    for (const [k, c] of Object.entries(local)) if (!same(c, prev[k])) { batch.set(ref('crews', key(k)), { name: k, crew: clean(c), by, at: f.serverTimestamp() }); n++; }
    for (const k of Object.keys(prev)) if (!(k in local)) { batch.delete(ref('crews', key(k))); n++; }
    if (n) await batch.commit();
    return;
  }
  if (T.remote[kind] === undefined) return;
  const local = { settings: () => window.APP.settings(), zones: () => window.APP.zones(), notes: () => window.APP.notes(), people: () => (window.APP.people ? window.APP.people() : {}), ttro: () => (window.APP.ttro ? window.APP.ttro() : {}), permit: () => (window.APP.permit ? window.APP.permit() : {}), bwdone: () => (window.APP.bwdone ? window.APP.bwdone() : {}) }[kind](), prev = T.remote[kind] || {};
  if (same(local, prev)) return;
  if (kind === 'notes') {
    const ticks = {};
    for (const [k, v] of Object.entries(local)) if (!same(v, prev[k])) ticks[k] = v;
    for (const k of Object.keys(prev)) if (!(k in local)) ticks[k] = f.deleteField();
    await f.setDoc(ref('shared', 'notes'), { ticks, by, at: f.serverTimestamp() }, { merge: true });
  } else {
    await f.setDoc(ref('shared', kind), { data: clean(local), by, at: f.serverTimestamp() });
  }
}

paint();
start();
