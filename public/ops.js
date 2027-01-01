/* Everything a player or host can do to one event, and who is allowed to do it. */
(function (root) {
  const E = typeof module !== 'undefined' ? require('./engine.js') : root.Engine;
  const { fail, text, int } = E;
  const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const spot = (s, o) => Object.hasOwn(s.opts, o) ? o : fail('That name is not in the levels any more.');

  const player = {
    pick(s, me, a, now) { E.pick(s, me, a.c, now); },
    ask(s, me) {
      // An approved email gets straight back in from any phone or browser, even after picks lock
      const spot = s.people.find(x => x.id === me.id) || (me.email && s.people.find(x => x.email === me.email));
      if (spot) { delete spot.open; if (me.email) s.asks = s.asks.filter(x => x.email !== me.email); return { as: spot.id, name: spot.name }; }
      if (s.locked) fail('This event already started.');
      if (s.no.some(x => x.id === me.id)) fail('A host didn\'t approve this one. Reach out to them if that\'s a mistake.');
      if (s.asks.some(x => x.id === me.id)) return;
      if (s.asks.length >= 500 || s.people.length >= 1000) fail('This event is full right now.');
      s.asks.push({ id: me.id, name: me.name, email: me.email, ...(me.dev && { dev: me.dev }) });
    }
  };
  const not = id => x => x.id !== id;
  function drop(s, id) { s.people = s.people.filter(not(id)); delete s.picks[id]; }
  const host = {
    event(s, me, a) {
      const day = v => /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
      const e = { name: text(a.name, 60) || fail('Give the tourney a name.'), date: day(a.date), end: day(a.end), place: text(a.place, 60) };
      if (e.end && e.end < e.date) fail('The last day is before the first day.');
      if (s.event.pic) e.pic = s.event.pic;
      s.event = e;
    },
    note(s, me, a) { s.note = text(a.text, 240); },
    section(s, me, a) { return E.saveSec(s, a); },
    dropSection(s, me, a) { E.dropSec(s, a.k); },
    names(s, me, a) { return E.setNames(s, a.k, Array.isArray(a.names) ? a.names : []); },
    // Everyone entered, so the host can choose the 20 from a list instead of typing them
    pool(s, me, a) {
      const e = E.sec(s, a.k) || fail('That event is gone.');
      const seen = {}; s.pool[a.k] = String(a.text ?? '').slice(0, 60000).split('\n').map(l => E.tidy(e.team, l)).filter(n => n && !seen[E.key(n)] && (seen[E.key(n)] = 1)).slice(0, 600);
    },
    open(s, me, a) {
      if (a.on && !E.slots(s).length) fail('Fill in at least one level first.');
      if (s.locked) fail('Reopen picks first.');
      s.status = a.on ? 'open' : 'setup';
    },
    lock(s, me, a) { if (s.status === 'setup') fail('Open picks first.'); s.locked = !!a.on; s.status = a.on ? 'live' : 'open'; },
    // "as" is set by the server when this email already has a spot from another phone
    approve(s, me, a) {
      const list = a.all ? s.asks.slice() : [s.asks.find(x => x.id === a.id) || s.no.find(x => x.id === a.id) || fail('That request is gone.')];
      for (const x of list) {
        const id = (Object.hasOwn(a.as || {}, x.id) && a.as[x.id]) || x.id;
        s.asks = s.asks.filter(not(x.id)); s.no = s.no.filter(not(x.id));
        if (!s.people.some(p => p.id === id)) s.people.push({ id, name: x.name, email: x.email });
      }
      return { n: list.length };
    },
    addPerson(s, me, a) {
      const name = text(a.name, 24), email = text(a.email, 120).toLowerCase();
      if (E.key(name).length < 2) fail('Put in their name.');
      if (!MAIL.test(email)) fail('Check that email address.');
      if (s.people.some(p => p.email === email)) fail('That email is already in.');
      const id = a.pid || fail('Try that again.');
      s.asks = s.asks.filter(p => p.email !== email); s.no = s.no.filter(p => p.email !== email);
      s.people.push({ id, name, email, open: true });
    },
    deny(s, me, a) { const x = s.asks.find(p => p.id === a.id) || fail('That request is gone.'); s.asks = s.asks.filter(not(a.id)); s.no.push(x); },
    kick(s, me, a) { drop(s, a.id); },
    stat(s, me, a) { if (a.k !== 'place') fail('That is not a number we track.'); (s.stats[spot(s, a.o)] ??= {}).place = int(a.v, 1, 999) || null; },
    // Checked rows from the bracket reader. Reading the same bracket again just replaces it.
    results(s, me, a) {
      const e = E.sec(s, a.k) || fail('That event is gone.');
      const rows = (Array.isArray(a.rows) ? a.rows : []).slice(0, 80).filter(r => Object.hasOwn(s.opts, r.o) && r.o[0] === e.k && int(r.place, 1, 999));
      if (!rows.length) fail('There are no finishes to count in that yet.');
      for (const r of rows) s.stats[r.o] = { place: int(r.place, 1, 999) };
      return { filled: rows.length };
    },
    finish(s, me, a) {
      if (!s.locked) fail('Lock picks first.');
      const left = E.slots(s).filter(l => !E.actual(s, l))[0]; if (a.on && left) fail(`${E.levelName(s, left)} still needs finishes.`);
      s.status = a.on ? 'over' : 'live'; }
  };
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function run(s, me, op, a = {}, now = Date.now()) {
    if (op === 'pick' && me.host && !s.people.some(p => p.id === me.id)) s.people.push({ id: me.id, name: me.name });   // hosts don't need approval
    if (own(player, op)) return player[op](s, me, a, now);
    if (own(host, op)) return me.host ? host[op](s, me, a, now) : fail('Only a host can do that.');
    fail('That is not something the app can do.');
  }
  // What one person may see. Everybody else's picks stay hidden until picks lock.
  function view(s, me) {
    const v = JSON.parse(JSON.stringify(s));
    v.mine = !me ? '' : s.people.some(p => p.id === me.id) ? 'in' : s.asks.some(p => p.id === me.id) ? 'wait' : s.no.some(p => p.id === me.id) ? 'no' : '';
    // Nobody sees teams, players, people or scores until a host approves them for this tourney
    // or before picks open
    if (!me?.host && (v.mine !== 'in' || s.status === 'setup')) return { id: v.id, event: v.event, status: v.status, locked: v.locked, note: v.note, mine: v.mine, shut: true, secs: [], opts: {}, people: [], picks: {}, stats: {} };
    if (!me?.host) { delete v.pool; delete v.asks; delete v.no; v.people.forEach(p => { delete p.email; delete p.open; }); }
    else [...v.asks, ...v.no].forEach(p => { delete p.dev; });
    // Before picks lock, everyone only sees their own, hosts too
    if (!s.locked) for (const k in v.picks) if (k !== me?.id) v.picks[k] = { c: {}, n: E.made(s, s.picks[k]), done: E.complete(s, s.picks[k]) };
    return v;
  }
  const summary = s => ({ id: s.id, ...s.event, status: s.status, people: s.people.length, asks: s.asks.length, levels: E.slots(s).length, all: E.secs(s).reduce((t, e) => t + e.levels, 0), ...(s.status === 'over' && s.people.length && { win: (({ name, total }) => ({ name, total }))(E.score(s)[0]) }) });
  // [name, first day, last day, city], copied from Ethan's calendar on December 31, 2026
  const SCHEDULE = [
    ['Myrtle Beach Open (ACL Open #1)', '2027-01-01', '2027-01-03', 'Myrtle Beach, SC'],
    ['Owensboro Super Major', '2027-01-07', '2027-01-09', 'Owensboro, KY'],
    ['Diamond Joe', '2027-01-08', '2027-01-09', ''],
    ['Knoxville Major', '2027-01-22', '2027-01-23', 'Knoxville, TN'],
    ['UCL Conference Signature Event #1', '2027-01-22', '2027-01-24', 'Southern California'],
    ['TCL Signature Series #4', '2027-01-28', '2027-01-30', 'Carrollton, TX'],
    ['Baggerstown Bag Fest', '2027-02-05', '2027-02-07', 'Noblesville, IN'],
    ['Dalton Major', '2027-02-12', '2027-02-13', 'Dalton, GA'],
    ['UCL Conference Signature Event #2', '2027-02-19', '2027-02-21', 'Mesa, AZ'],
    ['UCL Conference Signature Event #3', '2027-03-26', '2027-03-28', 'Louisville, KY'],
    ['Lazy Gators $10K Lake Takeover', '2027-06-18', '2027-06-19', 'Lake Ozark, MO']
  ].map(([name, date, end, place], i) => ({ id: 't' + (i + 1), name, date, end, place }));
  // The tourney list, without head counts or winners for anyone not approved
  const listFor = (list, me, s) => me?.host ? list : list.map(({ asks, people, win, ...l }) => s && me && s.people.some(p => p.id === me.id) ? { ...l, people, win } : l);
  // Turns a Facebook name or any Facebook link into one that opens a chat (or the profile, for a "share" link)
  function chatLink(raw) {
    let v = String(raw ?? '').trim(); if (!v) return '';
    // Copied from the sign-in page: the real link is tucked inside it
    const inner = /^https?:\/\/(?:www\.|m\.)?(?:messenger|facebook)\.com\/login[^#\s]*[?&]next=([^&#\s]+)/i.exec(v); if (inner) try { v = decodeURIComponent(inner[1]); } catch { v = ''; }
    const share = /^(?:https?:\/\/)?(?:www\.|m\.|web\.)?facebook\.com\/(share\/[\w/-]{4,80}|people\/[^/?#\s]{1,80}\/\d{5,20})/i.exec(v); if (share) return share[1].startsWith('people') ? 'https://m.me/' + share[1].match(/\d{5,20}$/)[0] : 'https://www.facebook.com/' + share[1];
    const m = /^(?:https?:\/\/)?(?:www\.|m\.|web\.)?(?:facebook\.com|fb\.com|messenger\.com\/t|m\.me)\/(?:profile\.php\?(?:[^#\s]*&)?id=(\d{5,20})|(?:t\/)?([a-z0-9.]{3,60}))\/?(?:[?#].*)?$/i.exec(v) || /^()@?([a-z0-9.]{5,60})$/i.exec(v);
    if (!m) fail("That doesn't look like a Facebook or Messenger link.");
    return 'https://m.me/' + (m[1] || m[2]);
  }
  const CHAT = { url: 'https://m.me/landen.crabtree', who: 'Crabtree' };   // until a host changes it on the People tab
  const Ops = { CHAT, chatLink, listFor, MAIL, run, view, summary, SCHEDULE };
  if (typeof module !== 'undefined') module.exports = Ops; else root.Ops = Ops;
})(globalThis);
