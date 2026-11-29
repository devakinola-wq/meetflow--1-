/* Meetings: storage, validation and status rules.
   Status rules (nothing is completed automatically):
   - upcoming : start time is in the future
   - ongoing  : within 60 minutes after the start time
   - missed   : the window has passed and you never joined or completed it
   - awaiting : you joined, the window has passed, you have not marked it completed
   - completed: only when you mark it completed */
const MeetFlowMeetings = {
  WINDOW_MINUTES: 60,

  list() { return MeetFlowStorage.getUser('meetings', []); },
  save(meetings) { MeetFlowStorage.setUser('meetings', meetings); },
  get(id) { return this.list().find(m => m.id === id) || null; },
  startOf(m) { return new Date(m.date + 'T' + m.time); },

  getStatus(m) {
    if (m.status === 'completed' || m.status === 'missed') return m.status;
    const now = new Date();
    const start = this.startOf(m);
    const end = new Date(start.getTime() + this.WINDOW_MINUTES * 60000);
    if (now < start) return 'upcoming';
    if (now <= end) return 'ongoing';
    return m.joinedAt ? 'awaiting' : 'missed';
  },

  validate(data, options) {
    const errors = {};
    const title = (data.title || '').trim();
    if (!title) errors.title = 'Meeting title is required.';
    else if (title.length > 100) errors.title = 'Title must be 100 characters or fewer.';

    if (!(data.url || '').trim()) errors.url = 'Meeting URL is required.';
    else if (!MeetFlowPlatform.isValidUrl(data.url)) errors.url = 'Enter a valid link starting with http:// or https://';

    const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(data.date || '') && !isNaN(new Date(data.date + 'T00:00'));
    const timeOk = /^([01]\d|2[0-3]):[0-5]\d$/.test(data.time || '');
    if (!data.date) errors.date = 'Date is required.';
    else if (!dateOk) errors.date = 'Enter a valid date.';
    if (!data.time) errors.time = 'Time is required.';
    else if (!timeOk) errors.time = 'Enter a valid time.';

    const allowPast = options && options.allowPast;
    if (dateOk && timeOk && !allowPast && this.startOf(data) < new Date()) {
      errors.date = 'Choose a date and time in the future.';
    }
    if ((data.description || '').length > 500) errors.description = 'Description must be 500 characters or fewer.';
    return errors;
  },

  _build(data, source) {
    const url = data.url.trim();
    return {
      id: MeetFlowStorage.newId(),
      title: data.title.trim(), url: url, platform: MeetFlowPlatform.detect(url),
      date: data.date, time: data.time, description: (data.description || '').trim(),
      source: source || 'Manual', status: 'scheduled', joinedAt: null,
      reminded: false, createdAt: new Date().toISOString()
    };
  },

  add(data, source) {
    const errors = this.validate(data, { allowPast: source && source !== 'Manual' });
    if (Object.keys(errors).length) return { ok: false, errors: errors };
    const meeting = this._build(data, source);
    this.save([meeting].concat(this.list()));
    const detected = meeting.source !== 'Manual';
    MeetFlowHistory.add(detected ? 'detected' : 'added', meeting);
    MeetFlowNotifications.add(detected ? 'Meeting detected' : 'Meeting added',
      meeting.title + ' on ' + meeting.date + ' at ' + meeting.time, 'success', meeting.id);
    return { ok: true, meeting: meeting };
  },

  update(id, data) {
    const errors = this.validate(data, { allowPast: true });
    if (Object.keys(errors).length) return { ok: false, errors: errors };
    let updated = null;
    this.save(this.list().map(m => {
      if (m.id !== id) return m;
      const url = data.url.trim();
      updated = Object.assign(m, {
        title: data.title.trim(), url: url, platform: MeetFlowPlatform.detect(url),
        date: data.date, time: data.time, description: (data.description || '').trim(),
        reminded: false
      });
      if (m.status === 'missed' && this.startOf(m) > new Date()) m.status = 'scheduled'; // rescheduled
      return m;
    }));
    if (!updated) return { ok: false, errors: { general: 'Meeting not found.' } };
    MeetFlowHistory.add('updated', updated);
    return { ok: true, meeting: updated };
  },

  remove(id) {
    const meeting = this.get(id);
    if (!meeting) return false;
    this.save(this.list().filter(m => m.id !== id));
    MeetFlowHistory.add('deleted', meeting);
    return true;
  },

  markJoined(id) {
    const meeting = this.get(id);
    if (!meeting) return;
    meeting.joinedAt = new Date().toISOString();
    if (meeting.status === 'missed') meeting.status = 'scheduled'; // joined late
    this.save(this.list().map(m => m.id === id ? meeting : m));
    MeetFlowHistory.add('joined', meeting);
  },

  markCompleted(id) {
    const meeting = this.get(id);
    if (!meeting || meeting.status === 'completed') return;
    meeting.status = 'completed';
    this.save(this.list().map(m => m.id === id ? meeting : m));
    MeetFlowHistory.add('completed', meeting);
    MeetFlowNotifications.add('Meeting completed', meeting.title + ' was marked as completed.', 'success', id);
  },

  // Call on every page load: records missed meetings once and sends reminders once.
  syncStatuses() {
    const reminderMs = MeetFlowSettings.get().reminderMinutes * 60000;
    let changed = false;
    const meetings = this.list();
    meetings.forEach(m => {
      const status = this.getStatus(m);
      if (status === 'missed' && m.status !== 'missed') {
        m.status = 'missed'; changed = true;
        MeetFlowHistory.add('missed', m);
        MeetFlowNotifications.add('Meeting missed', 'You missed ' + m.title + '.', 'danger', m.id);
      } else if (status === 'upcoming' && !m.reminded && this.startOf(m) - new Date() <= reminderMs) {
        m.reminded = true; changed = true;
        MeetFlowNotifications.add('Starting soon', m.title + ' starts at ' + m.time + '.', 'warning', m.id);
      }
    });
    if (changed) this.save(meetings);
  },

  // Realistic starter data so a new account does not look empty.
  seedSamples() {
    const pad = n => String(n).padStart(2, '0');
    const when = (days, hour, minute) => {
      const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, minute, 0, 0);
      return { date: d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()), time: pad(hour) + ':' + pad(minute) };
    };
    const soon = new Date(Date.now() + 3 * 3600000);
    const samples = [
      Object.assign({ title: 'Design Review', url: 'https://meet.google.com/kqz-wmfd-rnx', description: 'Review the new onboarding screens with the product team.', source: 'Manual' },
        when(0, soon.getHours(), 0), soon.getDate() !== new Date().getDate() ? when(1, 9, 0) : {}),
      Object.assign({ title: 'Sprint Planning', url: 'https://zoom.us/j/84213097615', description: 'Plan the next two-week sprint.', source: 'WhatsApp (simulated)' }, when(1, 10, 0)),
      Object.assign({ title: 'Client Onboarding Call', url: 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_ZjQ1N2Yx%40thread.v2/0', description: 'Walk the new client through account setup.', source: 'Email (simulated)' }, when(2, 14, 0)),
      Object.assign({ title: 'Community Tech Webinar', url: 'https://acme.webex.com/meet/techtalks', description: 'Monthly developer community session.', source: 'Manual' }, when(4, 17, 0)),
      Object.assign({ title: 'Team Retrospective', url: 'https://meet.google.com/tbc-hxpa-vqe', description: 'What went well and what to improve.', source: 'Manual', done: 'completed' }, when(-2, 11, 0)),
      Object.assign({ title: 'Budget Review', url: 'https://zoom.us/j/91827364550', description: 'Quarterly budget walkthrough.', source: 'Slack (simulated)', done: 'missed' }, when(-1, 9, 30))
    ];
    const meetings = samples.map(s => {
      const m = this._build(s, s.source);
      if (s.done) { m.status = s.done; if (s.done === 'completed') m.joinedAt = this.startOf(m).toISOString(); }
      const at = this.startOf(m).toISOString();
      MeetFlowHistory.add(s.source === 'Manual' ? 'added' : 'detected', m, new Date(this.startOf(m).getTime() - 86400000).toISOString());
      if (s.done) MeetFlowHistory.add(s.done, m, at);
      return m;
    });
    this.save(meetings);
    MeetFlowNotifications.add('Welcome to MeetFlow', 'We added a few sample meetings so you can explore.', 'info');
  }
};
