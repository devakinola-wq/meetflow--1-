/* Meeting link detection.

   ingestNotification() is the single entry point and contains NO demo logic. When the Android app exists,
   its NotificationListenerService (with explicit user permission) will pass each supported notification
   here: ingestNotification({ app: 'WhatsApp', title: '...', text: '...' }).

   simulate() and the pasted-message box on the dashboard are DEMO ONLY. A web page cannot read
   WhatsApp or any other app's notifications. */
const MeetFlowDetection = {
  // Real logic: find a link in the text, identify the platform, build the meeting, save it.
  ingestNotification(notification) {
    const url = MeetFlowPlatform.extractUrl(notification.text || '');
    if (!url) return { ok: false, reason: 'no-link' };
    const platform = MeetFlowPlatform.detect(url);
    if (platform === 'other' && !/meet|join|webinar|call/i.test(notification.text)) return { ok: false, reason: 'not-a-meeting' };

    const when = this._guessWhen(notification.text);
    if (MeetFlowMeetings.list().some(m => m.url === url && m.date === when.date)) return { ok: false, reason: 'duplicate' };

    const title = (notification.title || this._guessTitle(notification.text, url) || MeetFlowPlatform.label(platform) + ' meeting').slice(0, 100);
    const result = MeetFlowMeetings.add({
      title: title, url: url, date: when.date, time: when.time,
      description: 'Detected from a message: "' + notification.text.replace(url, '').trim().slice(0, 150) + '"'
    }, notification.app || 'Unknown app');
    return result.ok ? { ok: true, meeting: result.meeting } : { ok: false, reason: 'invalid', errors: result.errors };
  },

  _guessTitle(text, url) {
    const words = text.replace(url, '').split(/\s+(?:at|on|@)\s+|[:\-–]/i)[0].trim();
    return words.length > 2 && words.length < 80 ? words.charAt(0).toUpperCase() + words.slice(1) : '';
  },

  // Looks for "4pm", "10:30 am" and "tomorrow". Otherwise uses the next full hour.
  _guessWhen(text) {
    const pad = n => String(n).padStart(2, '0');
    const d = new Date();
    const match = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
    if (match) {
      let hour = parseInt(match[1], 10) % 12 + (match[3].toLowerCase() === 'pm' ? 12 : 0);
      d.setHours(hour, parseInt(match[2] || '0', 10), 0, 0);
      if (/tomorrow/i.test(text) || d < new Date()) d.setDate(d.getDate() + 1); // already passed today, so assume tomorrow
    } else {
      d.setHours(d.getHours() + 1, 0, 0, 0);
    }
    return { date: d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()), time: pad(d.getHours()) + ':' + pad(d.getMinutes()) };
  },

  // ---- DEMO ONLY below this line ----
  SAMPLE_MESSAGES: [
    { app: 'WhatsApp (simulated)', text: 'Weekly standup at 4pm: https://meet.google.com/{g}' },
    { app: 'WhatsApp (simulated)', text: 'Client demo tomorrow 10am - join here https://zoom.us/j/{z}' },
    { app: 'Slack (simulated)', text: 'Design critique at 2:30pm https://teams.microsoft.com/l/meetup-join/19%3ameeting_{g}%40thread.v2/0' },
    { app: 'Telegram (simulated)', text: 'Study group call tomorrow 7pm https://us04web.zoom.us/j/{z}' }
  ],
  simulate() {
    const pick = this.SAMPLE_MESSAGES[Math.floor(Math.random() * this.SAMPLE_MESSAGES.length)];
    const rand = n => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)]).join('');
    const text = pick.text.replace(/\{g\}/g, rand(3) + '-' + rand(4) + '-' + rand(3)).replace(/\{z\}/g, String(Math.floor(1e10 + Math.random() * 9e10)));
    return this.ingestNotification({ app: pick.app, text: text });
  }
};
