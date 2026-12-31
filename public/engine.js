/* Crab Cakes Fantasy Cornhole League: the pick'em rules.
   No screen or network code in here. The server and the preview both run this same file. */
(function (root) {
  // A tourney holds one or more events. Every tourney starts with doubles and singles, 5 levels of 4; hosts can add more.
  const START = [{ k: 't', name: 'Doubles', team: true, levels: 5, per: 4 }, { k: 'p', name: 'Singles', team: false, levels: 5, per: 4 }];
  const weight = (n, i) => n - i;   // with 4 names in a level the right number 1 is worth 4, number 2 is 3 ...

  const fail = m => { throw Object.assign(new Error(m), { user: true }); };
  const key = n => String(n ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const text = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  const int = (v, lo, hi) => { if (v === '' || v == null) return null; const n = Math.round(+v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };

  const secs = s => s.secs || START;
  const sec = (s, k) => secs(s).find(x => x.k === k);
  // Every name has a fixed spot: event letter, level, place in the level. "p23" is singles, level 3, fourth name.
  const ids = (s, k) => { const e = sec(s, k); return e ? Array.from({ length: e.levels * e.per }, (_, n) => k + Math.floor(n / e.per) + n % e.per) : []; };
  const allSlots = s => secs(s).flatMap(e => Array.from({ length: e.levels }, (_, l) => e.k + l));
  const levelName = (s, l) => `${sec(s, l[0]).name}, level ${+l[1] + 1}`;

  function newEvent(eid, event) {
    return { id: eid, event, status: 'setup', secs: START.map(e => ({ ...e })), opts: {}, pool: {}, people: [], asks: [], no: [], picks: {}, stats: {}, locked: false, note: '' };
  }
  const name = (s, o) => s.opts[o] || '';
  // Levels in play: ones with at least two names filled in
  const choices = (s, l) => Array.from({ length: sec(s, l[0])?.per || 0 }, (_, i) => l + i).filter(o => s.opts[o]);
  const slots = s => allSlots(s).filter(l => choices(s, l).length > 1);
  // An order only counts if it holds exactly the names in that level now
  const valid = (s, l, c) => Array.isArray(c) && c.length === choices(s, l).length && new Set(c).size === c.length && c.every(o => choices(s, l).includes(o));

  // Points for a perfect card
  const perfect = s => slots(s).reduce((t, l) => { const n = choices(s, l).length; return t + n * (n + 1) / 2; }, 0);
  function saveSec(s, a) {
    if (s.locked) fail('Picks are locked. Reopen them to change events.');
    const name = text(a.name, 40) || fail('Give the event a name.'), levels = int(a.levels, 1, 10), per = int(a.per, 2, 8);
    if (!levels || !per) fail('Pick how many levels and names.');
    s.secs = secs(s).map(e => ({ ...e }));
    if (s.secs.some(e => e.k !== a.k && key(e.name) === key(name))) fail('There is already an event with that name.');
    let e = a.k && sec(s, a.k);
    if (a.k && !e) fail('That event is gone.');
    if (!e) {
      const k = [...'abcdefgh'].find(c => !sec(s, c)) || fail('That is as many events as one tourney can hold.');
      e = { k, team: !!a.team }; s.secs.push(e);
    }
    Object.assign(e, { name, levels, per });
    const keep = new Set(ids(s, e.k));   // names outside the new size come off
    for (const o of Object.keys(s.opts)) if (o[0] === e.k && !keep.has(o)) { delete s.opts[o]; delete s.stats[o]; }
    return { k: e.k };
  }
  function dropSec(s, k) {
    if (s.locked) fail('Picks are locked. Reopen them to change events.');
    if (!sec(s, k)) fail('That event is gone.');
    if (secs(s).length < 2) fail('Keep at least one event.');
    s.secs = secs(s).filter(e => e.k !== k);
    for (const o of Object.keys(s.opts)) if (o[0] === k) { delete s.opts[o]; delete s.stats[o]; }
    delete s.pool[k]; for (const p of Object.values(s.picks)) for (const l of Object.keys(p.c)) if (l[0] === k) delete p.c[l];
  }

  /* names */
  const tidy = (team, raw) => {
    const line = String(raw ?? '').replace(/^\s*\d+[.)]\s*/, '');
    if (!team) return text(line, 40);
    return line.split(/\s*[\/&+]\s*/).map(n => text(n, 40)).filter(Boolean).slice(0, 2).join(' / ');
  };
  /* Turn a pasted list, however it was typed, into levels.
     Levels come from "Level 1" / "Tier 1" lines, or blank lines between groups, or just the order. */
  const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const PAIR = /\s*[\/&+|]\s*|\s+(?:and|with|w\/|-|–|—)\s+/i;
  const word = v => !/\s/.test(v.trim());
  const bare = v => v.replace(/^[\s•*·▪●\-–—>#]+/, '').replace(/^\(?\d{1,3}\s*[.):\-–]\s*|^\d{1,3}\s+(?=\D)/, '').replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/[\s,:–—-]+\d+(?:\.\d+)?%?\s*$/, '').trim();
  const noise = v => /^(?:doubles|singles|teams?|players?|names?|pool [a-z]|pro|open|partner|seed|rank)?s?[\s:.-]*$/i.test(v);
  function lineNames(team, raw) {
    let cells = raw.split('\t').map(bare).filter(c => c && !/^[\d.%#-]+$/.test(c));
    if (cells.length > 1) return team ? [cells.slice(0, 2).join(' / ')] : cells.length === 2 && cells.every(word) ? [cells.join(' ')] : [cells[0]];
    const parts = raw.split(/[,;]/).map(bare).filter(Boolean);
    if (!team) return parts.length === 2 && parts.every(word) ? [parts[1] + ' ' + parts[0]] : parts.flatMap(x => x.split(/\s*[\/|]\s*/)).filter(Boolean);
    const two = x => x.split(PAIR).map(bare).filter(Boolean).slice(0, 2).join(' / ');
    if (parts.some(x => PAIR.test(x))) return parts.map(two);
    return parts.length % 2 ? parts : parts.reduce((o, x, i) => (i % 2 ? o[o.length - 1] += ' / ' + x : o.push(x), o), []);
  }
  function sortList(e, raw, others = []) {
    const groups = [], heads = {}, is = n => v => key(v) === key(n) || key(v).startsWith(key(n) + ' ') && noise(v.slice(n.length).trim()); let cur = null, gap = true, on = true, named = false;
    for (const row of String(raw ?? '').slice(0, 60000).split(/\r?\n/)) {
      if (!row.trim()) { gap = true; continue; }
      const t = row.replace(/^[\s*#•=_-]+|[\s*:=_-]+$/g, '');
      if (is(e.name)(t)) { if (!named) { groups.length = 0; for (const h in heads) delete heads[h]; } named = on = true; cur = null; gap = true; continue; }
      if (others.some(n => is(n)(t))) { on = false; continue; }
      if (!on) continue;
      const m = /^(?:levels?|tiers?|lvl|lv|group)\s*[#:.-]?\s*(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\b[\s:.)–—-]*(.*)$/i.exec(t) || /^[tl]\s?(\d{1,2})\b[\s:.)–—-]*(.*)$/i.exec(t) || /^(\d{1,2})(?:st|nd|rd|th)\s+(?:level|tier)\b[\s:.)–—-]*(.*)$/i.exec(t);
      let rest = row;
      if (m) { const n = WORDS[m[1].toLowerCase()] || +m[1]; if (n < 1) continue; if (!heads[n]) groups.push(heads[n] = { n, l: [] }); cur = heads[n]; gap = false; rest = m[2]; if (noise(rest)) continue; }
      else if (noise(t)) continue;
      if (gap && !(cur && cur.n)) { groups.push(cur = { l: [] }); } gap = false;
      if (!cur) groups.push(cur = { l: [] });
      for (const n of lineNames(e.team, rest)) {
        const last = cur.l[cur.l.length - 1];
        if (e.team && last && !last.includes(' / ') && !n.includes(' / ')) cur.l[cur.l.length - 1] = last + ' / ' + n; else if (/[a-z]/i.test(n)) cur.l.push(tidy(e.team, n));
      }
    }
    const full = groups.filter(g => g.l.length), tagged = full.filter(g => g.n), all = full.flatMap(g => g.l).filter(Boolean);
    let grid, how = 'order';
    if (tagged.length > 1 && tagged.length === full.length) { how = 'heads'; grid = []; for (const g of tagged) if (g.n <= 10) grid[g.n - 1] = g.l; grid = Array.from(grid, x => x || []); }
    else if (full.length > 1 && full.length <= 10 && (full.length === e.levels || full.every(g => g.l.length === e.per)) && full.every(g => g.l.length > 1 && g.l.length <= 8)) { how = 'gaps'; grid = full.map(g => g.l); }
    else grid = Array.from({ length: e.levels }, (_, i) => all.slice(i * e.per, (i + 1) * e.per));
    const levels = Math.min(10, Math.max(e.levels, grid.length)), per = Math.min(8, Math.max(e.per, ...grid.map(g => g.length)));
    return { grid, how, all, levels, per, left: all.length - grid.reduce((n, g) => n + Math.min(g.length, per), 0) };
  }
  const person = (a, b) => {   // same player, allowing "Ethan W" or a letter or two off
    a = key(a); b = key(b); if (!a || !b) return 0; if (a === b) return 2;
    const x = a.split(' '), y = b.split(' '), la = x[x.length - 1], lb = y[y.length - 1];
    if (x.length > 1 && y.length > 1 && (x[0] === y[0] && (la.startsWith(lb) || lb.startsWith(la)) || la === lb && (x[0].startsWith(y[0]) || y[0].startsWith(x[0])))) return 1;
    return dist(a, b) <= (Math.min(a.length, b.length) > 8 ? 2 : 1) ? 1 : 0;
  };
  function dist(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    let row = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { const nx = [i]; for (let j = 1; j <= b.length; j++) nx[j] = Math.min(nx[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = nx; }
    return row[b.length];
  }
  // 2 = certain, 1 = close, 0 = no
  function same(a, b) {
    const x = String(a).split('/').map(v => v.trim()), y = String(b).split('/').map(v => v.trim());
    if (x.length !== y.length) return 0;
    if (x.length === 1) return person(x[0], y[0]);
    return Math.max(Math.min(person(x[0], y[0]), person(x[1], y[1])), Math.min(person(x[0], y[1]), person(x[1], y[0])));
  }
  function setNames(s, k, list) {
    const e = sec(s, k) || fail('That event is gone.');
    const spots = ids(s, k), clean = spots.map((_, i) => tidy(e.team, list[i])), seen = {};
    clean.forEach(n => { if (!n) return; if (seen[key(n)]) fail(`${n} is in there twice.`); seen[key(n)] = 1; });
    if (e.team) clean.forEach(n => { if (n && !n.includes(' / ')) fail(`Add ${n}'s partner, like ${n} / Partner Name.`); });
    let moved = 0;
    spots.forEach((o, i) => {
      const old = s.opts[o], now = clean[i];
      if (old === now || (!old && !now)) return;
      if (s.locked && !now) fail('The event started, so names can be fixed but not removed.');
      if (now) s.opts[o] = now; else delete s.opts[o];
      // A different name changes the level, so orders already saved for it have to be done again. A spelling fix doesn't.
      if (!s.locked && !(old && now && same(old, now))) { const l = o.slice(0, 2); delete s.stats[o]; for (const p of Object.values(s.picks)) if (p.c[l]) { delete p.c[l]; moved++; } }
    });
    return { moved };
  }

  /* playing */
  function pick(s, me, orders, now) {
    if (s.status === 'setup') fail('This event isn\'t open yet.');
    if (s.locked) fail('Picks are locked.');
    if (!s.people.some(x => x.id === me.id)) fail(s.asks.some(x => x.id === me.id) ? 'You can pick as soon as a host approves you.' : 'Ask to play first.');
    const p = s.picks[me.id] ??= { c: {}, at: now };
    const before = JSON.stringify(p.c);
    for (const [l, c] of Object.entries(orders || {})) {
      if (!allSlots(s).includes(l) || !valid(s, l, c)) fail('The host changed a level. Check your order and save again.');
      p.c[l] = c.slice();
    }
    if (JSON.stringify(p.c) !== before) p.at = now;
  }
  const made = (s, p) => slots(s).filter(l => valid(s, l, p?.c[l])).length;
  const complete = (s, p) => !!p && slots(s).length > 0 && made(s, p) === slots(s).length;

  /* scoring */
  // Only the order inside the level counts, by Tier 1 bracket finish. 999 is a no-show or a miss, which goes last.
  const spotKey = (s, o) => s.stats[o]?.place || null;
  // Which spots each name earned, once all of them are done. Two that finished tied can go in either order.
  function actual(s, l) {
    const c = choices(s, l), k = c.map(o => spotKey(s, o)); if (!c.length || k.includes(null)) return null;
    return Object.fromEntries(c.map((o, i) => { const lo = k.filter(v => v < k[i]).length; return [o, [lo, lo + k.filter(v => v === k[i]).length - 1]]; }));
  }
  const decided = s => slots(s).filter(l => actual(s, l));
  function score(s) {
    const rows = s.people.map(e => {
      const p = s.picks[e.id] || { c: {} };
      const levels = slots(s).filter(l => valid(s, l, p.c[l])).map(l => {
        const act = actual(s, l), picks = p.c[l].map((o, i) => { const ok = act && i >= act[o][0] && i <= act[o][1]; return { o, ok, pts: ok ? weight(p.c[l].length, i) : 0 }; });
        return { l, done: !!act, picks, pts: picks.reduce((t, x) => t + x.pts, 0), hit: !!picks[0].ok };
      });
      return { id: e.id, name: e.name, levels, total: levels.reduce((t, x) => t + x.pts, 0), hits: levels.filter(x => x.hit).length, at: p.at || 0 };
    });
    // Points decide it. Two people with the very same total: more right number ones, then who saved first.
    rows.sort((a, b) => b.total - a.total || b.hits - a.hits || a.at - b.at);
    rows.forEach((r, i) => { r.rank = i + 1; });
    return rows;
  }

  const E = { START, secs, sec, ids, slots, choices, levelName, weight, perfect, saveSec, dropSec, fail, key, text, int, newEvent, name, valid, tidy, sortList, same, setNames, pick, made, complete, actual, decided, score };
  if (typeof module !== 'undefined') module.exports = E; else root.Engine = E;
})(globalThis);
