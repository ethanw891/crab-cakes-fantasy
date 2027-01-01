import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { getDatabase } from '@netlify/database';
import Anthropic from '@anthropic-ai/sdk';
import Engine from '../../public/engine.js';
import Ops from '../../public/ops.js';
import Reader from '../../public/reader.js';

const scrypt = promisify(scryptCb);
const { fail, text } = Engine;
// Keep me signed in lasts a year. Without it, a login ends with the browser, or after 12 hours.
const DAY = 864e5, YEAR = 365 * DAY, SHORT = DAY / 2;

/* storage */
let db;
const sql = (...a) => (db ??= getDatabase()).sql(...a);
async function get(k) { const [r] = await sql`SELECT v, d FROM docs WHERE k = ${k}`; return r ? { v: r.v, d: typeof r.d === 'string' ? JSON.parse(r.d) : r.d } : null; }
async function put(k, d, v) {
  const j = JSON.stringify(d);
  const r = v ? await sql`UPDATE docs SET d = ${j}::jsonb, v = v + 1, updated_at = now() WHERE k = ${k} AND v = ${v} RETURNING v`
              : await sql`INSERT INTO docs (k, v, d) VALUES (${k}, 1, ${j}::jsonb) ON CONFLICT (k) DO NOTHING RETURNING v`;
  return r.length > 0;
}
// Change one document safely: if somebody else saved first, read it again and redo the change.
async function change(k, fn, make) {
  for (let i = 0; i < 12; i++) {
    const cur = await get(k);
    if (!cur && !make) fail('That is not here any more.');
    const d = cur ? cur.d : make();
    const out = await fn(d);
    if (out === false) return { d };
    if (await put(k, d, cur?.v)) return { d, out };
    await new Promise(r => setTimeout(r, 10 + Math.random() * 40 * (i + 1)));
  }
  fail('A lot of people are tapping at once. Try that again.');
}
const index = () => ({ list: [], main: null, hosts: [] });
const readIndex = async () => (await get('index'))?.d || index();
const eventKey = id => /^t[a-z0-9]{1,16}$/.test(id) ? 'event:' + id : fail('That tourney is not here.');

/* accounts */
const userKey = n => 'user:' + Engine.key(n);
const sha = t => createHash('sha256').update(t).digest('hex');
const hashPass = async (p, salt = randomBytes(16).toString('hex')) => ({ salt, hash: (await scrypt(p, salt, 32)).toString('hex') });
function checkNew(name, pass) {
  if (Engine.key(name).length < 2) fail('Use a name with at least 2 letters.');
  if (typeof pass !== 'string' || pass.length < 8) fail('Use a password with at least 8 characters.');
  if (pass.length > 200) fail('That password is too long.');
}
function session(u, now, keep) {
  const t = randomBytes(32).toString('hex');
  u.sessions = [{ h: sha(t), until: now + (keep ? YEAR : SHORT), keep: !!keep }, ...(u.sessions || []).filter(s => s.until > now)].slice(0, 8);
  return `${Buffer.from(Engine.key(u.name)).toString('base64url')}.${t}`;
}
async function whoIs(req, now) {
  const c = /(?:^|;\s*)cc=([\w-]+)\.([a-f0-9]{64})/.exec(req.headers.get('cookie') || '');
  if (!c) return null;
  const u = (await get('user:' + Buffer.from(c[1], 'base64url').toString()))?.d;
  return u?.sessions?.some(s => s.h === sha(c[2]) && s.until > now) ? u : null;
}
const flags = 'Path=/; HttpOnly; Secure; SameSite=Strict';
const cookie = (t, age) => `cc=${t}; ${flags}${age === null ? '' : `; Max-Age=${age}`}`;
const devOf = req => { const c = /(?:^|;\s*)pl=([a-f0-9]{64})/.exec(req.headers.get('cookie') || ''); return c ? sha(c[1]) : null; };

// Host logins. Players never have one.
async function makeHost(name, pass, now, keep) {
  name = text(name, 24); checkNew(name, pass);
  const u = { id: 'h' + randomBytes(8).toString('hex'), name, ...await hashPass(pass), sessions: [], made: now };
  const t = session(u, now, keep);
  if (!await put(userKey(name), u)) fail('There is already a host with that name.');
  return { u, t };
}
async function login(name, pass, now, keep) {
  const bad = 'That name and password don\'t match.', slow = 'Too many tries. Wait 10 minutes and try again.';
  const k = userKey(text(name, 24)), cur = (await get(k))?.d;
  if (!cur || typeof pass !== 'string' || pass.length > 200) fail(bad);
  if (cur.wait > now) fail(slow);
  const ok = timingSafeEqual(Buffer.from((await hashPass(pass, cur.salt)).hash), Buffer.from(cur.hash));
  let t;
  const { d } = await change(k, u => {
    if (u.wait > now) fail(slow);
    if (!ok) { u.fails = (u.fails || 0) + 1; if (u.fails >= 6) { u.fails = 0; u.wait = now + 6e5; } return; }
    u.fails = 0; t = session(u, now, keep);
  });
  if (!ok) fail(bad);
  return { u: d, t, keep };
}

/* events */
async function saveSummary(s) {
  await change('index', x => {
    const i = x.list.findIndex(e => e.id === s.id), n = Ops.summary(s);
    if (i < 0 || JSON.stringify(x.list[i]) === JSON.stringify(n)) return false;
    x.list[i] = n;
  }, index);
}
const readEvent = async id => (await get(eventKey(id)))?.d || null;
// Season standings: each finished event's final scores
const saveSeason = s => change('season', x => {
  const row = s.status === 'over' ? { name: s.event.name, rows: Engine.score(s).map(r => [r.id, r.name, r.total, r.rank]) } : null;
  if (JSON.stringify(x[s.id] || null) === JSON.stringify(row)) return false;
  if (row) x[s.id] = row; else delete x[s.id];
}, () => ({}));

// Fingerprint of the key in the hosts' private link. The key itself isn't stored here.
const HOST_KEY = '2371f3a3506d9797a11278c5b979242d5088fc8381e38f21745f55a5f8d0884f';
const needKey = a => (typeof a.key === 'string' && sha(a.key) === HOST_KEY) || fail('Use the private host link to sign in.');
const needHost = me => me?.host || fail('Only a host can do that.');
const top = {
  async claim(a, me, now) {
    needKey(a);
    const x = await readIndex(); if (x.hosts.length) fail('This app already has a host. Ask them to add you.');
    checkNew(a.name, a.pass);
    const r = { ...await makeHost(a.name, a.pass, now, a.keep === true), keep: a.keep === true };
    const events = Ops.SCHEDULE.map(({ id, ...e }) => Engine.newEvent(id, e));
    await change('index', x => {
      if (x.hosts.length) fail('This app already has a host. Ask them to add you.');
      x.hosts = [{ id: r.u.id, name: r.u.name }]; x.list = events.map(Ops.summary); x.main = events[0].id;
    }, index);
    for (const e of events) await put('event:' + e.id, e);
    return r;
  },
  login: (a, me, now) => needKey(a) && login(a.name, a.pass, now, a.keep === true),
  async logout(a, me, now, req) {
    const h = sha(/cc=[\w-]+\.([a-f0-9]{64})/.exec(req.headers.get('cookie') || '')?.[1] || '');
    if (me?.host) await change(userKey(me.name), u => { u.sessions = u.sessions.filter(s => s.h !== h); });
    return { u: null, t: '' };
  },
  // A player asks to join. This phone gets a private key; it can pick once a host approves the request.
  async ask(a, me, now, req, e) {
    if (me?.host) fail('You\'re a host, so you can already pick.');
    { const x = await readIndex(), l = x.list.find(l => l.id === e); if (!l || l.status === 'setup' && l.id !== x.main) fail('This event isn\'t open yet.'); }
    let dev = devOf(req), who = dev && (await get('dev:' + dev))?.d, t;
    if (!who) {
      const name = text(a.name, 24), email = text(a.email, 120).toLowerCase();
      if (Engine.key(name).length < 2) fail('Put in your name.');
      if (!Ops.MAIL.test(email)) fail('Check that email address.');
      t = randomBytes(32).toString('hex'); dev = sha(t); who = { id: 'p' + randomBytes(8).toString('hex'), name, email };
    }
    const { d, out } = await change(eventKey(e), s => Ops.run(s, { ...who, dev }, 'ask', {}, now) || {});
    const had = who.id; if (out?.as) { who.id = out.as; who.name = out.name; }
    if (t) await put('dev:' + dev, who); else if (who.id !== had) await change('dev:' + dev, v => { v.id = who.id; });
    await saveSummary(d);
    return t ? { pl: t, player: who } : {};
  },
  // Already approved, but this phone or browser doesn't know them yet: the email they signed up with is enough
  async back(a, me, now, req, e) {
    if (me?.host) fail('You\'re a host, so you\'re already in.');
    const email = text(a.email, 120).toLowerCase(); if (!Ops.MAIL.test(email)) fail('Check that email address.');
    const p = (await readEvent(e) || fail('That tourney is gone.')).people.find(x => x.email === email);
    if (!p) fail('That email isn\'t in this pool. Try the one you signed up with, or ask to play.');
    const t = randomBytes(32).toString('hex'), who = { id: p.id, name: p.name, email };
    const { d } = await change(eventKey(e), s => { Ops.run(s, who, 'ask', {}, now); });
    await put('dev:' + sha(t), who); await saveSummary(d); return { pl: t, player: who };
  },
  // The same email always gets the same id, so season points follow a person from event to event
  async addPerson(a, me, now, req, e) {
    needHost(me); const email = text(a.email, 120).toLowerCase(); if (!Ops.MAIL.test(email)) fail('Check that email address.');
    const s = await readEvent(e) || fail('That tourney is gone.'); Ops.run(structuredClone(s), me, 'addPerson', { ...a, pid: 'x' }, now);   // check it first
    const { d: m } = await change('mail:' + email, m => (m.id ? false : (m.id = 'p' + randomBytes(8).toString('hex'), undefined)), () => ({}));
    const { d } = await change(eventKey(e), s => { Ops.run(s, me, 'addPerson', { ...a, pid: m.id }, now); }); await saveSummary(d);
  },
  async approve(a, me, now, req, e) {
    needHost(me); const s = await readEvent(e) || fail('That tourney is gone.'), as = {};
    // One email is one person, even from a new phone, so their picks and season points stay together
    for (const x of (a.all ? s.asks : [...s.asks, ...s.no].filter(x => x.id === a.id))) {
      const { d } = await change('mail:' + x.email, m => (m.id ? false : (m.id = x.id, undefined)), () => ({}));
      if (d.id !== x.id) { as[x.id] = d.id; if (x.dev) await change('dev:' + x.dev, v => { v.id = d.id; }); }
    }
    const { d, out } = await change(eventKey(e), s => Ops.run(s, me, 'approve', a.all ? { all: true, as } : { id: a.id, as }, now));
    await saveSummary(d); return { out };
  },
  async create(a, me) {
    needHost(me);
    const s = Engine.newEvent('t' + randomBytes(6).toString('hex'), {}); Ops.run(s, me, 'event', a);
    await put('event:' + s.id, s);
    await change('index', x => { if (x.list.length >= 200) fail('Delete some old tourneys first.'); x.list.push(Ops.summary(s)); }, index);
    return { go: s.id };
  },
  async remove(a, me) {
    needHost(me); const k = eventKey(a.id);
    await change('index', x => { x.list = x.list.filter(e => e.id !== a.id); if (x.main === a.id) x.main = x.list[0]?.id || null; }, index);
    await sql`DELETE FROM docs WHERE k = ${k}`; const p = 'pic:' + a.id; await sql`DELETE FROM docs WHERE k = ${p}`;
    await change('season', x => { if (!x[a.id]) return false; delete x[a.id]; }, () => ({}));
  },
  // A tourney's own picture. The browser shrinks it to a JPEG before it gets here.
  async pic(a, me, now, req, e) {
    needHost(me); const k = eventKey(e); let v = 'none';
    if (a.img) {
      if (typeof a.img !== 'string' || a.img.length > 1.2e6 || !/^\/9j\/[A-Za-z0-9+/]+=*$/.test(a.img)) fail('That did not come through as a picture. Try another one.');
      if (!await get(k)) fail('That tourney is gone.');
      v = randomBytes(6).toString('hex'); await change('pic:' + e, d => { d.v = v; d.b = a.img; }, () => ({}));
    }
    const { d } = await change(k, s => { s.event.pic = v; }); await saveSummary(d);
  },
  async chat(a, me) { needHost(me); const url = Ops.chatLink(a.url), who = text(a.who, 24); await change('index', x => { x.chat = url ? { url, who } : null; }, index); },
  async main(a, me) { needHost(me); await change('index', x => { if (!x.list.some(e => e.id === a.id)) fail('That tourney is gone.'); x.main = a.id; }, index); },
  async addHost(a, me, now) {
    needHost(me); const { u } = await makeHost(a.name, a.pass, now);
    await change(userKey(u.name), d => { d.sessions = []; });
    await change('index', x => { x.hosts.push({ id: u.id, name: u.name }); }, index);
  },
  async dropHost(a, me) {
    needHost(me); let gone;
    await change('index', x => { if (x.hosts.length < 2) fail('Keep at least one host.'); gone = x.hosts.find(h => h.id === a.id); x.hosts = x.hosts.filter(h => h.id !== a.id); }, index);
    if (gone) { const k = userKey(gone.name); await sql`DELETE FROM docs WHERE k = ${k}`; }
  },
  async myPass(a, me, now, req) {
    needHost(me); checkNew(me.name, a.pass); const h = await hashPass(a.pass), mine = sha(/cc=[\w-]+\.([a-f0-9]{64})/.exec(req.headers.get('cookie') || '')?.[1] || ''); let t, keep;
    const { d } = await change(userKey(me.name), u => { keep = u.sessions.find(s => s.h === mine)?.keep !== false; Object.assign(u, h, { sessions: [] }); t = session(u, now, keep); });
    return { u: d, t, keep };
  },
  async season(a, me, now, req, e) {
    const d = (await get('season'))?.d || {}, ev = e || (await readIndex()).main, s = me && ev ? await readEvent(ev) : null;
    if (!me?.host && !(me && (s?.people.some(p => p.id === me.id) || Object.values(d).some(v => v.rows.some(r => r[0] === me.id))))) fail('A host has to approve you first.');
    return { season: d };
  },
  async read(a, me, now) {
    needHost(me);
    const s = await readEvent(a.e) || fail('That tourney is gone.');
    s.secs = Engine.secs(s); if (!s.secs.some(x => a.job === x.k || a.job === 'pool-' + x.k)) fail('Pick what is in the picture.');
    const imgs = (Array.isArray(a.imgs) ? a.imgs : []).slice(0, 6).filter(x => typeof x === 'string' && /^[A-Za-z0-9+/=]+$/.test(x));
    if (!imgs.length) fail('Add a picture first.');
    const day = new Date(now).toISOString().slice(0, 10);
    await change('reads', d => { if (d.day !== day) { d.day = day; d.n = 0; } if (d.n >= 150) fail('That is 150 pictures read today. Type the rest in, or wait until tomorrow.'); d.n++; }, () => ({ day, n: 0 }));
    let res;
    try {
      res = await new Anthropic({ timeout: 55000, maxRetries: 0 }).messages.create({
        model: Netlify.env.get('READ_MODEL') || 'claude-sonnet-5-5', max_tokens: 8000,
        messages: [{ role: 'user', content: [...imgs.map(data => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } })), { type: 'text', text: Reader.prompt(a.job, s, imgs.length) }] }]
      });
    } catch (e) { console.error('read', e?.status, e?.message); fail('The reader could not get through that. Try fewer pictures, or type it in.'); }
    const out = Reader.clean(res.content.filter(c => c.type === 'text').map(c => c.text).join(''));
    if (res.stop_reason === 'max_tokens') out.note = 'That was too much for one go, so some may be missing. Send fewer pictures at a time.';
    return { read: out };
  }
};

export default async req => {
  let what = '';
  const now = Date.now();
  const headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  const say = (o, status = 200) => new Response(JSON.stringify(o), { status, headers });
  if (req.method === 'GET') {
    const q = new URL(req.url).searchParams, id = q.get('pic') || '', d = /^t[a-z0-9]{1,16}$/.test(id) ? (await get('pic:' + id))?.d : null;
    if (!d || d.v !== q.get('v')) return say({ error: 'No picture' }, 404);
    return new Response(Buffer.from(d.b, 'base64'), { headers: { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=31536000, immutable', 'netlify-vary': 'query=pic|v' } });
  }
  if (req.method !== 'POST') return say({ error: 'POST only' }, 405);
  if (!(req.headers.get('content-type') || '').startsWith('application/json')) return say({ error: 'Bad request' }, 415);
  try {
    const raw = await req.text(); if (raw.length > 5.9e6) fail('Those pictures are too big. Send fewer at a time.');
    let b; try { b = JSON.parse(raw); } catch { fail('Bad request.'); }
    const { op = 'get', a = {}, e } = b || {}; what = String(op).slice(0, 20);
    let u = await whoIs(req, now), x = await readIndex();
    const dev = u ? null : devOf(req);
    let pl = dev ? (await get('dev:' + dev))?.d : null;
    const as = v => v && x.hosts.some(h => h.id === v.id) ? { id: v.id, name: v.name, host: true } : pl ? { id: pl.id, name: pl.name, email: pl.email, host: false } : null;
    let me = as(u), extra = {}, view = e;
    if (Object.hasOwn(top, op)) {
      const r = await top[op](a, me, now, req, e) || {};
      if ('t' in r) { headers['set-cookie'] = r.t ? cookie(r.t, r.keep ? YEAR / 1000 : null) : cookie('', 0); u = r.u; }
      if (r.pl) { headers['set-cookie'] = `pl=${r.pl}; ${flags}; Max-Age=34560000`; pl = r.player; }
      if (r.out) extra.out = r.out;
      if (r.go) view = r.go;
      if (r.read) extra.read = r.read; if (r.season) extra.season = r.season;
      x = await readIndex(); if (op === 'approve') pl = null; me = as(u);
    } else if (op !== 'get') {
      if (!me) fail('Ask to play first.');
      const { d, out } = await change(eventKey(e), s => Ops.run(s, me, op, a, now) || {});
      await saveSummary(d); if (me.host) await saveSeason(d); extra.out = out; x = await readIndex();
    }
    const ok = id => x.list.some(l => l.id === id && (l.status !== 'setup' || l.id === x.main || me?.host));
    const id = [view, x.main, ...x.list.map(l => l.id)].find(ok);
    let s = id && await readEvent(id);
    // Someone stuck waiting on a second phone whose email is already approved: let them in now
    const twin = s && dev && pl?.email && !me?.host && !s.people.some(p => p.id === pl.id) && s.people.find(p => p.email === pl.email);
    if (twin) {
      await change('dev:' + dev, v => { v.id = twin.id; v.name = twin.name; }); pl = { ...pl, id: twin.id, name: twin.name }; me = as(u);
      const r = await change(eventKey(id), v => { Ops.run(v, me, 'ask', {}, now); }); s = r.d; await saveSummary(s); x = await readIndex();
    }
    return say({ ...extra, me, setup: !x.hosts.length, chat: x.chat === undefined ? Ops.CHAT : x.chat, list: Ops.listFor(x.list, me, s), main: x.main, hosts: me?.host ? x.hosts : undefined, event: s ? Ops.view(s, me) : null, now: Date.now() });
  } catch (err) {
    if (err.user) { console.log('turned down:', what, err.message); return say({ error: err.message }, 400); }
    console.error(err);
    return say({ error: 'Something went wrong on our side. Try again.' }, 500);
  }
};
export const config = { path: '/api', rateLimit: { windowSize: 60, windowLimit: 900, aggregateBy: ['ip', 'domain'] } };
