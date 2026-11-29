/* Smart Assistant (prototype): plain JavaScript keyword matching. There is NO AI service behind it.
   respond("show my meetings today") returns { text, items } where items are the matching meetings. */
const MeetFlowAssistant = {
  EXAMPLES: ['Show my meetings today', 'Find my next meeting', 'Show my Google Meet meetings', 'How many meetings do I have this week?', 'Show missed meetings'],

  history() { return MeetFlowStorage.getUser('chat', []); },
  push(role, text, items) {
    MeetFlowStorage.setUser('chat', this.history().concat({ id: MeetFlowStorage.newId(), role: role, text: text, items: items || [], at: new Date().toISOString() }).slice(-100));
  },
  clear() { MeetFlowStorage.setUser('chat', []); },

  _dayText(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); },
  _item(m) {
    const when = MeetFlowMeetings.startOf(m).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' + m.time;
    return { id: m.id, title: m.title, when: when, platform: MeetFlowPlatform.label(m.platform), status: MeetFlowMeetings.getStatus(m) };
  },

  respond(input) {
    const q = input.toLowerCase();
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 86400000);
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7);
    const nextMonday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7);

    let platform = null;
    if (/google meet|gmeet|meet\.google/.test(q)) platform = 'google-meet';
    else if (/zoom/.test(q)) platform = 'zoom';
    else if (/teams/.test(q)) platform = 'teams';

    let scope = null;
    if (/missed/.test(q)) scope = 'missed';
    else if (/completed|finished/.test(q)) scope = 'completed';
    else if (/\bnext\b/.test(q)) scope = 'next';
    else if (/upcoming/.test(q)) scope = 'upcoming';
    else if (/this week|\bweek\b/.test(q)) scope = 'week';
    else if (/tomorrow/.test(q)) scope = 'tomorrow';
    else if (/today/.test(q)) scope = 'today';
    else if (platform || /how many|\btotal\b|all (my )?meetings|show (my )?meetings/.test(q)) scope = 'all';
    if (!scope) return { text: 'Sorry, I did not understand that. Try: ' + this.EXAMPLES.map(e => '"' + e + '"').join(', ') + '.', items: [] };

    const withStatus = MeetFlowMeetings.list().map(m => ({ m: m, status: MeetFlowMeetings.getStatus(m) }));
    const start = x => MeetFlowMeetings.startOf(x.m);
    const filters = {
      today: x => x.m.date === this._dayText(now), tomorrow: x => x.m.date === this._dayText(tomorrow),
      week: x => start(x) >= monday && start(x) < nextMonday,
      missed: x => x.status === 'missed', completed: x => x.status === 'completed',
      upcoming: x => x.status === 'upcoming' || x.status === 'ongoing', next: x => x.status === 'upcoming' || x.status === 'ongoing',
      all: () => true
    };
    let found = withStatus.filter(filters[scope]).filter(x => !platform || x.m.platform === platform).sort((a, b) => start(a) - start(b));
    const label = platform ? MeetFlowPlatform.label(platform) + ' ' : '';

    if (scope === 'next') {
      if (!found.length) return { text: 'You have no upcoming ' + label + 'meetings.', items: [] };
      const m = found[0].m;
      return { text: 'Your next ' + label + 'meeting is "' + m.title + '". ' + MeetFlowUI.countdown(m) + '.', items: [this._item(m)] };
    }
    const where = { today: ' today', tomorrow: ' tomorrow', week: ' this week', missed: ' that you missed', completed: ' that you completed', upcoming: ' coming up', all: ' in total' }[scope];
    const n = found.length;
    if (!n) return { text: 'You have no ' + label + 'meetings' + where + '.', items: [] };
    let text = 'You have ' + n + ' ' + label + 'meeting' + (n === 1 ? '' : 's') + where + ':';
    if (scope === 'week') {
      const by = s => found.filter(x => (s === 'upcoming' ? x.status === 'upcoming' || x.status === 'ongoing' : x.status === s)).length;
      text = 'You have ' + n + ' ' + label + 'meeting' + (n === 1 ? '' : 's') + ' this week (' + by('upcoming') + ' upcoming, ' + by('completed') + ' completed, ' + by('missed') + ' missed):';
    }
    return { text: text, items: found.map(x => this._item(x.m)) };
  }
};
