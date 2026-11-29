/* In-app notifications (the bell in the top bar and the Notifications page). */
const MeetFlowNotifications = {
  list() { return MeetFlowStorage.getUser('notifications', []); },
  add(title, message, type, meetingId) {
    if (!MeetFlowSettings.get().inAppNotifications) return;
    const items = this.list();
    items.unshift({
      id: MeetFlowStorage.newId(),
      title: title, message: message, type: type || 'info', meetingId: meetingId || null,
      read: false, at: new Date().toISOString()
    });
    MeetFlowStorage.setUser('notifications', items.slice(0, 200));
  },
  unreadCount() { return this.list().filter(n => !n.read).length; },
  markRead(id) { MeetFlowStorage.setUser('notifications', this.list().map(n => n.id === id ? Object.assign(n, { read: true }) : n)); },
  markAllRead() { MeetFlowStorage.setUser('notifications', this.list().map(n => Object.assign(n, { read: true }))); },
  remove(id) { MeetFlowStorage.setUser('notifications', this.list().filter(n => n.id !== id)); },
  clear() { MeetFlowStorage.setUser('notifications', []); }
};
