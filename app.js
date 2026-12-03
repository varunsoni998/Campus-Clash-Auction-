/* Football Player Auction — host + projector, live synced.
   Sync: Firebase Realtime Database when config.js has settings, otherwise same-laptop (BroadcastChannel + localStorage). */
(function () {
'use strict';

/* ───────── constants ───────── */
const CFG = window.AUCTION_CONFIG || {};
const ROOM = String(CFG.room || 'main').replace(/[^a-zA-Z0-9_-]/g, '') || 'main';
const LKEY = 'fpa2-' + ROOM, CH = 'fpa2-' + ROOM;
const FBV = '10.12.2';
const POS = {
  GK:  { n: 'Goalkeeper', c: '#facc15', t: '#1a1400' },
  DEF: { n: 'Defender',   c: '#3b82f6', t: '#ffffff' },
  MID: { n: 'Midfielder', c: '#22c55e', t: '#03200d' },
  FWD: { n: 'Forward',    c: '#ef4444', t: '#ffffff' }
};
const POSK = Object.keys(POS);
const OC = ['#f97316', '#06b6d4', '#a855f7', '#ec4899', '#84cc16', '#eab308', '#6366f1', '#14b8a6'];
const FIRST = ['Arjun','Kabir','Rohan','Vikram','Aditya','Ishaan','Rahul','Karan','Dev','Nikhil','Sahil','Aryan','Yash','Neel','Omkar','Pranav','Siddharth','Zaid'];
const LAST = ['Fernandes','Shetty','Mehta',"D'Souza",'Rao','Kapoor','Nair','Pinto','Joshi','Khan','Iyer','Gomes','Patil','Sharma','Menon','Desai','Lobo','Singh'];
const POSCYCLE = ['GK','DEF','DEF','MID','MID','FWD'];
const SIL = '<svg class="sil" viewBox="0 0 100 120" aria-hidden="true"><circle cx="50" cy="38" r="22"/><path d="M6 120c3-32 22-48 44-48s41 16 44 48z"/></svg>';

/* ───────── helpers ───────── */
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const col = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#94a3b8';
const imgOk = s => typeof s === 'string' && s.startsWith('data:image/');
const ini = n => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const cap = s => s[0].toUpperCase() + s.slice(1);
const arr = x => Array.isArray(x) ? x.filter(Boolean) : x && typeof x === 'object' ? Object.values(x) : [];
const nid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const P = p => POS[p && p.pos] || POS.MID;
const base = p => Math.max(1, +(p && p.base) || 1);
function setPath(o, path, v) {
  const ks = path.split('/'); let c = o;
  for (let i = 0; i < ks.length - 1; i++) { if (typeof c[ks[i]] !== 'object' || c[ks[i]] === null) c[ks[i]] = {}; c = c[ks[i]]; }
  const l = ks[ks.length - 1];
  if (v === null || v === undefined) delete c[l]; else c[l] = v;
}
function toast(t) { document.querySelectorAll('.toast').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); }
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
const av = o => !o ? '' : imgOk(o.img)
  ? `<img class="av" style="--oc:${col(o.color)}" src="${esc(o.img)}" alt="">`
  : `<span class="av" style="--oc:${col(o.color)};background:${col(o.color)}">${esc(ini(o.name))}</span>`;
const dots = (n, max) => '<span class="dots">' + Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'f' : ''}"></i>`).join('') + '</span>';

/* ───────── data model ───────── */
function fresh() {
  const owners = {}, players = {};
  for (let i = 0; i < 8; i++) owners['o' + (i + 1)] = { name: 'Owner ' + (i + 1), color: OC[i], img: '', order: i };
  for (let i = 0; i < 54; i++) players['p' + (i + 1)] = { name: FIRST[i % 18] + ' ' + LAST[(i + Math.floor(i / 18) * 5) % 18], pos: POSCYCLE[i % 6], base: 1, note: '', img: '', order: i, status: 'pending', soldTo: '', price: 0 };
  return { settings: { title: 'Football Player Auction', budget: 100, maxP: 6, reserve: false, showOwners: false, view: 'card' }, owners, players, live: { cur: '', price: 0, leader: '', hist: [], ev: { type: '', t: 0 } } };
}
const DEF_SET = fresh().settings;
function norm(v) {
  v = v || {};
  const lv = v.live || {};
  return {
    settings: Object.assign({}, DEF_SET, v.settings || {}),
    owners: v.owners || {}, players: v.players || {},
    live: { cur: lv.cur || '', price: +lv.price || 0, leader: lv.leader || '', hist: arr(lv.hist), ev: lv.ev || { type: '', t: 0 } }
  };
}
let S = norm(null);
const OW = () => Object.keys(S.owners).map(id => Object.assign({ id }, S.owners[id])).sort((a, b) => (a.order || 0) - (b.order || 0));
const PL = () => Object.keys(S.players).map(id => Object.assign({ id }, S.players[id])).sort((a, b) => (a.order || 0) - (b.order || 0));
const own = id => id && S.owners[id] ? Object.assign({ id }, S.owners[id]) : null;
const pl = id => id && S.players[id] ? Object.assign({ id }, S.players[id]) : null;
function stats(oid) {
  const mine = PL().filter(p => p.status === 'sold' && p.soldTo === oid);
  const spent = mine.reduce((a, p) => a + (+p.price || 0), 0);
  const st = S.settings, left = st.budget - spent, slots = st.maxP - mine.length;
  return { mine, spent, left, slots, full: slots <= 0, max: st.reserve ? left - Math.max(0, slots - 1) : left };
}
const liveP = () => { const p = pl(S.live.cur); return p && p.status === 'pending' ? p : null; };
const hasBids = () => S.live.hist.length > 0;
const minNext = () => { const p = liveP(); return !p ? 0 : hasBids() ? S.live.price + 1 : base(p); };
function ostate(oid) {
  const st = stats(oid);
  if (st.full) return 'full';
  if (!liveP()) return 'idle';
  if (S.live.leader === oid) return st.max >= S.live.price + 1 ? 'leading' : 'leading broke';
  if (minNext() > st.max) return 'broke';
  return 'ok';
}
const allDone = () => !PL().some(p => p.status === 'pending' || p.status === 'unsold') || OW().every(o => stats(o.id).full);

/* ───────── sync layer ───────── */
let mode = 'local', rootRef = null, db = null, online = true, srvOff = 0, screenSeen = 0, ready = false, empty = false, syncErr = '';
let bc = null; try { bc = new BroadcastChannel(CH); } catch (e) {}
function persist() { try { localStorage.setItem(LKEY, JSON.stringify(S)); } catch (e) { toast('Browser storage is full — use smaller photos'); } }
function write(patch) {
  if (mode === 'fb') { rootRef.update(patch).catch(e => toast('Could not save: ' + e.message)); return; }
  for (const k in patch) setPath(S, k, patch[k] == null ? null : JSON.parse(JSON.stringify(patch[k])));
  S = norm(S); persist();
  if (bc) bc.postMessage({ type: 'state', s: S });
  onData();
}
function replaceAll(obj) {
  if (mode === 'fb') { rootRef.set(obj); return; }
  S = norm(obj); persist(); if (bc) bc.postMessage({ type: 'state', s: S }); onData();
}
function initLocal() {
  mode = 'local';
  let saved = null; try { saved = JSON.parse(localStorage.getItem(LKEY)); } catch (e) {}
  S = saved && saved.owners && Object.keys(saved.owners).length ? norm(saved) : fresh();
  S = norm(S);
  if (bc) bc.onmessage = e => {
    const m = e.data || {};
    if (m.type === 'state') { S = norm(m.s); onData(); }
    if (m.type === 'ping' || m.type === 'hello') { screenSeen = Date.now(); status(); if (m.type === 'hello' && route() === 'host') bc.postMessage({ type: 'state', s: S }); }
  };
  addEventListener('storage', e => { if (e.key === LKEY && e.newValue) { try { S = norm(JSON.parse(e.newValue)); onData(); } catch (x) {} } });
  ready = true; onRoute();
}
function initFB() {
  try {
    firebase.initializeApp(CFG.firebase);
    db = firebase.database();
  } catch (e) { syncErr = 'Firebase settings in config.js look wrong.'; initLocal(); return; }
  mode = 'fb';
  rootRef = db.ref('rooms/' + ROOM);
  db.ref('.info/connected').on('value', s => { online = !!s.val(); status(); });
  db.ref('.info/serverTimeOffset').on('value', s => { srvOff = +s.val() || 0; });
  db.ref('presence/' + ROOM + '/screen').on('value', s => { screenSeen = (+s.val() || 0) - srvOff; status(); });
  rootRef.on('value', snap => {
    const v = snap.val();
    empty = !v || !v.owners;
    S = norm(v);
    if (empty && route() === 'host') { rootRef.set(fresh()); return; }
    const first = !ready; ready = true;
    if (first) onRoute(); else onData();
  }, err => { syncErr = 'Live sync blocked (' + err.code + '). Check the database rules in SETUP.md.'; ready = true; onRoute(); });
  setTimeout(() => { if (!ready) { syncErr = 'Cannot reach the live database. Check databaseURL in config.js and your internet.'; ready = true; onRoute(); } }, 9000);
}
function boot() {
  if (CFG.firebase && CFG.firebase.databaseURL) {
    loadScript(`https://www.gstatic.com/firebasejs/${FBV}/firebase-app-compat.js`)
      .then(() => loadScript(`https://www.gstatic.com/firebasejs/${FBV}/firebase-database-compat.js`))
      .then(initFB)
      .catch(() => { syncErr = 'Could not load live sync — running on this device only.'; initLocal(); });
  } else initLocal();
}
const screenLive = () => Date.now() - screenSeen < 12000;
setInterval(() => {
  if (route() === 'screen') {
    if (mode === 'fb' && db) db.ref('presence/' + ROOM + '/screen').set(firebase.database.ServerValue.TIMESTAMP);
    else if (bc) bc.postMessage({ type: 'ping' });
  }
  status();
}, 4000);

/* ───────── routing ───────── */
const app = $('app'), ov = $('ov');
const route = () => location.hash === '#host' ? 'host' : location.hash === '#screen' ? 'screen' : '';
function go(r) { location.hash = r ? r : ''; if (!r) history.replaceState(null, '', location.pathname + location.search); onRoute(); }
function onRoute() {
  if (!ready) return;
  app.innerHTML = ''; ov.hidden = true; scrC = null;
  const r = route();
  document.title = S.settings.title + (r === 'host' ? ' · Host' : r === 'screen' ? ' · Projector' : '');
  if (r === 'host' && mode === 'fb' && empty) { rootRef.set(fresh()); }
  if (r === 'screen') { if (mode === 'fb' && db) db.ref('presence/' + ROOM + '/screen').set(firebase.database.ServerValue.TIMESTAMP); else if (bc) bc.postMessage({ type: 'hello' }); }
  onData();
}
addEventListener('hashchange', onRoute);
function onData() {
  if (!ready) return;
  const r = route();
  if (r === 'host') hostData(); else if (r === 'screen') screenData(); else landing();
}
function status() {
  const el = $('hSt');
  if (el) {
    let cls = '', txt = 'Projector not open';
    if (mode === 'fb' && !online) { cls = 'bad'; txt = 'Reconnecting…'; }
    else if (screenLive()) { cls = 'on'; txt = 'Projector live'; }
    el.className = 'pill ' + cls; el.lastElementChild.textContent = txt;
  }
}

/* ───────── keep screens awake ───────── */
let wl = null;
async function awake() { try { if ('wakeLock' in navigator && !wl) { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => { wl = null; }); } } catch (e) {} }
document.addEventListener('click', awake);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { wl = null; awake(); } });

/* ───────── landing ───────── */
function landing() {
  const st = S.settings;
  const sync = syncErr ? `<div class="lsync err"><i></i><div>${esc(syncErr)}</div></div>`
    : mode === 'fb' ? `<div class="lsync fb"><i></i><div><b>Live sync is on</b> (room “${esc(ROOM)}”). Open <b>Host controls</b> on your phone and <b>Projector screen</b> on the laptop — they can be on different networks.</div></div>`
    : `<div class="lsync"><i></i><div><b>Same-laptop mode.</b> Open this page in two windows on the laptop: one for the host, one dragged onto the projector. To control from your phone, add your Firebase settings to <b>config.js</b> (see SETUP.md).</div></div>`;
  app.innerHTML = `<div class="land">
    <div><span class="lk">Live player auction</span><h1>${esc(st.title)}</h1>
    <p>${OW().length} owners · ${st.budget} points each · ${st.maxP} players per squad · ${PL().length} players in the pool</p></div>
    <div class="lp">
      <button class="lc" data-go="host"><div class="art"><div class="mini-ph">${OC.map(c => `<i style="--c:${c}"></i>`).join('')}</div></div>
        <div class="txt"><b>Host controls</b><span>For the phone or laptop running the auction. Tap owners to bid, mark players sold.</span></div></button>
      <button class="lc" data-go="screen"><div class="art"><div class="mini-scr"><div class="c"></div><div class="n">24</div></div></div>
        <div class="txt"><b>Projector screen</b><span>For the big screen. Player card, live bids and final results — updates instantly.</span></div></button>
    </div>${sync}</div>`;
  app.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
}

/* ───────── actions (host) ───────── */
let step = 1, armPick = '', armT = 0;
const resetLive = (cur, type) => ({ cur: cur || '', price: 0, leader: '', hist: [], ev: { type: type || 'player', t: Date.now() } });
function bid(oid, inc, exact) {
  const p = liveP(); if (!p) { toast('Put a player on the screen first'); return false; }
  const o = own(oid), st = stats(oid);
  if (st.full) { toast(o.name + ' already has ' + S.settings.maxP + ' players'); return false; }
  const has = hasBids();
  let np = exact != null ? exact : has ? S.live.price + inc : Math.max(base(p), inc);
  if (exact != null) {
    if (!Number.isFinite(np) || np < 1) { toast('Enter a number of points'); return false; }
    if (has && np <= S.live.price) { toast('Bid must be more than ' + S.live.price); return false; }
    if (!has && np < base(p)) { toast('Opening bid must be at least ' + base(p)); return false; }
  }
  if (np > st.max) { toast(o.name + ' can bid at most ' + Math.max(0, st.max) + ' points'); return false; }
  const hist = S.live.hist.concat([{ o: oid, p: np }]).slice(-80);
  write({ 'live/price': np, 'live/leader': oid, 'live/hist': hist, 'live/ev': { type: 'bid', t: Date.now(), o: oid, amt: np, jump: has ? np - S.live.price : 0 } });
  try { navigator.vibrate && navigator.vibrate(12); } catch (e) {}
  return true;
}
function undo() {
  if (!liveP() || !hasBids()) return;
  const h = S.live.hist.slice(0, -1), l = h[h.length - 1];
  write({ 'live/hist': h, 'live/price': l ? l.p : 0, 'live/leader': l ? l.o : '', 'live/ev': { type: 'undo', t: Date.now() } });
}
function sold() {
  const p = liveP(); if (!p || !S.live.leader) return;
  write({ ['players/' + p.id + '/status']: 'sold', ['players/' + p.id + '/soldTo']: S.live.leader, ['players/' + p.id + '/price']: S.live.price,
          'live/ev': { type: 'sold', t: Date.now(), o: S.live.leader, amt: S.live.price } });
}
function pass() { const p = liveP(); if (!p) return; write({ ['players/' + p.id + '/status']: 'unsold', 'live/ev': { type: 'unsold', t: Date.now() } }); }
function pick(id, force) {
  const p = pl(id); if (!p || p.status === 'sold') return;
  if (!force && liveP() && hasBids() && id !== S.live.cur && !(armPick === id && Date.now() - armT < 4000)) {
    armPick = id; armT = Date.now(); toast('Bids are running on this player. Tap again to switch.'); return;
  }
  armPick = '';
  write({ live: resetLive(id), ['players/' + id + '/status']: 'pending', 'settings/view': 'card' });
}
function next() {
  const list = PL(), i = list.findIndex(p => p.id === S.live.cur);
  const nx = list.slice(i + 1).find(p => p.status === 'pending') || list.find(p => p.status === 'pending' && p.id !== S.live.cur);
  if (nx) { pick(nx.id, true); return; }
  if (list.some(p => p.status === 'unsold')) { toast('All players done. Unsold players can be re-auctioned from the Players tab.'); }
  write({ live: resetLive('', 'end'), 'settings/view': 'results' });
  toast('Auction finished — showing final results');
}
function revert(id) {
  const patch = { ['players/' + id + '/status']: 'pending', ['players/' + id + '/soldTo']: '', ['players/' + id + '/price']: 0 };
  if (S.live.cur === id) patch.live = resetLive(id, 'undo');
  write(patch);
}
function setView(v) { write({ 'settings/view': v }); }

/* ───────── host UI ───────── */
let tab = 'auction', qf = 'all', qs = '';
function hostBuild() {
  app.innerHTML = `<div class="host" id="host">
    <header class="hh"><button class="back" data-back aria-label="Back to start">← Back</button>
      <div class="ht"><b id="hT"></b><span id="hSub"></span></div>
      <span class="pill" id="hSt"><i></i><span></span></span></header>
    <nav class="tabs">${['auction', 'players', 'squads', 'setup'].map(t => `<button data-tab="${t}">${cap(t)}</button>`).join('')}</nav>
    <main id="tb"></main></div><div class="abar" id="ab"></div>`;
  app.querySelector('[data-back]').onclick = () => go('');
  app.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; $('tb').innerHTML = ''; hostData(); scrollTo(0, 0); });
}
function hostData() {
  if (!$('host')) hostBuild();
  const st = S.settings, done = PL().filter(p => p.status === 'sold').length, cp = pl(S.live.cur);
  $('hT').textContent = st.title;
  $('hSub').textContent = (cp ? 'Player ' + (PL().findIndex(p => p.id === cp.id) + 1) + ' of ' + PL().length : PL().length + ' players') + ' · ' + done + ' sold';
  app.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  status();
  $('ab').hidden = tab !== 'auction';
  if (tab === 'auction') renderAuction();
  else if (tab === 'players') renderPlayers();
  else if (tab === 'squads') renderSquads();
  else if (!$('setup')) renderSetup();
}
function renderAuction() {
  const p = pl(S.live.cur), lv = liveP(), L = own(S.live.leader);
  let lot;
  if (!p) lot = `<div class="lempty">${allDone() && S.settings.view === 'results' ? 'Auction finished — final results are on the projector.' : 'No player on the screen yet. Press <b>Next</b> to start, or pick one in the Players tab.'}</div>`;
  else {
    const pp = P(p), isSold = p.status === 'sold', so = own(p.soldTo);
    const price = isSold ? p.price : hasBids() ? S.live.price : base(p);
    const sub = isSold ? 'sold' : p.status === 'unsold' ? 'unsold' : hasBids() ? 'points' : 'opening bid';
    const lead = isSold ? `${av(so)} Sold to ${esc(so && so.name)}` : p.status === 'unsold' ? 'No sale' : L ? `${av(L)} ${esc(L.name)} leads` : '<span class="hint">Waiting for the first bid</span>';
    lot = `<section class="lotp" style="--pc:${pp.c};--pt:${pp.t}">
      <div class="lth">${imgOk(p.img) ? `<img src="${esc(p.img)}" alt="">` : SIL}</div>
      <div class="lin"><span class="chip">${esc(p.pos)}</span><b>${esc(p.name)}</b><small>${pp.n} · base ${base(p)}</small></div>
      <div class="lpr"><div class="n">${price}</div><small>${sub}</small></div>
      <div class="lld">${lead}</div></section>`;
  }
  const raise = `<div class="raise"><span>Raise by</span><div class="seg">${[1, 2, 5, 10].map(n => `<button data-step="${n}" class="${step === n ? 'on' : ''}">+${n}</button>`).join('')}<button data-step="x" class="${step === 'x' ? 'on' : ''}">Exact</button></div></div>`;
  const tiles = OW().map((o, i) => {
    const s = stats(o.id), state = ostate(o.id);
    const tag = state.startsWith('leading') ? 'Leading' : state === 'full' ? 'Squad full' : state === 'broke' ? 'Out of points' : '';
    return `<button class="ob ${state}" data-o="${esc(o.id)}" style="--oc:${col(o.color)}"><span class="k">${i < 9 ? i + 1 : ''}</span>${tag ? `<span class="tg">${tag}</span>` : ''}
      ${av(o)}<span class="on">${esc(o.name)}</span><span class="om"><b>${s.left}</b> pts left${S.settings.reserve ? ' · max ' + Math.max(0, s.max) : ''}</span>${dots(s.mine.length, S.settings.maxP)}</button>`;
  }).join('');
  $('tb').innerHTML = lot + raise + `<section class="og">${tiles}</section>
    <p class="hint" style="margin-top:12px">Tap an owner each time they bid — the same owner can be tapped again to raise their own bid. Pick <b>+5</b> or <b>Exact</b> first for a jump bid; it goes back to +1 after.</p>`;
  $('tb').querySelectorAll('[data-step]').forEach(b => b.onclick = () => { step = b.dataset.step === 'x' ? 'x' : +b.dataset.step; renderAuction(); });
  $('tb').querySelectorAll('[data-o]').forEach(b => b.onclick = () => {
    const oid = b.dataset.o, state = ostate(oid);
    if (state === 'full') { toast(own(oid).name + ' already has ' + S.settings.maxP + ' players'); return; }
    if (state === 'idle') { toast('Put a player on the screen first'); return; }
    if (step === 'x') { openExact(oid); return; }
    if (bid(oid, step)) { step = 1; const t = $('tb').querySelector(`[data-o="${CSS.escape(oid)}"]`); if (t) t.classList.add('hit'); }
  });
  const canSell = lv && L;
  $('ab').innerHTML = `<div class="in">
    <button data-a="undo" ${lv && hasBids() ? '' : 'disabled'}>↶ Undo</button>
    <button data-a="pass" ${lv ? '' : 'disabled'}>Unsold</button>
    <button data-a="sold" class="sold" ${canSell ? '' : 'disabled'}>SOLD${canSell ? `<small>to ${esc(L.name)} · ${S.live.price} pts</small>` : ''}</button>
    <button data-a="next" class="next">Next →</button></div>`;
  const A = { undo, pass, sold, next };
  $('ab').querySelectorAll('[data-a]').forEach(b => b.onclick = () => A[b.dataset.a]());
}
function openExact(oid) {
  const o = own(oid), s = stats(oid);
  ov.hidden = false;
  ov.innerHTML = `<div class="sheet"><h3>${av(o)} ${esc(o.name)} bids</h3>
    <input id="exv" type="number" inputmode="numeric" min="1" value="${hasBids() ? S.live.price + 5 : Math.max(base(liveP()), 5)}">
    <p class="hint">Current ${hasBids() ? S.live.price : 'opening ' + minNext()} · ${esc(o.name)} has ${s.left} points left</p>
    <div class="row"><button id="exC">Cancel</button><button id="exO" class="primary">Place bid</button></div></div>`;
  const inp = $('exv'); inp.focus(); inp.select();
  const close = () => { ov.hidden = true; ov.innerHTML = ''; };
  $('exC').onclick = close;
  ov.onclick = e => { if (e.target === ov) close(); };
  const ok = () => { if (bid(oid, 0, Math.round(+inp.value))) { step = 1; close(); } };
  $('exO').onclick = ok; inp.onkeydown = e => { if (e.key === 'Enter') ok(); if (e.key === 'Escape') close(); };
}
function renderPlayers() {
  if (!$('plb')) {
    $('tb').innerHTML = `<div class="pbar" id="plb"><div class="seg" id="pf"></div><input id="pq" type="search" placeholder="Search players" value="${esc(qs)}"></div><div class="plist" id="plist"></div>`;
    $('pq').oninput = () => { qs = $('pq').value.trim().toLowerCase(); renderPlayers(); };
  }
  const all = PL(), cnt = k => all.filter(x => x.status === k).length;
  $('pf').innerHTML = ['all', 'pending', 'sold', 'unsold'].map(k => `<button data-f="${k}" class="${qf === k ? 'on' : ''}">${k === 'pending' ? 'To go' : cap(k)} ${k === 'all' ? all.length : cnt(k)}</button>`).join('');
  $('pf').querySelectorAll('[data-f]').forEach(b => b.onclick = () => { qf = b.dataset.f; renderPlayers(); });
  const list = all.filter(x => (qf === 'all' || x.status === qf) && (!qs || x.name.toLowerCase().includes(qs)));
  $('plist').innerHTML = list.map(x => {
    const pp = P(x), so = own(x.soldTo);
    const line = x.status === 'sold' ? `Sold to ${esc(so && so.name)} · ${x.price} pts` : x.status === 'unsold' ? 'Unsold — tap to auction again' : x.id === S.live.cur ? 'On the screen now' : `${pp.n} · base ${base(x)}`;
    return `<div class="pr ${x.status} ${x.id === S.live.cur ? 'cur' : ''}" data-p="${esc(x.id)}" style="--pc:${pp.c}" role="button" tabindex="0">
      <span class="pt">${imgOk(x.img) ? `<img src="${esc(x.img)}" alt="">` : SIL}</span>
      <span class="pi"><b>${esc(x.name)}</b><small>${line}</small></span>
      <span class="chip" style="--pt:${pp.t}">${esc(x.pos)}</span>
      ${x.status === 'sold' ? `<button data-rv="${esc(x.id)}">Undo sale</button>` : ''}</div>`;
  }).join('') || '<p class="hint">No players match.</p>';
  $('plist').querySelectorAll('[data-p]').forEach(r => {
    r.onclick = e => { if (e.target.closest('[data-rv]')) return; if (r.classList.contains('sold')) return; pick(r.dataset.p); if (liveP() && S.live.cur === r.dataset.p) { tab = 'auction'; $('tb').innerHTML = ''; hostData(); } };
    r.onkeydown = e => { if (e.key === 'Enter') r.click(); };
  });
  $('plist').querySelectorAll('[data-rv]').forEach(b => b.onclick = () => revert(b.dataset.rv));
}
function squadCards(cls) {
  return OW().map((o, i) => {
    const s = stats(o.id);
    const items = s.mine.map(m => { const pp = P(m); return `<li style="--pc:${pp.c};--pt:${pp.t}"><span class="c">${esc(m.pos)}</span><span>${esc(m.name)}</span><b>${m.price}</b></li>`; }).join('')
      + Array.from({ length: Math.max(0, s.slots) }, () => '<li class="e"><span class="c"></span><span>Open slot</span></li>').join('');
    return cls === 'rc'
      ? `<div class="rc" style="--oc:${col(o.color)};animation-delay:${i * 0.08}s"><h3>${av(o)}<span>${esc(o.name)}</span></h3><ul>${items}</ul><div class="rt"><span>Spent <b>${s.spent}</b></span><span>Left <b>${s.left}</b></span></div></div>`
      : `<div class="sqc" style="--oc:${col(o.color)}"><h4>${av(o)}<span>${esc(o.name)}</span><em>${s.left}</em></h4><ul>${items}</ul><p class="hint" style="margin-top:6px">Spent ${s.spent} · ${s.mine.length}/${S.settings.maxP} players</p></div>`;
  }).join('');
}
function renderSquads() {
  const onScreen = S.settings.view === 'results';
  $('tb').innerHTML = `<div class="opt" style="margin-bottom:12px"><span class="hint">Every owner's players and what they paid.</span>
    <button id="tgR" class="${onScreen ? '' : 'primary'}">${onScreen ? 'Back to player card on projector' : 'Show final results on projector'}</button></div>
    <div class="sqg">${squadCards('sqc')}</div>`;
  $('tgR').onclick = () => setView(onScreen ? 'card' : 'results');
}

/* ───────── setup ───────── */
const deb = {};
const wdeb = (path, val) => { clearTimeout(deb[path]); deb[path] = setTimeout(() => write({ [path]: val }), 350); };
function readImg(file, w, h, cb) {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => { const im = new Image(); im.onload = () => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    const k = Math.max(w / im.width, h / im.height), dw = im.width * k, dh = im.height * k;
    x.drawImage(im, (w - dw) / 2, (h - dh) / 2.6, dw, dh); cb(c.toDataURL('image/jpeg', 0.8));
  }; im.onerror = () => toast('That file is not an image'); im.src = r.result; };
  r.readAsDataURL(file);
}
function arm(btn, fn) { btn.onclick = () => { if (btn.classList.contains('arm')) { fn(); return; } const t = btn.textContent; btn.classList.add('arm'); btn.textContent = 'Tap again to confirm'; setTimeout(() => { btn.classList.remove('arm'); btn.textContent = t; }, 3000); }; }
const resetSetupSoon = () => setTimeout(() => { if (tab === 'setup' && route() === 'host') renderSetup(); }, 60);
function renderSetup() {
  const s = S.settings;
  $('tb').innerHTML = `<div id="setup" class="setup">
  <section class="sc"><h3>Projector screen</h3>
    <div class="opt"><span>Show on projector</span><div class="seg" id="vw"><button data-v="card" class="${s.view !== 'results' ? 'on' : ''}">Player card</button><button data-v="results" class="${s.view === 'results' ? 'on' : ''}">Final results</button></div></div>
    <label class="opt"><span>Show every owner's points under the card</span><input type="checkbox" id="sO" ${s.showOwners ? 'checked' : ''}></label></section>
  <section class="sc"><h3>Rules</h3>
    <div class="g3"><label>Auction title<input id="sT" value="${esc(s.title)}"></label><label>Points per owner<input id="sB" type="number" min="1" inputmode="numeric" value="${s.budget}"></label><label>Players per owner<input id="sM" type="number" min="1" max="20" inputmode="numeric" value="${s.maxP}"></label></div>
    <label class="opt"><span>Keep 1 point back for every empty squad slot</span><input type="checkbox" id="sR" ${s.reserve ? 'checked' : ''}></label></section>
  <section class="sc"><h3>Owners</h3><p class="hint">Tap a circle to add a photo or logo. The colour is used for their bids on the projector.</p>
    ${OW().map(o => `<div class="erow o"><label class="upl">${imgOk(o.img) ? `<img src="${esc(o.img)}" alt="">` : av(o)}<input type="file" accept="image/*" data-oi="${esc(o.id)}" aria-label="Owner photo"></label>
      <input data-on="${esc(o.id)}" value="${esc(o.name)}" aria-label="Owner name"><input type="color" data-oc="${esc(o.id)}" value="${col(o.color)}" aria-label="Owner colour">
      <button class="sm" data-ox="${esc(o.id)}" ${o.img ? '' : 'disabled'}>Remove photo</button></div>`).join('')}</section>
  <section class="sc"><h3>Players (${PL().length})</h3><p class="hint">Sample names are filled in — replace them with your players. Tap the box on the left to add a photo. This list order is the auction order.</p>
    ${PL().map(p => { const pp = P(p); return `<div class="erow p"><label class="upl sq" style="--pc:${pp.c}">${imgOk(p.img) ? `<img src="${esc(p.img)}" alt="">` : 'Photo'}<input type="file" accept="image/*" data-pi="${esc(p.id)}" aria-label="Player photo"></label>
      <input data-pn="${esc(p.id)}" value="${esc(p.name)}" aria-label="Player name"><select data-pp="${esc(p.id)}" aria-label="Position">${POSK.map(k => `<option value="${k}" ${p.pos === k ? 'selected' : ''}>${k}</option>`).join('')}</select>
      <input type="number" min="1" inputmode="numeric" data-pb="${esc(p.id)}" value="${base(p)}" aria-label="Base price" title="Base price">
      <input data-pt="${esc(p.id)}" value="${esc(p.note)}" placeholder="Club or note (optional)" aria-label="Note">
      <button class="sm" data-px="${esc(p.id)}" aria-label="Delete player">✕</button></div>`; }).join('')}
    <div class="row"><button id="pAdd">Add a player</button><button id="pClr" class="danger">Delete all players</button></div></section>
  <section class="sc"><h3>Add many players at once</h3><p class="hint">One per line: <b>Name, Position, Base price</b> — e.g. <i>Rahul Bheke, DEF, 3</i>. Positions: GK, DEF, MID, FWD. Position and price are optional.</p>
    <textarea id="bulk" placeholder="Sunil Chhetri, FWD, 5&#10;Gurpreet Sandhu, GK, 4"></textarea><div><button id="bAdd">Add these players</button></div></section>
  <section class="sc"><h3>Start over</h3><div class="row"><button id="rRes" class="danger">Restart auction (keep owners and players)</button><button id="rAll" class="danger">Reset everything to sample data</button></div>
    <p class="hint">${mode === 'fb' ? 'Live sync is on · room “' + esc(ROOM) + '”.' : 'Same-laptop mode · data is saved in this browser.'}</p></section></div>`;
  const q = s => $('tb').querySelectorAll(s);
  q('#vw [data-v]').forEach(b => b.onclick = () => { setView(b.dataset.v); resetSetupSoon(); });
  $('sO').onchange = e => write({ 'settings/showOwners': e.target.checked });
  $('sT').oninput = e => wdeb('settings/title', e.target.value || 'Football Player Auction');
  $('sB').onchange = e => write({ 'settings/budget': Math.max(1, Math.round(+e.target.value) || 100) });
  $('sM').onchange = e => write({ 'settings/maxP': Math.min(20, Math.max(1, Math.round(+e.target.value) || 6)) });
  $('sR').onchange = e => write({ 'settings/reserve': e.target.checked });
  q('[data-on]').forEach(i => i.oninput = () => wdeb('owners/' + i.dataset.on + '/name', i.value));
  q('[data-oc]').forEach(i => i.oninput = () => wdeb('owners/' + i.dataset.oc + '/color', i.value));
  q('[data-oi]').forEach(i => i.onchange = () => readImg(i.files[0], 200, 200, d => { write({ ['owners/' + i.dataset.oi + '/img']: d }); resetSetupSoon(); }));
  q('[data-ox]').forEach(b => b.onclick = () => { write({ ['owners/' + b.dataset.ox + '/img']: '' }); resetSetupSoon(); });
  q('[data-pn]').forEach(i => i.oninput = () => wdeb('players/' + i.dataset.pn + '/name', i.value));
  q('[data-pt]').forEach(i => i.oninput = () => wdeb('players/' + i.dataset.pt + '/note', i.value));
  q('[data-pp]').forEach(i => i.onchange = () => { write({ ['players/' + i.dataset.pp + '/pos']: i.value }); resetSetupSoon(); });
  q('[data-pb]').forEach(i => i.onchange = () => write({ ['players/' + i.dataset.pb + '/base']: Math.max(1, Math.round(+i.value) || 1) }));
  q('[data-pi]').forEach(i => i.onchange = () => readImg(i.files[0], 400, 480, d => { write({ ['players/' + i.dataset.pi + '/img']: d }); resetSetupSoon(); }));
  q('[data-px]').forEach(b => b.onclick = () => { const id = b.dataset.px, patch = { ['players/' + id]: null }; if (S.live.cur === id) patch.live = resetLive('', 'reset'); write(patch); resetSetupSoon(); });
  const maxOrder = () => PL().reduce((m, p) => Math.max(m, p.order || 0), -1);
  $('pAdd').onclick = () => { write({ ['players/' + nid('p')]: { name: 'New player', pos: 'MID', base: 1, note: '', img: '', order: maxOrder() + 1, status: 'pending', soldTo: '', price: 0 } }); resetSetupSoon(); };
  arm($('pClr'), () => { write({ players: null, live: resetLive('', 'reset') }); resetSetupSoon(); });
  $('bAdd').onclick = () => {
    const lines = $('bulk').value.split('\n').map(l => l.trim()).filter(Boolean); if (!lines.length) return;
    let o = maxOrder(); const patch = {};
    lines.forEach(l => { const [n, ps, b] = l.split(',').map(x => (x || '').trim()); const k = (ps || '').toUpperCase();
      patch['players/' + nid('p')] = { name: n || 'Player', pos: POS[k] ? k : 'MID', base: Math.max(1, Math.round(+b) || 1), note: '', img: '', order: ++o, status: 'pending', soldTo: '', price: 0 }; });
    write(patch); toast(lines.length + ' players added'); resetSetupSoon();
  };
  arm($('rRes'), () => { const patch = { live: resetLive('', 'reset'), 'settings/view': 'card' }; PL().forEach(p => { patch['players/' + p.id + '/status'] = 'pending'; patch['players/' + p.id + '/soldTo'] = ''; patch['players/' + p.id + '/price'] = 0; }); write(patch); toast('Auction restarted'); resetSetupSoon(); });
  arm($('rAll'), () => { replaceAll(fresh()); toast('Reset to sample data'); resetSetupSoon(); });
}

/* ───────── host keyboard (laptop) ───────── */
addEventListener('keydown', e => {
  if (route() !== 'host' || tab !== 'auction' || !ov.hidden) return;
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase(), list = OW();
  if (/^[1-9]$/.test(k) && list[+k - 1]) { e.preventDefault(); const b = app.querySelector(`[data-o="${CSS.escape(list[+k - 1].id)}"]`); if (b) b.click(); }
  else if (k === 'u') undo(); else if (k === 's') sold(); else if (k === 'p') pass(); else if (k === 'n') next();
});

/* ───────── projector ───────── */
let scrC = null, uiT = 0;
function screenBuild() {
  app.innerHTML = `<div class="scr" id="scr">
    <div class="bg"><i class="beam b1"></i><i class="beam b2"></i><i class="beam b3"></i><div class="pitch"></div><div class="rings"><i></i><i></i><i></i></div><div class="dust" id="dust"></div></div>
    <div class="prog"><i id="pg"></i></div>
    <header class="sh"><button class="ghost" data-back>← Back</button><div class="st"><b id="sT"></b><span id="sL"></span></div><button class="ghost" id="fsb">Full screen</button></header>
    <main class="stage" id="stage"><div class="cw" id="cw"></div>
      <div class="bid"><div class="bl" id="bl">Current bid</div><div class="bn"><span id="bn">0</span><em>pts</em></div><div class="jmp" id="jmp"></div>
        <div class="lead" id="ld"></div><ol class="tick" id="tk"></ol></div></main>
    <div class="idle" id="idle"></div>
    <section class="res" id="res"><div class="rh"><h2 id="rT">Final squads</h2><button id="pdf">Download PDF</button></div><div class="rg" id="rg"></div></section>
    <footer class="obar" id="obar"></footer>
    <div class="over" id="over"></div><canvas id="cf"></canvas></div>`;
  makeDust($('dust'));
  scrC = { card: '', leader: null, ev: S.live.ev.t, shown: null, view: '', res: '' };
  app.querySelector('[data-back]').onclick = () => { try { document.fullscreenElement && document.exitFullscreen(); } catch (e) {} go(''); };
  $('fsb').onclick = () => { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); } catch (e) {} awake(); };
  $('pdf').onclick = downloadPDF;
  const scr = $('scr');
  const show = () => { scr.classList.add('ui'); clearTimeout(uiT); uiT = setTimeout(() => scr.classList.remove('ui'), 2500); };
  scr.addEventListener('mousemove', show); scr.addEventListener('touchstart', show, { passive: true });
  const hide = () => { clearTimeout(uiT); scr.classList.remove('ui'); };
  scr.addEventListener('mouseleave', hide); document.documentElement.addEventListener('mouseleave', hide); show();
  scr.classList.toggle('isfs', !!document.fullscreenElement);
}

/* ───────── animated welcome screen ───────── */
function idleHTML(st, owners, done) {
  let i = 0;
  const words = String(st.title).split(/\s+/).map(w => '<span class="w" aria-hidden="true">' + [...w].map(c => '<span class="ch" style="--i:' + (i++) + '">' + esc(c) + '</span>').join('') + '</span>').join(' ');
  const label = owners ? (done ? 'Next player coming up' : 'Welcome to') : 'Waiting for the host';
  const sub = owners
    ? `<small class="is"><span style="--k:0"><em data-to="${owners}">0</em> owners</span><span style="--k:1"><em data-to="${st.budget}">0</em> points each</span><span style="--k:2"><em data-to="${st.maxP}">0</em> players per squad</span></small>`
    : `<small class="is"><span style="--k:0">Open Host controls to begin</span></small>`;
  return `<div class="iw"><span class="il">${label}</span><b class="it" aria-label="${esc(st.title)}">${words}</b>${sub}</div>`;
}
function countUp(root) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.querySelectorAll('[data-to]').forEach((el, n) => {
    const to = +el.dataset.to; if (still) { el.textContent = to; return; }
    const t0 = performance.now() + 1300 + n * 180, d = 1100;
    const f = now => { if (!el.isConnected) return; const k = Math.max(0, Math.min(1, (now - t0) / d)); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
}
function makeDust(box) {
  if (!box) return;
  for (let n = 0; n < 26; n++) { const i = document.createElement('i'); i.style.cssText = `--x:${(Math.random() * 100).toFixed(1)}%;--s:${(.3 + Math.random() * .6).toFixed(2)}vh;--d:${(14 + Math.random() * 16).toFixed(1)}s;--l:-${(Math.random() * 30).toFixed(1)}s;--dx:${((Math.random() - .5) * 14).toFixed(1)}vw`; box.appendChild(i); }
}
let raf = 0;
function countTo(el, to) {
  const from = scrC.shown; scrC.shown = to;
  if (from == null || from === to) { el.textContent = to; return; }
  cancelAnimationFrame(raf);
  const t0 = performance.now(), d = Math.min(700, 180 + Math.abs(to - from) * 45);
  const f = now => { const k = Math.min(1, (now - t0) / d), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(from + (to - from) * e); if (k < 1) raf = requestAnimationFrame(f); };
  raf = requestAnimationFrame(f);
}
const restart = (el, cls) => { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
function cardHTML(p) {
  const pp = P(p);
  return `<div class="pc enter" style="--pc:${pp.c};--pt:${pp.t}">
    <div class="ph">${imgOk(p.img) ? `<img src="${esc(p.img)}" alt="">` : SIL}</div>
    <div class="pp"><b>${esc(p.pos)}</b><span>${pp.n}</span></div>
    <div class="pb"><small>Base</small><b>${base(p)}</b></div>
    <div class="pf"><div class="pn">${esc(p.name)}</div>${p.note ? `<div class="pt">${esc(p.note)}</div>` : ''}</div><div class="bar"></div></div>`;
}
function screenData() {
  if (!$('scr')) screenBuild();
  const scr = $('scr'), st = S.settings, p = pl(S.live.cur), all = PL(), done = all.filter(x => x.status === 'sold').length;
  $('sT').textContent = st.title;
  $('pg').style.width = (all.length ? done / all.length * 100 : 0) + '%';
  const results = st.view === 'results';
  $('sL').textContent = results ? done + ' players sold' : p ? 'Player ' + (all.findIndex(x => x.id === p.id) + 1) + ' of ' + all.length + ' · ' + done + ' sold' : done + ' of ' + all.length + ' sold';
  const pp = p ? P(p) : POS.MID;
  scr.style.setProperty('--pc', pp.c); scr.style.setProperty('--pt', pp.t);
  scr.classList.toggle('vres', results);
  scr.classList.toggle('isidle', !p && !results);
  scr.classList.toggle('ob-on', !!st.showOwners && !results && OW().length > 0);

  if (results) {
    const key = JSON.stringify([OW(), all.map(x => [x.id, x.status, x.soldTo, x.price, x.name, x.pos]), st.maxP, st.budget]);
    if (scrC.res !== key) { scrC.res = key; $('rg').innerHTML = squadCards('rc'); }
  } else scrC.res = '';

  if (!p) {
    const owners = OW().length, ik = [owners, done, st.title, st.budget, st.maxP].join('|'), idle = $('idle');
    if (idle.dataset.k !== ik) { idle.dataset.k = ik; idle.innerHTML = idleHTML(st, owners, done); countUp(idle); }
    scrC.card = ''; scrC.leader = null; scrC.shown = null;
  } else {
    $('idle').dataset.k = '';
    const ck = [p.id, p.name, p.pos, p.base, p.note, (p.img || '').length].join('|');
    if (ck !== scrC.card) { const fresh = scrC.card.split('|')[0] !== p.id; scrC.card = ck; $('cw').innerHTML = cardHTML(p); if (!fresh) $('cw').firstElementChild.classList.remove('enter'); }
    const isSold = p.status === 'sold';
    const shown = isSold ? p.price : hasBids() ? S.live.price : base(p);
    $('bl').textContent = isSold ? 'Final price' : p.status === 'unsold' ? 'No sale' : hasBids() ? 'Current bid' : 'Opening bid';
    countTo($('bn'), shown);
    const lid = isSold ? p.soldTo : S.live.leader;
    if (lid !== scrC.leader) {
      scrC.leader = lid; const L = own(lid);
      $('ld').innerHTML = L ? `${av(L)}<div style="--oc:${col(L.color)}"><small>${isSold ? 'Bought by' : 'Leading bid'}</small><b>${esc(L.name)}</b></div>`
        : `<div class="wait"><i></i>Waiting for the first bid</div>`;
      $('ld').style.setProperty('--oc', L ? col(L.color) : '#fff');
      restart($('ld'), 'in');
    }
    const h = S.live.hist.slice(-5).reverse();
    $('tk').innerHTML = isSold ? '' : h.map(b => { const o = own(b.o); return o ? `<li style="--oc:${col(o.color)}">${av(o)}<span>${esc(o.name)}</span><em>${b.p}</em></li>` : ''; }).join('');
  }

  if (!results && OW().length) {
    $('obar').innerHTML = OW().map(o => { const s = stats(o.id); return `<div class="ot ${s.full ? 'full' : ''} ${liveP() && S.live.leader === o.id ? 'lead' : ''}" style="--oc:${col(o.color)}">${av(o)}<div class="n">${esc(o.name)}</div><div class="p">${s.left}<small> pts</small></div>${dots(s.mine.length, st.maxP)}</div>`; }).join('');
  }

  const over = $('over');
  if (p && !results && (p.status === 'sold' || p.status === 'unsold')) {
    const k = p.id + p.status + p.soldTo + p.price;
    if (over.dataset.k !== k) {
      over.dataset.k = k;
      const o = own(p.soldTo);
      over.innerHTML = p.status === 'sold'
        ? `<div class="ovc" style="--oc:${col(o && o.color)}"><div class="ovp">${esc(p.name)} · ${P(p).n}</div><div class="ovs">SOLD</div><div class="ovw">${av(o)}<div><small>to</small><b>${esc(o && o.name)}</b></div><div class="ovpr"><small>for</small><b>${p.price} pts</b></div></div></div>`
        : `<div class="ovc uns"><div class="ovp">${esc(p.name)} · ${P(p).n}</div><div class="ovs">UNSOLD</div></div>`;
    }
    over.classList.add('on'); scr.classList.add('done');
  } else { over.classList.remove('on', 'slam'); over.dataset.k = ''; scr.classList.remove('done'); }

  if (S.live.ev.t !== scrC.ev) {
    scrC.ev = S.live.ev.t; const e = S.live.ev;
    if (e.type === 'bid') { restart($('bn'), 'pop'); if (e.jump > 1) { $('jmp').textContent = '+' + e.jump; restart($('jmp'), 'go'); } }
    if (e.type === 'sold' || e.type === 'unsold') { restart(over, 'slam'); if (e.type === 'sold') confetti([col(own(e.o) && own(e.o).color), '#ffffff', pp.c]); }
  }
}
function confetti(colors) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = $('cf'); if (!cv) return;
  const W = cv.width = innerWidth, H = cv.height = innerHeight, x = cv.getContext('2d');
  const ps = Array.from({ length: 220 }, () => ({ x: W / 2 + (Math.random() - .5) * W * .3, y: H * .45, vx: (Math.random() - .5) * W * .022, vy: -Math.random() * H * .03 - H * .008, s: 6 + Math.random() * 9, r: Math.random() * 6, vr: (Math.random() - .5) * .3, c: colors[Math.floor(Math.random() * colors.length)] }));
  const t0 = performance.now();
  const f = now => {
    const t = now - t0; x.clearRect(0, 0, W, H); if (t > 3600 || !$('cf')) { x.clearRect(0, 0, W, H); return; }
    x.globalAlpha = Math.min(1, (3600 - t) / 800);
    ps.forEach(q => { q.vy += H * .0009; q.vx *= .99; q.x += q.vx; q.y += q.vy; q.r += q.vr; x.save(); x.translate(q.x, q.y); x.rotate(q.r); x.fillStyle = q.c; x.fillRect(-q.s / 2, -q.s / 4, q.s, q.s / 2); x.restore(); });
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
}

/* ───────── PDF of final results ───────── */
function downloadPDF() {
  const btn = $('pdf'); btn.disabled = true; btn.textContent = 'Preparing PDF…';
  const libs = window.jspdf ? Promise.resolve() : loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js').then(() => loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js'));
  libs.then(() => {
    const { jsPDF } = window.jspdf, doc = new jsPDF({ unit: 'pt', format: 'a4' }), st = S.settings;
    const W = doc.internal.pageSize.getWidth();
    const hex = h => { h = col(h).slice(1); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
    doc.setFillColor(10, 13, 18); doc.rect(0, 0, W, 92, 'F');
    doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(22); doc.text(st.title, 40, 46);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(180);
    const d = new Date();
    doc.text('Final squads  ·  ' + d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) + '  ·  ' + st.budget + ' points per owner', 40, 70);
    doc.autoTable({ startY: 112, head: [['Owner', 'Players', 'Points spent', 'Points left']], body: OW().map(o => { const s = stats(o.id); return [o.name, s.mine.length + ' / ' + st.maxP, s.spent, s.left]; }),
      theme: 'grid', headStyles: { fillColor: [25, 33, 45] }, styles: { fontSize: 10 }, columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right' } }, margin: { left: 40, right: 40 } });
    OW().forEach(o => {
      const s = stats(o.id);
      let y = doc.lastAutoTable.finalY + 26; if (y > 740) { doc.addPage(); y = 50; }
      doc.setFillColor(...hex(o.color)); doc.circle(46, y - 4, 5, 'F');
      doc.setTextColor(20); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text(o.name, 58, y);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(110); doc.text('Spent ' + s.spent + '  ·  Left ' + s.left, W - 40, y, { align: 'right' });
      const body = s.mine.map((m, i) => [i + 1, m.name, P(m).n, m.price]);
      doc.autoTable({ startY: y + 8, head: [['#', 'Player', 'Position', 'Points']], body: body.length ? body : [['', 'No players bought', '', '']],
        foot: [['', '', 'Total', s.spent]], theme: 'striped', headStyles: { fillColor: hex(o.color), textColor: 20 }, footStyles: { fillColor: [240, 240, 240], textColor: 20 },
        styles: { fontSize: 10 }, columnStyles: { 0: { cellWidth: 26 }, 3: { halign: 'right', cellWidth: 70 } }, margin: { left: 40, right: 40 } });
    });
    const uns = PL().filter(p => p.status !== 'sold');
    if (uns.length) {
      let y = doc.lastAutoTable.finalY + 26; if (y > 740) { doc.addPage(); y = 50; }
      doc.setTextColor(20); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text('Not sold (' + uns.length + ')', 40, y);
      doc.autoTable({ startY: y + 8, head: [['Player', 'Position']], body: uns.map(p => [p.name, P(p).n]), theme: 'plain', styles: { fontSize: 10 }, margin: { left: 40, right: 40 } });
    }
    doc.save((st.title || 'auction').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') + '-results.pdf');
  }).catch(() => toast('Could not create the PDF — check the internet connection')).finally(() => { btn.disabled = false; btn.textContent = 'Download PDF'; });
}

document.addEventListener('fullscreenchange', () => { const s = $('scr'); if (s) s.classList.toggle('isfs', !!document.fullscreenElement); });
addEventListener('resize', () => { if (route() === 'screen' && scrC) { const c = $('cf'); if (c) { c.width = innerWidth; c.height = innerHeight; } } });
boot();
})();
