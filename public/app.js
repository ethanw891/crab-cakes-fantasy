{
const E = Engine, $ = s => document.querySelector(s), KEY = 'crabcakes-demo-6';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
let R = null, S = null, me = null, demo = false, D = null, busy = false, seen = '', toastT, sample;
let ui = { open: '', sure: '', tab: 'menu', fold: {}, f: {}, k: 't', rows: null, ev: null, pend: {}, st: 'event', jname: '', jmail: '' }, reading = false, season = null;

/* helpers */
const day = d => { const x = new Date(d + 'T12:00'); return isNaN(x) ? '' : x.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
const when = e => [day(e.date), e.end && e.end !== e.date ? day(e.end) : ''].filter(Boolean).join(' to ');
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const asking = () => (me?.host && S?.asks?.length) || 0;
const say = m => { $('#toast').textContent = m; clearTimeout(toastT); toastT = setTimeout(() => $('#toast').textContent = '', 3600); };
const val = (id, v) => esc(ui.f[id] ?? v ?? '');
const saved = () => (me && S?.picks[me.id]) || { c: {} };
// The order showing in a level: what they just moved, what they saved, or the host's order
const curK = () => (E.sec(S, ui.k) ? ui.k : (ui.k = E.secs(S)[0].k));
const chips = count => `<div class="chips" role="group" aria-label="Events">${E.secs(S).map(e => `<button data-act="kind" data-id="${e.k}" aria-pressed="${curK() === e.k}">${esc(e.name)}${count ? ` <span style="font-weight:400">${E.ids(S, e.k).filter(o => S.opts[o]).length} of ${e.levels * e.per}</span>` : ''}</button>`).join('')}</div>`;
const order = l => [ui.pend[l], saved().c[l], E.choices(S, l)].find(c => E.valid(S, l, c));
const dirty = () => E.slots(S).some(l => !E.valid(S, l, saved().c[l]) || String(order(l)) !== String(saved().c[l]));
const sure = (k, a, b) => ui.sure === k ? a : b;
const STATUS = { setup: 'Coming up', open: 'Picks are open', live: 'Being played', over: 'Finished' };
const LOGO = '<img class="biglogo" src="logo.png" width="900" height="702" alt="Crab Cakes Fantasy Cornhole League">';

// A tourney's picture: one a host added, or one that came with the app
const ART = { t1: 'myrtle.jpg' };
const picOf = e => e.pic === 'none' ? '' : !e.pic ? ART[e.id] || '' : e.pic.startsWith('data:') ? e.pic : `api?pic=${encodeURIComponent(e.id)}&v=${encodeURIComponent(e.pic)}`;
const art = e => { const p = e && picOf(e); return p ? `<img class="biglogo poster" src="${esc(p)}" alt="${esc(e.name)}">` : LOGO; };

/* talking to the server, or to the pretend one in the preview */
async function call(op, a = {}, e = ui.ev) {
  let res;
  // Bad signal: saving picks and refreshing are safe to repeat, so try those again before giving up
  for (let i = 0; !res; i++) try { res = await fetch('api', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op, a, e }) }); } catch {
    if (!['get', 'pick'].includes(op) || i >= 2) throw Error(op === 'pick' ? 'Your picks did NOT go through. Check your signal and tap Submit again.' : 'Could not reach the site. Check your signal and try again.');
    await new Promise(r => setTimeout(r, 900 * (i + 1)));
  }
  const j = await res.json().catch(() => ({ error: 'Could not reach the server. Check your signal.' }));
  if (!res.ok) throw Error(j.error || 'Something went wrong. Try again.');
  return j;
}
const P = `Dale Rucker|Marcus Teel|Bryce Holloway|Tanner Voss|Cody Lankford|Jamal Pruitt|Wes Carmody|Trey Boudreau|Nate Sizemore|Colt Haverty|Andre Whitlow|Riley Stamper|Gage Mullins|Luis Ocasio|Shane Purdy|Derek Fontaine|Hank Delaney|Omar Beckett|Kyle Brandvold|Zeke Tolliver`.split('|');
const Q = `Mason Cribbs|Eddie Quarles|Travis Yoder|Beau Lassiter|Corey Dunleavy|Vince Marrero|Jesse Oakes|Darnell Fitch|Reid Ambrose|Pete Sandoval|Reid Kowalczyk|Toby Ransom|Clint Maddox|Rory Whitfield|Abel Santos|Grant Pickett|Dewey Larkin|Miles Brannon|Curtis Vail|Jonah Sayre`.split('|');
const BOTS = ['Claw and Order', 'Butter Bags', 'Shell Shocked', 'Pinch Hitters', 'Low Tide Larry'];
function freshDemo() {
  const evs = Ops.SCHEDULE.map(({ id, ...e }) => E.newEvent(id, e)), s = evs[0], now = Date.now();
  E.setNames(s, 'p', P); E.setNames(s, 't', P.map((n, i) => `${n} / ${Q[i]}`)); const bounty = E.saveSec(s, { name: 'Bounty Singles', levels: 2, per: 4 }).k; E.setNames(s, bounty, Q.slice(0, 8)); s.status = 'open';
  const fill = s => BOTS.forEach((name, i) => { s.people.push({ id: 'b' + i, name, email: `player${i + 1}@example.com` }); E.pick(s, { id: 'b' + i, name }, Object.fromEntries(E.slots(s).map(l => [l, E.choices(s, l).map((o, n) => [o, n + Math.random() * 4]).sort((a, b) => a[1] - b[1]).map(x => x[0])])), now + i); });
  fill(s);
  // one finished sample, so the winner strip and season standings have something to show
  const old = E.newEvent('t0', { name: 'Sample Shootout', date: '2026-12-18', end: '2026-12-19', place: '' }); old.secs = s.secs.map(e => ({ ...e })); old.opts = { ...s.opts }; old.status = 'open'; fill(old); old.locked = true; sampleResults(old); old.status = 'over'; evs.unshift(old);
  s.asks.push({ id: 'x1', name: 'Bag Daddy Dave', email: 'dave@example.com' }, { id: 'x2', name: 'Sally Slides', email: 'sally@example.com' });
  return { main: 't1', evs, as: 'host', player: null, season: { t0: { name: old.event.name, rows: E.score(old).map(r => [r.id, r.name, r.total, r.rank]) } } };
}
// Made-up results for the preview: better levels win a little more
function sampleResults(s) {
  for (const { k } of E.secs(s)) {
    const order = E.ids(s, k).filter(o => s.opts[o]).map((o, i) => [o, i + Math.random() * 16]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
    order.forEach((o, i) => { s.stats[o] = { place: [1, 2, 3, 4, 5, 5, 7, 7, 9, 9, 9, 9, 13, 13, 13, 13][i] || 17 }; });
  }
}
function demoCall(op, a = {}, e = ui.ev) {
  const meNow = () => D.as === 'host' ? { id: 'you', name: 'You', host: true } : D.player;
  const find = id => D.evs.find(x => x.id === id), ok = s => s && (s.status !== 'setup' || s.id === D.main || D.as === 'host'), extra = {}; let s = find(e);
  const host = () => D.as === 'host' || E.fail('Only a host can do that.');
  if (op === 'as') D.as = a.who;
  else if (op === 'login') D.as = 'host';
  else if (op === 'back') { const p = s.people.find(x => x.email === String(a.email).toLowerCase()); if (!p) throw Error('That email isn\'t in this pool.'); D.player = { id: p.id, name: p.name, email: p.email, host: false }; }
  else if (op === 'ask') {
    if (!D.player) {
      if (E.key(a.name).length < 2) E.fail('Put in your name.'); if (!Ops.MAIL.test(a.email)) E.fail('Check that email address.');
      D.player = { id: 'p' + Date.now().toString(36), name: E.text(a.name, 24), email: a.email.toLowerCase(), host: false };
    }
    const o = Ops.run(s, D.player, 'ask'); if (o?.as) D.player.id = o.as;
  }
  else if (op === 'create') { host(); s = E.newEvent('t' + Date.now().toString(36), {}); Ops.run(s, meNow(), 'event', a); D.evs.push(s); }
  else if (op === 'remove') { host(); if (D.evs.length < 2) E.fail('Keep at least one tourney.'); D.evs = D.evs.filter(x => x.id !== a.id); delete D.season[a.id]; if (D.main === a.id) D.main = D.evs[0].id; s = null; }
  else if (op === 'main') { host(); D.main = a.id; }
  else if (op === 'chat') { host(); const url = Ops.chatLink(a.url); D.chat = url ? { url, who: a.who } : null; }
  else if (op === 'pic') { host(); s.event.pic = a.img ? 'data:image/jpeg;base64,' + a.img : 'none'; }
  else if (op === 'restart') { D = freshDemo(); s = null; }
  else if (op === 'season') extra.season = D.season;
  else if (op === 'sampleResults') { host(); sampleResults(s); }
  else if (op !== 'get') { if (!meNow()) E.fail('Ask to play first.'); extra.out = Ops.run(s, meNow(), op, op === 'addPerson' ? { ...a, pid: 'p' + Date.now().toString(36) } : a); }
  if (s) { if (s.status === 'over') D.season[s.id] = { name: s.event.name, rows: E.score(s).map(r => [r.id, r.name, r.total, r.rank]) }; else delete D.season[s.id]; }
  try { localStorage.setItem(KEY, JSON.stringify(D)); } catch {}
  const v = [s, find(D.main), ...D.evs].find(ok);
  return { ...extra, me: meNow(), chat: D.chat === undefined ? Ops.CHAT : D.chat, list: Ops.listFor(D.evs.map(Ops.summary), meNow(), v), main: D.main, hosts: [{ id: 'you', name: 'You' }], event: v ? Ops.view(v, meNow()) : null };
}
function take(j) {
  R = j; S = j.event; me = j.me; if (S) ui.ev = S.id; if (j.season) season = j.season;
  const sig = JSON.stringify([j.event, j.chat, j.list, j.me, j.main, j.hosts, j.setup]);
  if (sig !== seen) { seen = sig; return true; }
}
let line = Promise.resolve();   // one save at a time, in the order they were tapped
const send = (op, a, note) => (line = line.then(() => sendNow(op, a, note)));
async function sendNow(op, a, note) {
  busy = true;
  try { const j = demo ? demoCall(op, a) : await call(op, a); take(j); if (note) say(typeof note === 'function' ? note(j) : note); return j; }
  catch (x) { say(x.message); }
  finally { busy = false; render(); next(); }
}
let pollT, opening = false;
async function poll() {
  clearTimeout(pollT);
  if (!demo && !busy && !document.hidden) try { if (take(await call('get'))) render(); } catch {}
  next();
}
function next() { clearTimeout(pollT); if (!demo) pollT = setTimeout(poll, S?.mine === 'wait' ? 6000 : S?.status === 'live' || me?.host ? 8000 : 30000); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && R) poll(); });

/* screens */
// Players only see the tourney on the home page, plus any that has names in or has opened
const shown = () => R.list.filter(e => e.id === R.main || e.status !== 'setup' || e.levels > 0);
const sched = () => shown().length < 2 ? '' : `<section><div class="wrap"><h2>Tourneys</h2><ul class="list sched">${shown().filter(e => e.status !== 'setup' || !e.end || e.end >= today()).slice().sort((a, b) => (a.date || '9').localeCompare(b.date || '9')).map(e => `<li>${picOf(e) ? `<img class="thumb" src="${esc(picOf(e))}" alt="">` : ''}<b>${when(e)}</b><span class="grow">${esc(e.name)}${e.place ? `<br><span class="dim">${esc(e.place)}</span>` : ''}</span>${e.status === 'setup' ? '<span class="stat">Coming up</span>' : e.id === S?.id ? `<span class="tag">${STATUS[e.status]}</span>` : `<button data-act="see" data-id="${e.id}">${e.status === 'over' ? 'Results' : 'Open'}</button>`}</li>`).join('')}</ul></div></section>`;
const ord = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
const howto = () => { const odd = S ? E.secs(S).filter(e => e.per !== 4) : [];
  const eg = [['Smith', 1], ['Jones', 3], ['Davis', 2], ['Lee', 4]];
  return `<section class="how"><div class="wrap"><h2>How points work</h2><p>Put each level in the order you think they'll finish. You score for every name you put in the exact right spot.</p>
  <dl class="pts">${[4, 3, 2, 1].map((p, i) => `<div><dt>${ord(i + 1)} right</dt><dd>${p}</dd><dt>${p === 1 ? 'point' : 'points'}</dt></div>`).join('')}</dl>
  <h3>Example</h3><table class="eg"><thead><tr><th>Your pick</th><th>Finished</th><th>Points</th></tr></thead><tbody>${eg.map(([n, f], i) => `<tr class="${f === i + 1 ? 'hit' : ''}"><td>${i + 1}. ${n}</td><td>${ord(f)}</td><td>${f === i + 1 ? '+' + (4 - i) : '0'}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="2">Points for this level</td><td>5</td></tr></tfoot></table>
  <ul class="facts"><li>1st means the best finish <b>in that level</b>, not the whole tourney.</li>${odd.map(e => `<li>${esc(e.name)} has ${e.per} names in a level, so getting 1st right is worth ${e.per}, then one less each spot.</li>`).join('')}<li>If two in a level finish tied, either order counts.</li><li>All your levels add up. Most points wins.</li><li>Tied at the end? Most 1sts right wins, then whoever submitted first.</li></ul></div></section>`; };
// Asking to play, waiting, or turned down
const chatBtn = () => R.chat ? `<a class="chat" href="${esc(R.chat.url)}" target="_blank" rel="noopener"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4.500V17H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill="currentColor"/></svg>Message ${esc(R.chat.who || 'the host')}</a>` : '';
const backCard = () => `<form class="join" id="backform"><label>The email you signed up with<input id="bmail" type="email" autocomplete="email" maxlength="120" value="${val('bmail', '')}"></label><button class="go big">Let me back in</button>${S.locked ? '' : '<button type="button" class="chat" data-act="backin">I\'m new, sign me up</button>'}</form>`;
const backBtn = () => '<button type="button" class="chat" data-act="backin" data-on="1">Already in the pool? Get back in</button>';
const joinCard = () => ui.back ? backCard() : S.mine === 'in' ? `<div class="join" role="status"><h2>You're in, ${esc(me.name)}</h2><p>Picks aren't open yet. Come back to this page to make yours once they are.</p>${chatBtn()}</div>`
  : S.mine === 'wait' ? `<div class="join" role="status"><h2>You're on the list, ${esc(me.name)}</h2><p>${S.status === 'setup' ? 'A host has to approve you, then you can pick once picks open.' : 'You can pick as soon as a host approves you.'} This page updates by itself.${demo ? ' In this preview, switch to the host at the top and approve yourself.' : ''}</p>${backBtn()}${chatBtn()}</div>`
  : S.mine === 'no' ? `<div class="join"><h2>Not approved for this one</h2><p>Reach out if you think that's a mistake.</p>${chatBtn()}</div>`
  : `<form class="join" id="askform">${me ? '' : `<label>Your name<input id="jname" autocomplete="name" maxlength="24" value="${val('jname', '')}"></label><label>Email<input id="jmail" type="email" autocomplete="email" maxlength="120" value="${val('jmail', '')}"></label>`}<button class="go big">Ask to play</button><p>${me ? `You'll ask as ${esc(me.name)}. ` : ''}A host approves you, then you make your picks.${S.status === 'setup' ? ' Picks open soon.' : ''}</p>${backBtn()}${chatBtn()}</form>`;
const pts = n => n + (n === 1 ? ' pt' : ' pts');
const canPick = () => !!me && (me.host || S.mine === 'in');
const V = {
  home() {
    const nx = R.list.find(e => e.id === R.main && e.status === 'setup');
    // Not approved yet: just the tourney and the way in
    if (S?.shut) return `<section class="sun"><div class="wrap hero"><div><h1>${esc(S.event.name)}</h1><p>${esc([when(S.event), S.event.place].filter(Boolean).join(', '))}</p>${S.note ? `<p>${esc(S.note)}</p>` : ''}${S.locked ? `<p>Picks are locked. Already in the pool? Get back in here.</p>${backCard()}` : joinCard()}</div>${art({ ...S.event, id: S.id })}</div></section>`;
    if (!S) return `<section class="sun"><div class="wrap hero"><div><h1>${nx ? esc(nx.name) : 'Next event coming soon'}</h1>${nx ? `<p>${esc([when(nx), nx.place].filter(Boolean).join(', '))}</p>` : ''}<p>Picks aren't open yet. Check back soon.</p><div class="join">${chatBtn()}</div></div>${art(nx)}</div></section>`;
    const done = E.complete(S, saved()), row = me && S.locked && E.score(S).find(r => r.id === me.id), ask = !S.locked && !canPick();
    const line = S.note ? esc(S.note) : row ? `You're number ${row.rank} of ${S.people.length} with ${row.total} points.` : S.locked ? 'Picks are locked.' : done ? 'Your picks are in. You can change them until it starts.' : '';
    return `<section class="sun"><div class="wrap hero"><div><h1>${esc(S.event.name)}</h1><p>${esc([when(S.event), S.event.place].filter(Boolean).join(', '))}</p>${line ? `<p>${line}</p>` : ''}
      ${ask ? joinCard() : `<button class="go big" data-go="${S.locked ? 'standings' : 'picks'}">${S.locked ? 'See the standings' : done ? 'Change my picks' : 'Make my picks'}</button>`}</div>${art({ ...S.event, id: S.id })}</div></section>${sched()}${howto()}`;
  },
  picks() {
    if (!S) return V.home();
    const sl = E.slots(S), open = !S.locked && canPick(), need = open && dirty(), any = E.made(S, saved()) > 0;
    const lv = l => `<div class="lv"><h3>Level ${+l[1] + 1}</h3><ol class="ord ${S.locked ? 'fin' : ''}" data-l="${l}">${order(l).map((o, i) => { const act = S.locked && E.actual(S, l), ok = act && any && i >= act[o][0] && i <= act[o][1]; return `<li data-o="${o}" class="${i ? '' : 'top'}"><span class="no">${i + 1}</span><span class="grow"><b>${esc(S.opts[o])}</b>${open ? `<span class="worth">${pts(order(l).length - i)}</span>` : ''}</span>${open ? `<span class="mv">${[['u', -1, 'up', 'M3 12l7-7 7 7'], ['d', 1, 'down', 'M3 7l7 7 7-7']].map(([k, by, t, p]) => `<button id="${k}${o}" data-act="step" data-id="${o}" data-by="${by}" aria-label="Move ${esc(S.opts[o])} ${t}" ${i + by < 0 || i + by >= order(l).length ? 'disabled' : ''}><svg width="20" height="19" viewBox="0 0 20 19" aria-hidden="true"><path d="${p}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`).join('')}</span><button class="grip" id="g${o}" data-o="${o}" aria-label="Move ${esc(S.opts[o])}, now number ${i + 1}. Use the up and down arrow keys"><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M4 7h14M4 11h14M4 15h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button>` : !S.locked ? '' : `<b class="pt">${act ? (ok ? '+' + E.weight(order(l).length, i) : act[o][0] === act[o][1] ? `<small>Was ${act[o][0] + 1}</small>` : '0') : ''}</b>`}</li>`; }).join('')}</ol></div>`;
    const secs = E.secs(S).filter(e => sl.some(l => l[0] === e.k)), at = Math.max(0, secs.findIndex(e => e.k === ui.sec)), next = secs[at + 1];
    const part = ({ k, name }, i) => `<div class="lvs" ${i === at ? '' : 'hidden'}>${sl.filter(l => l[0] === k).map(lv).join('')}</div>`;
    const tabs = secs.length < 2 ? '' : `<div class="tabs pick" role="group" aria-label="Events">${secs.map((e, i) => `<button data-act="sec" data-id="${e.k}" aria-pressed="${i === at}">${esc(e.name)}</button>`).join('')}</div>`;
    // First time through, walk them event by event so nobody saves without seeing them all
    const bar = open && need ? `<div class="savebar"><div class="wrap">${!any && next ? `<button class="go big" data-act="sec" data-id="${next.k}">Next: ${esc(next.name)}</button>` : `<button class="go big" data-act="savePicks">${any ? 'Submit changes' : 'Submit my picks'}</button>`}</div></div>` : '';
    return `<section class="sun slim"><div class="wrap"><h1>${open ? 'Make your picks' : S.locked ? 'Your picks' : 'The names'}</h1><p>${open ? (need ? 'Slide the names or tap the arrows, best on top. Every one in the right spot scores the points shown.' : '<b class="ok">Your picks are in.</b> You can change them until it starts.') : !S.locked ? (S.mine === 'wait' ? 'You can pick as soon as a host approves you.' : 'Ask to play and you can put these in order.') : !any ? "You didn't get picks in for this one." : 'Points show up as each level finishes.'}</p>${!open && !S.locked && S.mine !== 'wait' && S.mine !== 'no' ? '<button data-go="home">Ask to play</button>' : ''}</div></section>
    <section class="list1"><div class="wrap">${tabs}${secs.map(part).join('')}</div></section>${bar}`;
  },
  standings() {
    const tabs = `<div class="tabs" role="group" aria-label="Standings"><button data-act="st" data-id="event" aria-pressed="${ui.st === 'event'}">This event</button><button data-act="st" data-id="season" aria-pressed="${ui.st === 'season'}">Season</button></div>`;
    if (ui.st === 'season') {
      const evs = Object.values(season || {}), sum = {};
      evs.forEach(e => e.rows.forEach(([id, name, pts, rk]) => { const r = sum[id] ??= { id, name, pts: 0, won: 0, n: 0 }; r.name = name; r.pts += pts; r.n++; if (rk === 1) r.won++; }));
      const rows = Object.values(sum).sort((a, b) => b.pts - a.pts || b.won - a.won);
      return `<section class="sun slim"><div class="wrap"><h1>Season standings</h1><p style="margin-top:8px">${evs.length ? `${evs.length} finished event${evs.length > 1 ? 's' : ''}, all points added up.` : 'Every finished event adds to these.'}</p></div></section><section><div class="wrap">${tabs}<ol class="rank">${rows.map((r, i) => `<li class="${r.id === me?.id ? 'mine' : ''}"><div class="r"><span class="n">${i + 1}</span><span><b>${esc(r.name)}</b><br><span class="stat">${r.n} played${r.won ? `, ${r.won} won` : ''}</span></span><span class="tot">${r.pts}</span></div></li>`).join('') || `<li style="padding:14px 0">${season ? 'No finished events yet.' : 'Loading.'}</li>`}</ol></div></section>`;
    }
    if (!S) return V.home();
    const rows = E.score(S), all = E.slots(S).length;
    if (!S.locked) return `<section class="sun slim"><div class="wrap"><h1>Standings</h1><p style="margin-top:8px">${S.people.length} in so far. Points show here once it starts.</p></div></section><section><div class="wrap">${tabs}<ul class="list">${S.people.map(e => { const k = S.picks[e.id] || { c: {} }, full = k.done ?? E.complete(S, k), n = k.n ?? E.made(S, k); return `<li class="${e.id === me?.id ? 'mine' : ''}"><b class="grow">${esc(e.name)}</b><span class="stat">${full ? 'Picks are in' : `${n} of ${all} levels done`}</span></li>`; }).join('') || '<li>Nobody yet. Be the first.</li>'}</ul></div></section>`;
    return `<section class="sun slim"><div class="wrap"><h1>${S.status === 'over' && rows[0] ? `Winner: ${esc(rows[0].name)}` : 'Standings'}</h1><p style="margin-top:8px">${S.status === 'over' ? 'Final results.' : `${E.decided(S).length} of ${all} levels decided. Tap a name to see their picks.`}</p></div></section>
    <section><div class="wrap">${tabs}<ol class="rank">${rows.map(r => { const o = ui.open === r.id; return `<li class="${r.id === me?.id ? 'mine' : ''}"><button class="r" data-act="open" data-id="${esc(r.id)}" aria-expanded="${o}"><span class="n">${r.rank}</span><span><b>${esc(r.name)}</b></span><span class="tot">${r.total}</span></button>
      ${o ? `<div class="open">${r.levels.map(x => `<div style="margin-top:8px"><b>${esc(E.levelName(S, x.l))}</b><b>${x.done ? x.pts : 'Not done'}</b></div>${x.picks.map((q, i) => `<div class="stat"><span>${i + 1}. ${esc(S.opts[q.o])}</span><span>${x.done ? (q.ok ? '+' + q.pts : '0') : ''}</span></div>`).join('')}`).join('') || 'No picks in.'}</div>` : ''}</li>`; }).join('')}</ol></div></section>`;
  },
  login() {
    if (me?.host) return V.host();
    const claim = R.setup;
    return `<section class="sun"><div class="wrap"><h1>${claim ? 'Set up your app' : 'Host sign in'}</h1><p style="margin:10px 0 16px">${claim ? "You're the first one here, so this login becomes the main host. You can add more hosts after." : "Players don't need this. If you're here to play, go to Home and ask to play."}${demo ? ' In this preview, leave it blank and tap Sign in.' : ''}</p>
    <form class="login" id="loginform"><label>Name<input id="lname" autocomplete="username" maxlength="24" value="${val('lname', '')}"></label><label>Password${claim ? ', 8 characters or more' : ''}<input id="lpass" type="password" autocomplete="${claim ? 'new-password' : 'current-password'}"></label><label class="keep"><input id="lkeep" type="checkbox" ${ui.keep === false ? '' : 'checked'}>Keep me signed in on this device</label><button class="go">${claim ? 'Become the host' : 'Sign in'}</button></form></div></section>`;
  },
  host() {
    if (!me?.host) return V.login();
    if (!S) ui.tab = 'tourneys';
    const t = ui.tab, up = S && S.status === 'setup', ready = S ? E.slots(S).length : 0, all = S ? E.secs(S).reduce((n, e) => n + e.levels, 0) : 0, n = S?.asks.length || 0, inn = S?.people.length || 0, done = S ? subbed() : 0;
    if (t !== 'menu') return `<section class="sun slim"><div class="wrap"><button class="back" data-act="tab" data-id="menu"><svg width="12" height="20" viewBox="0 0 12 20" aria-hidden="true"><path d="M10 2L2 10l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>Host menu</button><h1>${t === 'results' && !S.locked ? 'Lock picks' : PAGES[t]}</h1></div></section><section class="list1"><div class="wrap">${H[t]()}</div></section>`;
    const big = up ? (ready ? '<button class="big" data-act="openPicks">Open picks now</button><p>People can sign up now. They won\'t see names or pick until you open.</p>' : '<p>People can sign up now. Put the names in, then open picks.</p>')
      : S.status === 'open' ? '<button class="big" data-act="copy">Copy the link to send</button>' : '';
    const go = (id, title, sub, hot) => `<button class="go2 ${hot ? 'hot' : ''}" data-act="tab" data-id="${id}"><span><b>${title}</b><small>${sub}</small></span><svg width="12" height="20" viewBox="0 0 12 20" aria-hidden="true"><path d="M2 2l8 8-8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
    return `<section class="sun slim"><div class="wrap ctl"><h1>${esc(S.event.name)}</h1><p><b>${{ setup: 'Picks are closed', open: 'Picks are open', live: 'Picks are locked, games on', over: 'Finished' }[S.status]}</b></p>${big}</div></section>
    <section class="list1"><div class="wrap menu">
      ${go('people', 'Approve people', n ? `${n} waiting on you` : 'Nobody is waiting', n)}
      ${go('players', 'Players', `${inn} in, ${done} submitted picks`)}
      ${go('levels', 'Names and levels', ready >= all ? `All ${all} levels are ready` : `${ready} of ${all} levels ready`, !ready)}
      ${go('results', S.locked ? 'Results' : 'Lock picks', S.locked ? (S.status === 'over' ? 'Finished' : `${E.decided(S).length} of ${E.slots(S).length} levels scored`) : 'Do this right before the first match')}
      ${go('tourneys', 'Tourneys', 'Switch, add, edit or put up a picture')}
      ${go('settings', 'Settings', 'Hosts, Messenger button, password')}
    </div></section>`;
  }
};
const PAGES = { people: 'Approve people', players: 'Players', levels: 'Names and levels', results: 'Results', tourneys: 'Tourneys', settings: 'Settings' };
const subbed = () => S.people.filter(e => S.picks[e.id]?.done ?? E.complete(S, S.picks[e.id])).length;
// A big row that opens in place, for things you only need now and then
const fold = (id, title, body, open) => { const o = ui.fold[id] ?? !!open; return `<div class="fold ${o ? 'on' : ''}"><button data-act="fold" data-id="${id}" data-on="${o ? '' : 1}" aria-expanded="${o}"><b>${title}</b><svg width="20" height="12" viewBox="0 0 20 12" aria-hidden="true"><path d="M2 2l8 8 8-8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>${o ? `<div>${body()}</div>` : ''}</div>`; };
const pickN = (id, v, lo, hi) => `<select id="${id}">${Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).map(n => `<option ${+(ui.f[id] ?? v) === n ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
const evForm = (k, e, btn) => `<div class="form"><label>Name<input id="${k}name" maxlength="60" value="${val(k + 'name', e.name)}"></label><label>City<input id="${k}place" maxlength="60" value="${val(k + 'place', e.place)}"></label><label>First day<input id="${k}date" type="date" value="${val(k + 'date', e.date)}"></label><label>Last day<input id="${k}end" type="date" value="${val(k + 'end', e.end)}"></label></div>${btn}`;
const H = {
  tourneys() {
    const pic = S && picOf({ ...S.event, id: S.id });
    return `${S ? `<div class="panel" style="margin-top:0"><p class="stat">You're working on</p><h2>${esc(S.event.name)}</h2><p style="margin:4px 0 14px">${S.id === R.main ? 'This is the one on the home page.' : 'Not on the home page.'}</p>${S.id === R.main ? '' : `<button class="go big" style="margin-bottom:12px" data-act="main" data-id="${S.id}">Put it on the home page</button>`}
    ${fold('pic', pic ? 'Change the picture' : 'Add a picture', () => `${pic ? `<img class="biglogo poster" style="max-height:200px" src="${esc(pic)}" alt="">` : ''}<div class="row" style="margin-top:12px"><label class="file">${pic ? 'Pick a new picture' : 'Pick a picture'}<input type="file" id="evpic" accept="image/*"></label>${pic ? '<button data-act="noPic">Remove picture</button>' : ''}</div>`)}
    ${fold('note', 'Message on the home page', () => `<label>Message<input id="note1" maxlength="240" value="${val('note1', S.note)}" placeholder="Picks close Friday at 9 AM"></label><button class="go" style="margin-top:12px" data-act="note">Post message</button>`)}
    ${fold('edit', 'Change the name, city or dates', () => evForm('e', S.event, '<button class="go" data-act="event">Save changes</button>'))}
    ${fold('del', 'Delete this tourney', () => `<p style="margin-bottom:12px">This takes out its names, players and picks for good.</p><button class="${sure('del', 'hot', '')}" data-act="remove" data-id="${S.id}">${sure('del', 'Yes, delete this tourney', 'Delete this tourney')}</button>`)}</div>` : ''}
    ${fold('new', 'Add a tourney', () => evForm('n', {}, '<button class="go" data-act="create">Add tourney</button>'), !S)}
    <h2 class="gap">Switch to another one</h2><div class="menu" style="margin-top:12px">${R.list.filter(e => e.id !== S?.id).map(e => `<button class="go2" data-act="work" data-id="${e.id}"><span><b>${esc(e.name)}</b><small>${[when(e), STATUS[e.status], e.asks ? `${e.asks} waiting` : ''].filter(Boolean).join(', ')}</small></span></button>`).join('') || '<p>This is the only one.</p>'}</div>`;
  },
  levels() {
    const k = curK(), ev = E.sec(S, k), pool = S.pool?.[k] || [], what = ev.team ? 'teams' : 'players', size = ev.levels * ev.per, cur = E.ids(S, k).map(o => ui.f['s' + o] ?? S.opts[o] ?? ''), used = cur.map(E.key), full = cur.filter(Boolean).length;
    return `${chips(true)}
    ${S.locked ? '' : fold('paste' + k, `Paste the ${esc(ev.name)} list`, () => `<p>Put Level 1, Level 2 and so on above each group and it sorts them for you. No levels on it? List them best to worst and it goes ${ev.per} at a time.</p><textarea id="pool${k}" rows="8" aria-label="The list" placeholder="${ev.team ? 'Level 1&#10;Dale Rucker / Marcus Teel&#10;Cody Lankford / Trey Boudreau' : 'Level 1&#10;Dale Rucker&#10;Marcus Teel'}">${val('pool' + k, '')}</textarea><div class="row" style="margin-top:12px"><button class="go" data-act="fill">Fill the levels</button>${picBtn('pool-' + k, 'Read from screenshots')}</div>`, !full || reading || ui.f['pool' + k])}
    <p style="margin:16px 0 4px">${S.locked ? 'Games are on, so only fix spelling here.' : S.status === 'open' ? 'Swap a name now and anyone who already submitted has to set that level again.' : 'Favorites go in Level 1. Change any name, then save.'}</p>
    <div class="lvls">${[...Array(ev.levels).keys()].map(l => `<fieldset><legend>Level ${l + 1}</legend>${[...Array(ev.per).keys()].map(i => { const o = k + l + i; return `<input id="s${o}" list="poolnames" maxlength="84" autocomplete="off" aria-label="Level ${l + 1}, choice ${i + 1}" placeholder="${!ev.team ? 'Player' : 'Player / Partner'}" value="${val('s' + o, S.opts[o])}">`; }).join('')}</fieldset>`).join('')}</div>
    <datalist id="poolnames">${pool.filter(n => !used.includes(E.key(n))).map(n => `<option value="${esc(n)}">`).join('')}</datalist>
    <button class="go big" style="display:block;margin:18px auto 26px" data-act="saveNames">Save these ${what}</button>${S.locked ? '' : `
    ${fold('add', 'Add an event, like Bounty Singles', () => `<p>It gets its own levels and adds to everyone's total.</p><div class="form"><label>Name<input id="xname" maxlength="40" value="${val('xname', '')}" placeholder="Bounty Singles"></label><label>Type<select id="xteam"><option value="">Singles players</option><option value="1" ${ui.f.xteam ? 'selected' : ''}>Doubles teams</option></select></label><label>How many levels${pickN('xlevels', 5, 1, 10)}</label><label>Names in each level${pickN('xper', 4, 2, 8)}</label></div><button class="go" data-act="addSec">Add event</button>`)}
    ${fold('size', `Change ${esc(ev.name)}: name, levels, how many in each`, () => `<p>Making it smaller takes off the names that no longer fit.</p><div class="form"><label>Name<input id="yname${k}" maxlength="40" value="${val('yname' + k, ev.name)}"></label><label>How many levels${pickN('ylevels' + k, ev.levels, 1, 10)}</label><label>Names in each level${pickN('yper' + k, ev.per, 2, 8)}</label></div><div class="row"><button class="go" data-act="saveSec">Save changes</button>${E.secs(S).length > 1 ? `<button data-act="dropSec" class="${sure('sec', 'hot', '')}">${sure('sec', 'Yes, delete ' + esc(ev.name), 'Delete ' + esc(ev.name))}</button>` : ''}</div>`)}`}`;
  },
  results() {
    if (!S.locked) return S.status === 'setup' ? '<p>Open picks first. You lock them here when the games start.</p>' : `<div class="panel" style="margin-top:0"><h2>${subbed()} of ${S.people.length} have submitted</h2><p style="margin:8px 0 16px">Locking stops all changes and shows everyone's picks to the pool.${S.asks.length ? ` <b>${S.asks.length} still need approval.</b>` : ''}</p>${ui.sure === 'lock' ? `<div class="sure" role="alert"><h2>Are you sure?</h2><p>Nobody can change their picks after this.</p><div class="two2"><button class="go" data-act="lock" data-id="1">Yes, lock picks</button><button data-act="nah">No, go back</button></div></div>` : '<button class="go big" data-act="lock" data-id="1">Lock picks and start</button>'}</div>
    ${fold('shut', 'Opened too soon? Close picks', () => `<p style="margin-bottom:12px">This shuts sign-ups until you open them again. Nobody loses their picks.</p><button data-act="closePicks" class="${sure('close', 'hot', '')}">${sure('close', 'Yes, close picks', 'Close picks for now')}</button>`)}`;
    const k = curK(), ev = E.sec(S, k);
    return `${chips()}<div class="panel"><h2>Read a bracket</h2><p style="margin:8px 0 14px">Screenshot the ${esc(ev.name)} bracket or standings and send it here. You check it before it counts.</p><div>${picBtn(k, 'Choose pictures')}</div>${ui.rows?.job === k ? review() : ''}</div>
    ${demo ? '<p style="margin-top:18px"><button data-act="sampleResults">Fill in made-up results to see the standings</button></p>' : ''}
    <h2 class="gap">Or type the finishes</h2>
    <p class="stat">1 for the winner, 5 for 5th. ${ev.team ? "Didn't make the bracket or didn't play" : "Didn't play"}? Put 999. A level scores once all its finishes are in.</p>
    <div class="lvls">${[...Array(ev.levels).keys()].map(n => k + n).filter(l => E.choices(S, l).length).map(l => { const act = E.actual(S, l); return `<fieldset><legend>Level ${+l[1] + 1}</legend>${E.choices(S, l).map(o => { const t = S.stats[o] || {}; return `<div class="rs"><b class="no">${act ? act[o][0] + 1 : ''}</b><span>${esc(S.opts[o])}</span><input id="r${o}place" data-stat="place" data-id="${o}" inputmode="numeric" placeholder="Finish" aria-label="${esc(S.opts[o])}, finish" value="${esc(t.place ?? '')}"></div>`; }).join('')}</fieldset>`; }).join('')}</div>
    <h2 class="gap">All done?</h2><p style="margin:8px 0 14px">This crowns the winner and adds everyone's points to the season.</p>
    ${S.status === 'over' ? '<button data-act="finish" data-id="">Reopen the event</button>' : '<button class="go big" data-act="finish" data-id="1">Finish the event</button>'}<div class="gap">${fold('unlock', 'Locked by mistake? Open picks back up', () => '<p style="margin-bottom:12px">Everyone can change their picks again.</p><button data-act="lock" data-id="">Reopen picks</button>')}</div>`;
  },
  people() {
    const who = p => `<span class="grow"><b>${esc(p.name)}</b><br><span class="stat">${esc(p.email)}`;
    return `${S.asks.length > 1 ? `<button class="go big" style="display:block;margin:0 auto 18px" data-act="approveAll">Approve all ${S.asks.length}</button>` : ''}
    <div class="menu">${S.asks.map(p => `<div class="card"><span><b>${esc(p.name)}</b><small>${esc(p.email)}${S.people.some(x => x.email === p.email) ? '. Already in, this is a new phone' : ''}</small></span><div class="two2"><button class="go" data-act="approve" data-id="${esc(p.id)}" aria-label="Approve ${esc(p.name)}">Approve</button><button data-act="deny" data-id="${esc(p.id)}" aria-label="Turn down ${esc(p.name)}">No</button></div></div>`).join('') || `<div class="card none"><b>Nobody is waiting</b><small>${S.status === 'setup' && S.id !== R.main ? 'People can sign up once this is on the home page.' : 'New people show up here by themselves.'}</small></div>`}</div>
    <div class="gap">${share()}</div>
    ${S.no.length ? fold('no', `Turned down (${S.no.length})`, () => `<ul class="list tl">${S.no.map(p => `<li>${who(p)}</span></span><button data-act="approve" data-id="${esc(p.id)}">Approve after all</button></li>`).join('')}</ul>`) : ''}`;
  },
  players() {
    const all = E.slots(S).length;
    return `${fold('addp', 'Add someone yourself', () => `<form id="addform"><div class="form"><label>Name<input id="aname" maxlength="24" autocomplete="off" value="${val('aname', '')}"></label><label>Email<input id="amail" type="email" maxlength="120" autocomplete="off" value="${val('amail', '')}"></label></div><button class="go">Add person</button><p class="stat" style="margin-top:10px">They open the link, type that same email and start picking. No waiting.</p></form>`)}
    <h2 class="gap">In the pool (${S.people.length})</h2><p style="margin:4px 0 12px">${S.locked ? 'Tap a name to see their picks.' : 'Picks stay hidden from everyone, hosts too, until you lock them.'}</p><div class="menu">${S.people.map(e => { const p = S.picks[e.id], n = p ? p.n ?? E.made(S, p) : 0, ok = n === all && n, o = ui.open === e.id;
      return `<div class="fold who ${o ? 'on' : ''}"><button data-act="open" data-id="${esc(e.id)}" aria-expanded="${o}"><span><b>${esc(e.name)}</b><small>${ok ? 'Picks are in' : n ? `${n} of ${all} levels done` : e.open ? "Hasn't opened the link yet" : 'No picks yet'}</small></span><svg width="20" height="12" viewBox="0 0 20 12" aria-hidden="true"><path d="M2 2l8 8 8-8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>${o ? `<div><p class="stat">${esc(e.email || 'Host')}</p>${S.locked && n ? E.secs(S).map(x => { const ls = E.slots(S).filter(l => l[0] === x.k); return ls.length ? `<h3 class="ph">${esc(x.name)}</h3><div class="pk">${ls.map(l => `<div><b>Level ${+l[1] + 1}</b>${E.valid(S, l, p.c[l]) ? `<ol>${p.c[l].map(q => `<li>${esc(S.opts[q])}</li>`).join('')}</ol>` : '<p class="stat">Not done</p>'}</div>`).join('')}</div>` : ''; }).join('') : ''}<button style="margin-top:16px" data-act="kick" data-id="${esc(e.id)}" class="${sure('k' + e.id, 'hot', '')}">${sure('k' + e.id, 'Yes, take them out', 'Take them out of the pool')}</button></div>` : ''}</div>`; }).join('') || '<div class="card none"><b>Nobody yet</b></div>'}</div>`;
  },
  settings() {
    return `${fold('chat', 'Messenger button', () => `<form id="chatform"><p>Shows a Message button on the sign-up page.</p><div class="form"><label>Who they're messaging<input id="cwho" maxlength="24" value="${val('cwho', R.chat?.who ?? 'Crabtree')}"></label><label>Facebook or Messenger link<input id="curl" autocomplete="off" maxlength="200" placeholder="facebook.com/yourname" value="${val('curl', R.chat?.url)}"></label></div><div class="row"><button class="go">Save</button>${R.chat ? chatBtn().replace('Message ' + esc(R.chat.who || 'the host'), 'Try it') : ''}</div></form>`)}
    ${fold('hosts', `Hosts (${(R.hosts || []).length})`, () => `<ul class="list" style="margin-top:0">${(R.hosts || []).map(h => `<li><b class="grow">${esc(h.name)}</b>${R.hosts.length > 1 ? `<button data-act="dropHost" data-id="${esc(h.id)}" class="${sure('h' + h.id, 'hot', '')}">${sure('h' + h.id, 'Yes, remove', 'Remove')}</button>` : ''}</li>`).join('')}</ul>${demo ? '<p style="margin-top:12px">In the live app you add hosts here.</p>' : `<form id="hostform" style="margin-top:18px"><h3>Add a host</h3><p style="margin-top:6px">Make up a password for them. They can change it after they sign in.</p><div class="form"><label>Name<input id="hname" maxlength="24" autocomplete="off" value="${val('hname', '')}"></label><label>Password, 8 characters or more<input id="hpass" type="password" autocomplete="new-password"></label></div><button class="go">Add host</button></form>`}`)}
    ${demo ? '<button class="gap" data-act="restart">Start the preview over</button>' : `${fold('pass', 'Change my password', () => `<form id="passform"><label>New password<input id="npass" type="password" autocomplete="new-password"></label><button class="go" style="margin-top:12px">Change password</button></form>`)}<button class="gap" data-act="logout">Sign out</button>`}`;
  }
};
const share = () => S.status === 'setup' && S.id !== R.main ? '' : demo ? '<div class="panel" style="margin:0 0 12px"><h3>Your link</h3><p style="margin:6px 0 0">Your real link shows here once the app is live.</p></div>' : `<div class="panel" style="margin:0 0 12px"><h3>Your link</h3><p style="margin:4px 0 0">Anyone can sign up at ${esc(location.host)}. This just takes them right to it.</p><div class="row" style="margin-top:10px"><input id="share" readonly class="grow" aria-label="Link to send" value="${esc(location.origin + '/?t=' + S.id)}"><button class="go" data-act="copy">Copy link</button></div></div>`;

/* reading pictures */
const picBtn = (job, t) => demo && !sample ? '<span class="dim">Picture reading isn\'t available in this view.</span>' : reading ? '<b role="status">Reading the pictures. This can take up to a minute.</b>' : `<label class="file">${t}<input type="file" id="pic-${job}" data-job="${job}" accept="image/*" multiple></label>`;
async function shrink(f, max = 1700) {
  const u = URL.createObjectURL(f), im = new Image(); im.src = u;
  try { await im.decode(); } finally { URL.revokeObjectURL(u); }
  const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', .82));
}
const b64 = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(b); });
async function readPics(job, files) {
  if (reading) return;
  if (files.length > 5) say('Reading the first 5. Send the rest after.');
  reading = true; ui.rows = null; render();
  const id = S.id;
  try {
    const blobs = []; for (const f of files.slice(0, 5)) blobs.push(await shrink(f).catch(() => { throw Error('One of those didn’t open as a picture. Try a screenshot.'); }));
    let out;
    if (demo) out = Reader.clean((await sample(Reader.prompt(job, S, blobs.length), { images: blobs, cache: false })).text);
    else out = (await call('read', { job, e: id, imgs: await Promise.all(blobs.map(b64)) }, id)).read;
    if (S.id !== id) throw Error('You switched tourneys while it was reading. Send the pictures again.');
    if (job.startsWith('pool')) {
      const f = 'pool' + job.slice(-1), t = out.rows.filter(r => r.p).flatMap((r, i, a) => [...(r.lvl && r.lvl !== a[i - 1]?.lvl ? ['Level ' + r.lvl] : []), r.q ? `${r.p} / ${r.q}` : r.p]);
      if (!t.length) throw Error(out.note || 'No names found in those pictures.');
      ui.f[f] = [ui.f[f], ...t].filter(Boolean).join('\n'); say(out.note || `Read ${out.rows.filter(r => r.p).length} names. Check them, then tap Fill the levels.`);
    } else {
      const rows = out.rows.filter(r => S.opts[r.id]).map(r => ({ o: r.id, seen: r.seen, sure: E.same(r.seen, S.opts[r.id]) === 2, place: r.place }));
      if (!rows.length) throw Error(out.note || 'None of your names are in those pictures.');
      ui.rows = { job, note: out.note, rows };
    }
  } catch (x) { say(x.code === 'rate_limited' ? 'The reader is busy. Try again in a minute.' : x.message || 'Could not read that. Try again.'); }
  reading = false; render();
}
function review() {
  const r = ui.rows, ev = E.sec(S, r.job);
  return `<div class="gap"><h3>Check before it counts</h3><p style="margin:6px 0">Found ${r.rows.length} of your ${E.ids(S, r.job).filter(o => S.opts[o]).length}.${r.note ? ` ${esc(r.note)}` : ''} Red ones were read a little differently, so look at those first. Blank means still playing.</p>
  <div class="rd"><b>${ev.team ? 'Team' : 'Player'}</b><b>Finish</b><span></span></div>${r.rows.map((x, i) => [x, i]).sort((a, b) => a[0].sure - b[0].sure).map(([x, i]) => `<div class="rd"><span>${esc(S.opts[x.o])}${x.sure ? '' : `<br><small class="bad">Read as ${esc(x.seen || 'nothing')}</small>`}</span><input id="rp${i}" data-row="${i}" data-k="place" inputmode="numeric" aria-label="${esc(S.opts[x.o])} finish" value="${esc(x.place ?? '')}"><button data-act="dropRow" data-id="${i}" style="padding:0" aria-label="Leave out ${esc(S.opts[x.o])}">X</button></div>`).join('')}
  <div class="row" style="margin-top:14px"><button class="go" data-act="useRows" ${r.rows.length ? '' : 'disabled'}>Count these points</button><button data-act="tossRows">Throw this out</button></div></div>`;
}

/* the scrolling score strip: last winner, then this event */
let crawlNow = '';
function crawl() {
  if (!me?.host && (!S || S.shut)) {   // not approved yet: just what's coming, no people or scores
    const e = S?.event || R.list.find(x => x.id === R.main);
    if (e) strip(`<span class="hd">${esc(e.name)}</span><span>${esc([when(e), e.place].filter(Boolean).join(', '))}</span><span><i>${S?.status === 'open' ? 'Picks are open' : S?.locked ? 'Games are on' : 'Picks open soon'}</i></span>${S?.locked ? '' : '<span>Sign up below to get in</span>'}`);
    else strip('');
    return;
  }
  const last = shown().filter(e => e.win).sort((a, b) => (b.end || b.date || '').localeCompare(a.end || a.date || ''))[0], out = [];
  if (last) out.push(`<span class="hd w">Last winner</span><span>${esc(last.win.name)} won the ${esc(last.name)} <i>${last.win.total} points</i></span>`);
  if (S?.locked && S.people.length) out.push(`<span class="hd">${esc(S.event.name)}${S.status === 'over' ? ', final' : ''}</span>` + E.score(S).slice(0, 15).map(r => `<span>${r.rank}. ${esc(r.name)} <i>${r.total}</i></span>`).join(''));
  const soon = shown().filter(e => e.status === 'setup' && e.date && e.date >= today() && e.id !== S?.id && e.id !== R.main).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
  if (S?.status === 'open') { const d = subbed(); out.push(`<span class="hd">${esc(S.event.name)}</span><span><i>Picks are open</i></span><span>${S.people.length} in so far</span><span>${d} ${d === 1 ? 'has' : 'have'} submitted</span><span>Get yours in before the first match</span>`); }
  else if (S?.status === 'setup') out.push(`<span class="hd">${esc(S.event.name)}</span><span>${when(S.event)}</span><span><i>Picks open soon</i></span>`);
  if (soon.length) out.push('<span class="hd">Coming up</span>' + soon.map(e => `<span>${esc(e.name)} <i>${when(e)}</i></span>`).join(''));
  strip(out.join(''));
}
function strip(h) {
  const box = $('#crawl'); box.hidden = !h;
  if (h === crawlNow) return; crawlNow = h;   // leave it scrolling unless something changed
  const run = box.querySelector('.run'); run.innerHTML = `<div>${h}</div>`; if (!h) return;
  // repeat until it's wider than the screen so the loop has no gap
  const one = run.firstElementChild, n = Math.max(1, Math.ceil(innerWidth / Math.max(1, one.offsetWidth))); one.innerHTML = h.repeat(n);
  const copy = one.cloneNode(true); copy.setAttribute('aria-hidden', 'true'); run.append(copy); run.style.animationDuration = `${Math.round(one.offsetWidth / 55)}s`;
}
$('#crawlbtn').addEventListener('click', e => { const on = $('#crawl').classList.toggle('stop'), b = e.currentTarget; b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Start the scrolling scores' : 'Pause the scrolling scores'); });

/* drawing the page */
let drag = null, hostKey = ''; try { hostKey = localStorage.getItem('cc-host') || ''; } catch {}
// Hosts get in with a private link ending in #crew- and a key. The server checks the key; nothing on the page points to it.
// It's taken out of the address bar right away, so sharing the page never shares the host link.
const OLD = '348damp6h28neaa7';   // an earlier link that got passed around: it just opens the front page now
const clean = h => { try { history.replaceState(null, '', location.pathname + location.search + h); } catch { location.hash = h; } };
const view = () => {
  let v = location.hash.slice(1); const k = /^crew-([a-z0-9]{16})$/.exec(v);
  if (k) { const ok = k[1] !== OLD; if (ok) { hostKey = k[1]; try { localStorage.setItem('cc-host', hostKey); } catch {} } clean(ok ? '#host' : '#home'); v = ok ? 'host' : 'home'; }
  if (v === 'host' || v === 'login') return me?.host ? 'host' : hostKey ? 'login' : 'home';
  if (!me?.host && (!S || S.shut)) return 'home';
  return Object.hasOwn(V, v) ? v : 'home';
};
function render() {
  if (!R || drag) return;
  const el = document.activeElement, f = el?.id, keep = f && /INPUT|TEXTAREA|SELECT/.test(el.tagName) && !/file|checkbox/.test(el.type) ? el.value : null, pos = el?.selectionStart;
  const pw = [...document.querySelectorAll('input[type=password]')].map(p => [p.id, p.value]);
  $('#app').innerHTML = V[view()]();
  crawl();
  // Picks and Standings only show up once you're in
  document.body.classList.toggle('hosting', view() === 'host');
  document.querySelector('nav').hidden = !me?.host && (!S || !!S.shut);
  const n = $('#note'); n.hidden = !demo;
  if (demo) n.firstElementChild.innerHTML = `<div class="row"><span class="grow">Preview with made-up names and results. Nothing here is saved to a real site.</span><span class="row" role="group" aria-label="Preview as">${[['host', 'I\'m a host'], ['player', 'I\'m a player']].map(([k, t]) => `<button data-act="as" data-id="${k}" aria-pressed="${D.as === k}">${t}</button>`).join('')}</span></div>`;
  const hl = $('#hostlink'); hl.hidden = !me?.host; $('#hostn').textContent = asking() || ''; $('#hostn').hidden = !asking(); hl.setAttribute('aria-label', asking() ? `Host, ${asking()} waiting` : 'Host');
  document.querySelectorAll('nav a').forEach(a => a.hash.slice(1) === view() ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  pw.forEach(([id, v]) => { const p = document.getElementById(id); if (p) p.value = v; });
  const e = f && document.getElementById(f);
  if (e) { if (keep != null && !(f in ui.f)) e.value = keep; e.focus({ preventScroll: true }); try { e.setSelectionRange(pos, pos); } catch {} }
}
const form = k => ({ name: $(`#${k}name`).value, place: $(`#${k}place`).value, date: $(`#${k}date`).value, end: $(`#${k}end`).value });
const forget = (...ks) => ks.forEach(k => { for (const id in ui.f) if (id === k || (k.endsWith('*') && id.startsWith(k.slice(0, -1)))) delete ui.f[id]; });
const ask = k => { if (ui.sure === k) { ui.sure = ''; return true; } ui.sure = k; render(); };
async function savePicks() {
  const c = Object.fromEntries(E.slots(S).map(l => [l, order(l)]));
  if (await send('pick', { c }, 'Your picks are in. Good luck')) { ui.pend = {}; render(); }
}
const local = {
  backin: d => { ui.back = !!d.on; },
  sec: d => { ui.sec = d.id; scrollTo(0, 0); },
  open: d => { ui.open = ui.open === d.id ? '' : d.id; }, tab: d => { ui.tab = d.id; ui.open = ''; ui.fold = {}; scrollTo(0, 0); }, fold: d => { ui.fold[d.id] = !!d.on; }, kind: d => { ui.k = d.id; },
  dropRow: d => { ui.rows.rows.splice(d.id, 1); }, tossRows: () => { ui.rows = null; }
};
let lockAt = 0;
const doLock = d => send('lock', { on: !!d.id }, d.id ? 'Picks are locked. Game on' : 'Picks are open again');
const on = {
  see: d => { ui.ev = d.id; ui.pend = {}; scrollTo(0, 0); return send('get'); },
  work: d => { ui.ev = d.id; ui.tab = 'menu'; ui.fold = {}; scrollTo(0, 0); ui.rows = null; ui.pend = {}; ui.f = {}; return send('get'); },
  savePicks, step: d => step(d.id, +d.by),
  st: d => { ui.st = d.id; if (d.id === 'season') return send('season'); render(); },
  create: async () => { const j = await send('create', form('n'), 'Tourney added'); if (j) { ui.f = {}; ui.fold = {}; ui.tab = 'levels'; render(); } },
  event: async () => { if (await send('event', form('e'), 'Changes saved')) forget('e*'); },
  note: async () => { if (await send('note', { text: $('#note1').value }, 'Message posted')) forget('note1'); },
  remove: d => ask('del') && (ui.f = {}, send('remove', { id: d.id }, 'Tourney deleted')),
  noPic: () => send('pic', {}, 'Picture removed'),
  main: d => send('main', { id: d.id }, "That's now on the home page"),
  saveNames: async () => { const k = ui.k; if (await send('names', { k, names: E.ids(S, k).map(o => $('#s' + o).value) }, j => j.out.moved ? `Saved. ${j.out.moved} saved levels were cleared, so those people need to set them again` : 'Levels saved')) { forget('s' + k + '*'); render(); } },
  addSec: async () => { const j = await send('section', { name: $('#xname').value, team: !!$('#xteam').value, levels: $('#xlevels').value, per: $('#xper').value }, 'Event added. Now put the names in'); if (j) { forget('x*'); ui.fold = {}; ui.k = j.out.k; render(); scrollTo(0, 0); } },
  saveSec: async () => { const k = ui.k; if (await send('section', { k, name: $('#yname' + k).value, levels: $('#ylevels' + k).value, per: $('#yper' + k).value }, 'Event saved')) { forget('y*', 's' + k + '*'); render(); } },
  dropSec: () => { if (!ask('sec')) return; const k = ui.k; forget('y*', 's' + k + '*', 'pool' + k); return send('dropSection', { k }, 'Event deleted'); },
  // Sort the pasted list into levels, make the event bigger if the list needs it, and save it all in one tap
  fill: async () => {
    const k = ui.k, raw = $('#pool' + k).value, ev = E.sec(S, k), out = E.sortList(ev, raw, E.secs(S).filter(e => e.k !== k).map(e => e.name));
    if (!out.all.length) return say('Paste the list in the box first.');
    const grew = out.levels !== ev.levels || out.per !== ev.per;
    if (grew && !await send('section', { k, name: ev.name, levels: out.levels, per: out.per }, 'Making room')) return;
    const names = E.ids(S, k).map(o => out.grid[+o[1]]?.[+o[2]] || '');
    E.ids(S, k).forEach((o, i) => { ui.f['s' + o] = names[i]; });
    render(); $('.lvls').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (S.people.some(p => { const q = S.picks[p.id]; return q && (q.n || q.done || Object.keys(q.c).some(l => l[0] === k)); })) return say('Filled in, not saved yet. People already have picks in, so look it over, then save.');
    await send('pool', { k, text: out.all.join('\n') }, '');
    const what = ev.team ? 'teams' : 'players', put = names.filter(Boolean).length;
    if (await send('names', { k, names }, `Saved ${put} ${what} in ${out.grid.filter(g => g.length).length} levels${out.left > 0 ? `. ${out.left} didn't fit` : ''}`)) { forget('s' + k + '*', 'pool' + k); ui.fold = {}; render(); }
  },
  openPicks: async () => { if (S.status !== 'setup' || opening) return; opening = true; try { if (await send('open', { on: true }, 'Picks are open. Now send out the link')) { ui.tab = 'people'; render(); scrollTo(0, 0); } } finally { opening = false; } },
  closePicks: () => ask('close') && send('open', { on: false }, 'Picks are closed'),
  // Locking takes two taps, and a fast double tap doesn't count as the second one
  lock: d => { if (d.id && ui.sure !== 'lock') { lockAt = Date.now(); return ask('lock'); } if (d.id && Date.now() - lockAt < 700) return; ui.sure = ''; return doLock(d); },
  nah: () => { ui.sure = ''; render(); },
  finish: d => send('finish', { on: !!d.id }, d.id ? 'Event finished' : 'Event reopened'),
  kick: d => ask('k' + d.id) && send('kick', { id: d.id }, 'Deleted'), dropHost: d => ask('h' + d.id) && send('dropHost', { id: d.id }),
  approve: d => send('approve', { id: d.id }, 'Approved. They can pick now'), approveAll: () => send('approve', { all: true }, j => `Approved ${j.out.n}`), deny: d => send('deny', { id: d.id }, 'Turned down'),
  copy: async () => { const i = $('#share'); if (demo) return say('Your real link copies here in the live app'); try { await navigator.clipboard.writeText(location.origin + '/?t=' + S.id); say('Link copied. Paste it in a text'); } catch { if (!i) { ui.tab = 'people'; render(); } const x = $('#share'); x.focus(); x.select(); say('Press copy on your keyboard'); } },
  as: async d => { ui.pend = {}; ui.rows = null; await send('as', { who: d.id }); if (d.id === 'player' && view() === 'host') location.hash = 'home'; },
  logout: async () => { ui.pend = {}; await send('logout'); location.hash = 'home'; },
  useRows: async () => { const r = ui.rows; if (await send('results', { k: r.job, rows: r.rows.map(({ o, place }) => ({ o, place })) }, j => `${j.out.filled} finishes saved`)) { ui.rows = null; render(); } },
  sampleResults: async () => { await send('sampleResults'); ui.st = 'event'; location.hash = 'standings'; },
  restart: async () => { ui.ev = null; ui.f = {}; ui.pend = {}; await send('restart', {}, 'Preview started over'); }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act],[data-go]'); if (!b) return;
  const d = b.dataset;
  if (d.go) { location.hash = d.go; return; }
  if (!['remove', 'lock', 'closePicks', 'kick', 'dropHost', 'dropSec'].includes(d.act)) ui.sure = '';
  if (local[d.act]) { local[d.act](d); render(); } else on[d.act]?.(d);
});
document.addEventListener('submit', async e => {
  e.preventDefault(); const id = e.target.id;
  if (id === 'backform') { if (await send('back', { email: $('#bmail').value.trim() }, 'Welcome back')) { ui.back = false; forget('bmail'); render(); } }
  else if (id === 'askform') { if (await send('ask', me ? {} : { name: $('#jname').value, email: $('#jmail').value.trim() }, 'Request sent')) { forget('jname', 'jmail'); render(); } }
  else if (id === 'chatform') { if (await send('chat', { url: $('#curl').value, who: $('#cwho').value }, j => j.chat ? 'Saved. Tap Try it to make sure it opens the right chat' : 'Messenger button removed')) { forget('cwho', 'curl'); render(); } }
  else if (id === 'addform') { if (await send('addPerson', { name: $('#aname').value, email: $('#amail').value.trim() }, 'Added')) { forget('aname', 'amail'); render(); } }
  else if (id === 'loginform') { if (await send(R.setup ? 'claim' : 'login', { name: $('#lname').value, pass: $('#lpass').value, keep: $('#lkeep').checked, key: hostKey }, x => `Welcome, ${x.me.name}`)) { forget('lname'); ui.tab = 'menu'; location.hash = 'host'; } }
  else if (id === 'hostform') { if (await send('addHost', { name: $('#hname').value, pass: $('#hpass').value }, 'Host added. Send them their name and password')) { forget('hname'); $('#hpass').value = ''; render(); } }
  else if (id === 'passform') { if (await send('myPass', { pass: $('#npass').value }, 'Password changed')) $('#npass').value = ''; }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.row) { const v = t.value.trim(); ui.rows.rows[t.dataset.row][t.dataset.k] = v === '' || !isFinite(v) ? null : +v; }
  else if (t.id && !/password|file|checkbox/.test(t.type) && !t.dataset.stat) ui.f[t.id] = t.value;
});
document.addEventListener('change', async e => {
  const t = e.target, d = t.dataset;
  if (t.id === 'lkeep') ui.keep = t.checked;
  else if (t.id === 'evpic') { const f = t.files[0]; if (!f) return; try { const b = await b64(await shrink(f, 1200)); await send('pic', { img: b }, 'Picture added'); } catch { say('That didn’t open as a picture. Try another one.'); } }
  else if (d.job) { const fs = [...t.files]; if (fs.length) readPics(d.job, fs); }
  else if (d.stat) send('stat', { o: d.id, k: d.stat, v: t.value.trim() });
});
addEventListener('hashchange', () => { ui.sure = ''; $('#toast').textContent = ''; render(); scrollTo(0, 0); if (view() === 'standings' && ui.st === 'season') send('season'); });

/* sliding names up and down */
const setOrder = (l, c) => { ui.pend[l] = c; };
// Show each row's number and points for the spot it would land in
const label = (rows, at) => rows.forEach((li, i) => { const n = at[i]; li.querySelector('.no').textContent = n + 1; li.classList.toggle('top', n === 0); const w = li.querySelector('.worth'); if (w) w.textContent = pts(rows.length - n); });
// The rows never change places on the page while a finger is down (phones let go of a row that gets moved). They only slide, then drop into place.
function lift(e) {
  if (drag) letGo();
  const li = e.target.closest('.ord li'); if (!li || S.locked || e.button || e.target.closest('.mv')) return;
  if (e.pointerType !== 'mouse' && !e.target.closest('.grip')) return;   // on a phone the rest of the row still scrolls the page
  if (!li.querySelector('.grip')) return;
  e.preventDefault();
  const ol = li.parentNode, rows = [...ol.children], from = rows.indexOf(li);
  drag = { li, ol, rows, from, to: from, y: e.clientY + scrollY, id: e.pointerId, tops: rows.map(x => x.offsetTop), hs: rows.map(x => x.offsetHeight), at: rows.map((_, i) => i) };
  li.classList.add('up'); ol.classList.add('moving'); try { li.setPointerCapture(e.pointerId); } catch {}
}
function slide(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const { li, rows, from, tops, hs } = drag, last = rows.length - 1, gap = last ? tops[1] - tops[0] - hs[0] : 0;
  const dy = Math.max(tops[0] - tops[from] - 12, Math.min(tops[last] + hs[last] - tops[from] - hs[from] + 12, e.clientY + scrollY - drag.y));
  li.style.transform = `translateY(${dy}px)`;
  const top = tops[from] + dy, bottom = top + hs[from]; let to = from;
  while (to < last && bottom > tops[to + 1] + hs[to + 1] / 2) to++;
  while (to > 0 && top < tops[to - 1] + hs[to - 1] / 2) to--;
  if (to === drag.to) return;
  drag.to = to;
  rows.forEach((x, i) => {
    const off = i === from ? 0 : i > from && i <= to ? -1 : i < from && i >= to ? 1 : 0;
    drag.at[i] = i === from ? to : i + off; if (i !== from) x.style.transform = off ? `translateY(${off * (hs[from] + gap)}px)` : '';
  });
  label(rows, drag.at);
}
function letGo() {
  if (!drag) return; const { ol, rows, at } = drag, c = []; rows.forEach((x, i) => { c[at[i]] = x.dataset.o; });
  drag = null; setOrder(ol.dataset.l, c); render();
}
const drop = e => { if (drag && e.pointerId === drag.id) letGo(); };
document.addEventListener('pointerdown', lift); document.addEventListener('pointermove', slide);
document.addEventListener('pointerup', drop); document.addEventListener('pointercancel', drop);
document.addEventListener('touchmove', e => { if (drag && e.cancelable) e.preventDefault(); }, { passive: false });   // keeps the page from scrolling under a slide
document.addEventListener('contextmenu', e => { if (drag) e.preventDefault(); });
function step(o, by) {
  const l = o.slice(0, 2), c = [...order(l)], i = c.indexOf(o), n = i + by; if (i < 0 || n < 0 || n >= c.length) return;
  [c[i], c[n]] = [c[n], c[i]]; setOrder(l, c); render(); document.querySelector(`.ord li[data-o="${o}"]`)?.classList.add('flash');
}
document.addEventListener('keydown', e => {
  const g = e.target.closest?.('.grip'), up = e.key === 'ArrowUp'; if (!g || !up && e.key !== 'ArrowDown') return;
  e.preventDefault(); const id = g.id; step(g.dataset.o, up ? -1 : 1); document.getElementById(id)?.focus();
});

/* start up */
(async () => {
  const hot = window.claude?.hot, old = await new Promise(r => hot?.ready ? hot.ready(r) : r(hot?.data));
  if (old?.ui?.pend) ui = { ...ui, ...old.ui };
  hot?.snapshot?.(() => ({ ui, D }));
  const t = new URLSearchParams(location.search).get('t'); if (t) ui.ev = t;   // the link hosts send out
  demo = !!window.claude || /claude/.test(location.hostname);
  while (!demo && !R) try { take(await call('get')); } catch {
    $('#app').innerHTML = '<section class="sun"><div class="wrap"><h1>Can\'t reach the server</h1><p>Check your signal. This page keeps trying.</p></div></section>';
    await new Promise(r => setTimeout(r, 4000));
  }
  if (demo) {
    try { D = old?.D || JSON.parse(localStorage.getItem(KEY)); } catch {}
    if (!D?.season) D = freshDemo();
    take(demoCall('get'));
    window.claude?.use?.('sample').then(async s => { if (s && (await s.limits()).images) { sample = s; render(); } }).catch(() => {});
  }
  render(); poll();
})();
}
