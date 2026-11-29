/* Finds URLs in text and works out which meeting platform a link belongs to. */
const MeetFlowPlatform = {
  INFO: {
    'google-meet': { label: 'Google Meet' },
    'zoom': { label: 'Zoom' },
    'teams': { label: 'Microsoft Teams' },
    'other': { label: 'Other' }
  },
  isValidUrl(text) {
    try {
      const url = new URL(String(text).trim());
      return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.includes('.');
    } catch (error) {
      return false;
    }
  },
  detect(text) {
    if (!this.isValidUrl(text)) return 'other';
    const host = new URL(String(text).trim()).hostname.toLowerCase();
    if (host === 'meet.google.com') return 'google-meet';
    if (host === 'zoom.us' || host.endsWith('.zoom.us') || host.endsWith('.zoom.com')) return 'zoom';
    if (host === 'teams.microsoft.com' || host === 'teams.live.com') return 'teams';
    return 'other';
  },
  label(key) { return (this.INFO[key] || this.INFO.other).label; },
  // Returns the first http(s) link inside any text, or null.
  extractUrl(text) {
    const match = String(text).match(/https?:\/\/[^\s<>"']+/i);
    return match ? match[0].replace(/[.,;!?)]+$/, '') : null;
  }
};
