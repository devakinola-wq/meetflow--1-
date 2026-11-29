/* Shared UI helpers used by every MeetFlow page. */
const MeetFlowUI = {
  // <body data-root=".."> tells us how to get back to the site root from the current page.
  root() { return document.body.dataset.root || '.'; },
  signInUrl() { return this.root() + '/pages/examples/sign-in.html'; },
  dashboardUrl() { return this.root() + '/pages/dashboard/dashboard.html'; },

  escape(text) {
    return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  },
  formatDate(date, time) {
    const d = new Date(date + 'T' + (time || '00:00'));
    const text = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    return time ? text + ' · ' + time : text;
  },
  timeAgo(iso) {
    const minutes = Math.round((Date.now() - new Date(iso)) / 60000);
    if (minutes < 1) return 'just now';
    if (minutes < 60) return minutes + ' min ago';
    if (minutes < 1440) return Math.round(minutes / 60) + ' hr ago';
    return Math.round(minutes / 1440) + ' d ago';
  },

  STATUS: {
    upcoming: { label: 'Upcoming', css: 'bg-info' },
    ongoing: { label: 'Ongoing', css: 'bg-success' },
    awaiting: { label: 'Awaiting confirmation', css: 'bg-warning' },
    completed: { label: 'Completed', css: 'bg-gray-600' },
    missed: { label: 'Missed', css: 'bg-danger' }
  },
  statusBadge(status) {
    const info = this.STATUS[status] || this.STATUS.upcoming;
    return '<span class="badge ' + info.css + '">' + info.label + '</span>';
  },

  // "Starts in 2 h 15 min" style text for a meeting that has not started yet.
  countdown(meeting) {
    const minutes = Math.ceil((MeetFlowMeetings.startOf(meeting) - new Date()) / 60000);
    if (minutes <= 0) return 'In progress';
    if (minutes < 60) return 'Starts in ' + minutes + ' min';
    if (minutes < 1440) return 'Starts in ' + Math.floor(minutes / 60) + ' h ' + (minutes % 60) + ' min';
    return 'Starts in ' + Math.floor(minutes / 1440) + ' d';
  },

  HISTORY_STYLE: {
    added: { label: 'Meeting added', css: 'text-info' }, detected: { label: 'Meeting detected', css: 'text-secondary' },
    joined: { label: 'Meeting joined', css: 'text-success' }, completed: { label: 'Meeting completed', css: 'text-gray-600' },
    missed: { label: 'Meeting missed', css: 'text-danger' }, updated: { label: 'Meeting updated', css: 'text-warning' },
    deleted: { label: 'Meeting deleted', css: 'text-danger' }
  },

  toast(message, type) {
    if (typeof Notyf === 'undefined') return;
    this._notyf = this._notyf || new Notyf({ duration: 3500, position: { x: 'right', y: 'top' } });
    type === 'error' ? this._notyf.error(message) : this._notyf.success(message);
  },

  // Show a toast on the NEXT page (used after saving, then redirecting).
  flash(message) { sessionStorage.setItem('meetflow:flash', message); },
  showFlash() {
    const message = sessionStorage.getItem('meetflow:flash');
    if (message) { sessionStorage.removeItem('meetflow:flash'); this.toast(message); }
  },

  // Form errors: fields need a name matching the error key and a .invalid-feedback after them.
  clearErrors(form) {
    form.querySelectorAll('.is-invalid').forEach(el => el.classList.remove('is-invalid'));
    form.querySelectorAll('.invalid-feedback').forEach(el => { el.textContent = ''; });
    const alert = form.querySelector('.form-alert');
    if (alert) alert.classList.add('d-none');
  },
  showErrors(form, errors) {
    Object.keys(errors).forEach(key => {
      const field = form.querySelector('[name="' + key + '"]');
      if (!field) return;
      field.classList.add('is-invalid');
      const feedback = field.parentElement.querySelector('.invalid-feedback');
      if (feedback) feedback.textContent = errors[key];
    });
    const first = form.querySelector('.is-invalid');
    if (first) first.focus();
  },
  showFormAlert(form, message) {
    const alert = form.querySelector('.form-alert');
    if (alert) { alert.textContent = message; alert.classList.remove('d-none'); }
  },

  // Bell dropdown, unread badge and user name in the top bar / sidebar.
  renderChrome() {
    const user = MeetFlowAuth.currentUser();
    if (!user) return;
    document.querySelectorAll('[data-user-name]').forEach(el => { el.textContent = user.name; });
    document.querySelectorAll('[data-user-first-name]').forEach(el => { el.textContent = user.name.split(' ')[0]; });

    const items = MeetFlowNotifications.list();
    const unread = items.filter(n => !n.read).length;
    const bell = document.querySelector('.notification-bell');
    if (bell) bell.classList.toggle('unread', unread > 0);
    document.querySelectorAll('[data-unread-badge]').forEach(el => {
      el.textContent = unread;
      el.classList.toggle('d-none', unread === 0);
    });
    const list = document.getElementById('topbarNotificationList');
    if (list) {
      const colours = { success: 'text-success', warning: 'text-warning', danger: 'text-danger', info: 'text-info' };
      list.innerHTML = items.length ? items.slice(0, 5).map(n =>
        '<a href="' + this.root() + '/pages/notifications.html" class="list-group-item list-group-item-action border-bottom">' +
        '<div class="d-flex justify-content-between align-items-center"><h4 class="h6 mb-0 text-small ' + (n.read ? '' : 'fw-bold') + '">' + this.escape(n.title) + '</h4>' +
        '<small class="' + (colours[n.type] || '') + '">' + this.timeAgo(n.at) + '</small></div>' +
        '<p class="font-small mt-1 mb-0">' + this.escape(n.message) + '</p></a>').join('')
        : '<div class="text-center text-gray-500 small py-4">No notifications yet</div>';
    }
  },

  // Page scripts wrap their code in MeetFlowUI.onReady(...). It runs once the person is signed in and their data has loaded.
  onReady(callback) { this.ready.then(ok => { if (ok) callback(); }); },

  setupProtectedPage() {
    MeetFlowMeetings.syncStatuses();
    document.querySelectorAll('[data-logout]').forEach(el => el.addEventListener('click', async event => {
      event.preventDefault();
      await MeetFlowAuth.logout();
      window.location.href = this.signInUrl();
    }));
    this.renderChrome();
    this.showFlash();
    window.addEventListener('meetflow:data-changed', () => this.renderChrome());
    window.addEventListener('meetflow:save-error', () => this.toast('Could not save to the server. Check your internet connection.', 'error'));
    // Warn before closing the tab while a save is still on its way.
    window.addEventListener('beforeunload', event => { if (MeetFlowStorage.isBusy()) { event.preventDefault(); event.returnValue = ''; } });
  },

  showFatal(message) {
    document.body.insertAdjacentHTML('afterbegin', '<div class="alert alert-danger m-3" role="alert">' + this.escape(message) + '</div>');
  }
};

MeetFlowUI.ready = new Promise(resolve => {
  document.addEventListener('DOMContentLoaded', async () => {
    try {
      await MeetFlowAuth.init();
      if (document.body.hasAttribute('data-protected')) {
        if (!MeetFlowAuth.requireLogin(MeetFlowUI.signInUrl())) return resolve(false);
        await MeetFlowStorage.load(MeetFlowAuth.currentUser().id);
        MeetFlowUI.setupProtectedPage();
      }
      resolve(true);
    } catch (error) {
      console.error(error);
      MeetFlowUI.showFatal('MeetFlow could not reach the server. Check your internet connection and refresh the page.');
      resolve(false);
    }
  });
});
