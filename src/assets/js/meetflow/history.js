/* Activity history: added, detected, joined, completed, missed (plus updated, deleted). */
const MeetFlowHistory = {
  TYPES: {
    added: 'Meeting added', detected: 'Meeting detected', joined: 'Meeting joined',
    completed: 'Meeting completed', missed: 'Meeting missed', updated: 'Meeting updated', deleted: 'Meeting deleted'
  },
  list() { return MeetFlowStorage.getUser('history', []); },
  add(type, meeting, at) {
    const entries = this.list();
    entries.unshift({
      id: MeetFlowStorage.newId(),
      type: type, meetingId: meeting.id, title: meeting.title, platform: meeting.platform,
      at: at || new Date().toISOString()
    });
    MeetFlowStorage.setUser('history', entries.slice(0, 500));
  }
};
