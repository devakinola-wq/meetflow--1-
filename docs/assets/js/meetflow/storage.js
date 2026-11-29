/* MeetFlow data store, backed by Supabase.
   - load() copies the signed-in person's data from Supabase into memory when a page opens.
   - getUser() reads from memory, so pages stay fast.
   - setUser() changes memory at once, then saves only what changed to Supabase in the background.
   - flush() waits until everything is saved. Call it before leaving a page. */
const MeetFlowStorage = {
  client: null, userId: null,
  cache: {},          // what the pages see
  saved: {},          // what we last knew the server has (used to work out what changed)
  dirty: new Set(), _timer: null, _queue: Promise.resolve(), _running: 0,

  init() {
    if (!this.client) this.client = window.supabase.createClient(MEETFLOW_CONFIG.SUPABASE_URL, MEETFLOW_CONFIG.SUPABASE_KEY);
    return this.client;
  },
  // Real unique ids. randomUUID only exists on secure pages (https or localhost), so there is a fallback for plain http.
  newId() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  },
  _clone(value) { return value === undefined ? value : JSON.parse(JSON.stringify(value)); },

  // How each kind of data is turned into a database row and back.
  TABLES: {
    meetings: {
      table: 'meetings', order: ['created_at', false],
      toRow: m => ({ id: m.id, title: m.title, url: m.url, platform: m.platform, meeting_date: m.date, meeting_time: m.time,
        description: m.description || '', source: m.source || 'Manual', status: m.status || 'scheduled',
        joined_at: m.joinedAt || null, reminded: !!m.reminded, created_at: m.createdAt || undefined }),
      fromRow: r => ({ id: r.id, title: r.title, url: r.url, platform: r.platform, date: r.meeting_date, time: String(r.meeting_time).slice(0, 5),
        description: r.description, source: r.source, status: r.status, joinedAt: r.joined_at, reminded: r.reminded, createdAt: r.created_at })
    },
    history: {
      table: 'history', order: ['created_at', false], limit: 500,
      toRow: h => ({ id: h.id, type: h.type, meeting_id: h.meetingId || null, title: h.title, platform: h.platform, created_at: h.at }),
      fromRow: r => ({ id: r.id, type: r.type, meetingId: r.meeting_id, title: r.title, platform: r.platform, at: r.created_at })
    },
    notifications: {
      table: 'notifications', order: ['created_at', false], limit: 200,
      toRow: n => ({ id: n.id, title: n.title, message: n.message, type: n.type || 'info', meeting_id: n.meetingId || null, read: !!n.read, created_at: n.at }),
      fromRow: r => ({ id: r.id, title: r.title, message: r.message, type: r.type, meetingId: r.meeting_id, read: r.read, at: r.created_at })
    },
    chat: {
      table: 'chat_messages', order: ['created_at', false], limit: 100, reverse: true,
      toRow: c => ({ id: c.id, role: c.role, text: c.text, items: c.items || [], created_at: c.at }),
      fromRow: r => ({ id: r.id, role: r.role, text: r.text, items: r.items, at: r.created_at })
    }
  },

  async load(userId) {
    this.userId = userId;
    this.cache = {};
    const requests = Object.keys(this.TABLES).map(async name => {
      const t = this.TABLES[name];
      let query = this.client.from(t.table).select('*').order(t.order[0], { ascending: t.order[1] });
      if (t.limit) query = query.limit(t.limit);
      const { data, error } = await query;
      if (error) throw error;
      const rows = t.reverse ? data.slice().reverse() : data;
      this.cache[name] = rows.map(t.fromRow);
    });
    const settingsRequest = this.client.from('user_settings').select('*').maybeSingle().then(({ data, error }) => {
      if (error) throw error;
      this.cache.settings = data ? { reminderMinutes: data.reminder_minutes, inAppNotifications: data.in_app_notifications, detectionDemo: data.detection_demo } : {};
    });
    await Promise.all(requests.concat(settingsRequest));
    this.saved = this._clone(this.cache);
    this.dirty.clear();
  },
  clear() { this.cache = {}; this.saved = {}; this.dirty.clear(); this.userId = null; },

  getUser(name, fallback) { return name in this.cache ? this._clone(this.cache[name]) : fallback; },
  setUser(name, value) {
    if (!this.userId) throw new Error('No user is logged in.');
    this.cache[name] = this._clone(value);
    this.dirty.add(name);
    if (!this._timer) this._timer = setTimeout(() => { this._timer = null; this._enqueue(); }, 0);
    window.dispatchEvent(new CustomEvent('meetflow:data-changed', { detail: { name: name } }));
  },

  isBusy() { return this.dirty.size > 0 || this._running > 0; },
  _enqueue() {
    this._running++;
    this._queue = this._queue.then(() => this._save()).catch(error => {
      console.error('MeetFlow save failed:', error);
      window.dispatchEvent(new CustomEvent('meetflow:save-error', { detail: error }));
    }).then(() => { this._running--; });
  },
  flush() {
    if (this._timer) { clearTimeout(this._timer); this._timer = null; this._enqueue(); }
    return this._queue;
  },

  // Works out what changed since the last save and sends only that.
  async _save() {
    const names = Array.from(this.dirty);
    this.dirty.clear();
    for (let i = 0; i < names.length; i++) {
      const name = names[i], snapshot = this._clone(this.cache[name]);
      try {
        if (name === 'settings') await this._saveSettings(snapshot);
        else await this._saveList(name, snapshot);
        this.saved[name] = snapshot;
      } catch (error) {
        names.slice(i).forEach(n => this.dirty.add(n)); // try again next time
        throw error;
      }
    }
  },
  async _saveList(name, items) {
    const t = this.TABLES[name];
    const before = {}; (this.saved[name] || []).forEach(x => { before[x.id] = JSON.stringify(x); });
    const now = {}; items.forEach(x => { now[x.id] = true; });
    const changed = items.filter(x => before[x.id] !== JSON.stringify(x)).map(t.toRow);
    const removed = Object.keys(before).filter(id => !now[id]);
    if (changed.length) { const { error } = await this.client.from(t.table).upsert(changed, { defaultToNull: false }); if (error) throw error; }
    if (removed.length) { const { error } = await this.client.from(t.table).delete().in('id', removed); if (error) throw error; }
  },
  async _saveSettings(settings) {
    const { error } = await this.client.from('user_settings').upsert({
      user_id: this.userId, reminder_minutes: settings.reminderMinutes, in_app_notifications: settings.inAppNotifications, detection_demo: settings.detectionDemo
    }, { defaultToNull: false });
    if (error) throw error;
  }
};
