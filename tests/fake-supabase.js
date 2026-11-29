// A stand-in for Supabase used only by the tests. It mimics sign-in, the tables, privacy rules (RLS) and data rules.
const crypto = require('crypto');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const wait = ms => new Promise(r => setTimeout(r, ms));
const newDB = () => ({ users: [], session: null, latency: 5, failNext: 0, log: [],
  tables: { profiles: [], user_settings: [], meetings: [], history: [], notifications: [], chat_messages: [] } });
const ENUM = { platform: ['google-meet', 'zoom', 'teams', 'other'], status: ['scheduled', 'completed', 'missed'],
  type_h: ['added', 'detected', 'joined', 'completed', 'missed', 'updated', 'deleted'], type_n: ['info', 'success', 'warning', 'danger'], role: ['user', 'assistant'] };

function validate(table, r) {
  const bad = m => { throw new Error(table + ': ' + m); };
  if (table !== 'user_settings' && table !== 'profiles' && !UUID.test(r.id || '')) bad('id is not a uuid: ' + r.id);
  if (r.meeting_id != null && !UUID.test(r.meeting_id)) bad('meeting_id is not a uuid');
  if (table === 'meetings') {
    if (!r.title || r.title.length > 100) bad('title'); if (!/^https?:\/\//i.test(r.url || '')) bad('url');
    if (!ENUM.platform.includes(r.platform)) bad('platform ' + r.platform); if (!/^\d{4}-\d{2}-\d{2}$/.test(r.meeting_date || '')) bad('meeting_date ' + r.meeting_date);
    if (!/^\d{2}:\d{2}(:\d{2})?$/.test(r.meeting_time || '')) bad('meeting_time ' + r.meeting_time);
    if (r.status && !ENUM.status.includes(r.status)) bad('status ' + r.status);
    r.meeting_time = r.meeting_time.length === 5 ? r.meeting_time + ':00' : r.meeting_time;
  }
  if (table === 'history' && !ENUM.type_h.includes(r.type)) bad('type ' + r.type);
  if (table === 'notifications' && r.type && !ENUM.type_n.includes(r.type)) bad('type ' + r.type);
  if (table === 'chat_messages' && !ENUM.role.includes(r.role)) bad('role');
}

function makeClient(db) {
  const uid = () => db.session;
  const owner = t => (t === 'profiles' ? 'id' : 'user_id');
  class Q {
    constructor(t) { this.t = t; this.mode = 'select'; this.f = []; }
    select() { return this; } order(c, o) { this.ord = [c, !o || o.ascending !== false]; return this; } limit(n) { this.lim = n; return this; }
    eq(c, v) { this.f.push(r => r[c] === v); return this; } in(c, a) { this.f.push(r => a.includes(r[c])); return this; } maybeSingle() { this.one = true; return this; }
    insert(r) { this.mode = 'insert'; this.p = [].concat(r); return this; } upsert(r) { this.mode = 'upsert'; this.p = [].concat(r); return this; }
    update(o) { this.mode = 'update'; this.p = o; return this; } delete() { this.mode = 'delete'; return this; }
    then(res, rej) { return wait(db.latency).then(() => this.run()).then(res, rej); }
    run() {
      db.log.push(this.mode + ' ' + this.t);
      if (db.failNext > 0) { db.failNext--; return { data: null, error: { message: 'network down' } }; }
      const rows = db.tables[this.t], me = uid(), own = owner(this.t);
      const mine = () => rows.filter(r => r[own] === me && this.f.every(fn => fn(r)));
      try {
        if (this.mode === 'select') {
          let out = me ? mine() : [];
          if (this.ord) out = out.slice().sort((a, b) => (a[this.ord[0]] < b[this.ord[0]] ? -1 : a[this.ord[0]] > b[this.ord[0]] ? 1 : 0) * (this.ord[1] ? 1 : -1));
          if (this.lim) out = out.slice(0, this.lim);
          return { data: this.one ? (out[0] || null) : out.map(r => JSON.parse(JSON.stringify(r))), error: null };
        }
        if (!me) return { data: null, error: { message: 'RLS: not signed in' } };
        if (this.mode === 'insert' || this.mode === 'upsert') {
          for (const raw of this.p) {
            const r = JSON.parse(JSON.stringify(raw)); Object.keys(r).forEach(k => { if (r[k] === undefined) delete r[k]; });
            if (this.t !== 'profiles' && r.user_id && r.user_id !== me) throw new Error('RLS: row belongs to another user');
            if (this.t !== 'profiles') r.user_id = me; validate(this.t, r);
            const key = this.t === 'user_settings' ? 'user_id' : 'id';
            const existing = rows.find(x => x[key] === r[key]);
            if (existing) { if (this.mode === 'insert') throw new Error('duplicate key'); if (existing[own] !== me) throw new Error('RLS: cannot touch another user\'s row'); Object.assign(existing, r); }
            else rows.push(Object.assign({ created_at: new Date().toISOString() }, r));
          }
          return { data: null, error: null };
        }
        if (this.mode === 'update') { mine().forEach(r => Object.assign(r, this.p)); return { data: null, error: null }; }
        if (this.mode === 'delete') { const kill = new Set(mine()); db.tables[this.t] = rows.filter(r => !kill.has(r)); return { data: null, error: null }; }
      } catch (e) { return { data: null, error: { message: e.message } }; }
    }
  }
  const authUser = u => ({ id: u.id, email: u.email, user_metadata: { name: u.name } });
  return {
    from: t => new Q(t),
    async rpc(name) {
      await wait(db.latency);
      if (name !== 'delete_my_account' || !uid()) return { error: { message: 'not allowed' } };
      const me = uid(); db.users = db.users.filter(u => u.id !== me);
      Object.keys(db.tables).forEach(t => { db.tables[t] = db.tables[t].filter(r => r[owner(t)] !== me); }); db.session = null;
      return { error: null };
    },
    auth: {
      async getSession() { await wait(db.latency); const u = db.users.find(x => x.id === db.session); return { data: { session: u ? { user: authUser(u) } : null }, error: null }; },
      async signUp({ email, password, options }) {
        await wait(db.latency);
        if (db.users.some(u => u.email === email)) return { data: {}, error: { message: 'User already registered' } };
        const u = { id: crypto.randomUUID(), email, password, name: (options && options.data && options.data.name) || '' };
        db.users.push(u); // the database trigger creates these two rows
        db.tables.profiles.push({ id: u.id, name: u.name, email, created_at: new Date().toISOString() });
        db.tables.user_settings.push({ user_id: u.id, reminder_minutes: 10, in_app_notifications: true, detection_demo: true });
        db.session = u.id; return { data: { user: authUser(u), session: {} }, error: null };
      },
      async signInWithPassword({ email, password }) {
        await wait(db.latency); const u = db.users.find(x => x.email === email && x.password === password);
        if (!u) return { data: {}, error: { message: 'Invalid login credentials' } };
        db.session = u.id; return { data: { user: authUser(u), session: {} }, error: null };
      },
      async signOut() { await wait(db.latency); db.session = null; return { error: null }; },
      async updateUser({ password }) { await wait(db.latency); db.users.find(x => x.id === db.session).password = password; return { data: {}, error: null }; }
    }
  };
}
module.exports = { makeClient, newDB, wait };
