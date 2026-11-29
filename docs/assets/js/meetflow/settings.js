/* Per-user settings with defaults. */
const MeetFlowSettings = {
  DEFAULTS: { reminderMinutes: 10, inAppNotifications: true, detectionDemo: true },
  get() { return Object.assign({}, this.DEFAULTS, MeetFlowStorage.getUser('settings', {})); },
  update(changes) { MeetFlowStorage.setUser('settings', Object.assign(this.get(), changes)); },
  exportData() {
    const user = MeetFlowAuth.currentUser();
    return {
      exportedAt: new Date().toISOString(), profile: { name: user.name, email: user.email },
      meetings: MeetFlowMeetings.list(), history: MeetFlowHistory.list(), notifications: MeetFlowNotifications.list(),
      chat: MeetFlowStorage.getUser('chat', []), settings: this.get()
    };
  },
  // Replaces meetings, history and notifications with fresh sample data (chat and settings are kept).
  resetSampleData() {
    MeetFlowStorage.setUser('meetings', []); MeetFlowStorage.setUser('history', []); MeetFlowStorage.setUser('notifications', []);
    MeetFlowMeetings.seedSamples();
  }
};
