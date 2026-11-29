/* Notifications page */
MeetFlowUI.onReady(() => {
  const $ = id => document.getElementById(id);
  let tab = 'all';
  const COLOURS = { success: 'text-success', warning: 'text-warning', danger: 'text-danger', info: 'text-info' };

  function render() {
    const all = MeetFlowNotifications.list();
    const unread = all.filter(n => !n.read).length;
    const items = tab === 'unread' ? all.filter(n => !n.read) : all;
    $('notifSummary').textContent = unread ? 'You have ' + unread + ' unread notification' + (unread === 1 ? '' : 's') + '.' : 'You are all caught up.';
    $('markAllBtn').disabled = unread === 0;
    $('clearAllBtn').disabled = all.length === 0;
    $('notifList').innerHTML = items.length ? items.map(n =>
      '<li class="list-group-item ' + (n.read ? '' : 'bg-soft') + '"><div class="d-flex justify-content-between align-items-start gap-3">' +
      '<div><div class="fw-bold ' + (COLOURS[n.type] || '') + '">' + MeetFlowUI.escape(n.title) + (n.read ? '' : ' <span class="badge bg-secondary text-gray-800">New</span>') + '</div>' +
      '<div class="small text-gray-700">' + MeetFlowUI.escape(n.message) + '</div><div class="small text-gray-500">' + MeetFlowUI.timeAgo(n.at) + '</div></div>' +
      '<div class="text-nowrap">' + (n.read ? '' : '<button type="button" class="btn btn-sm btn-outline-gray-600 me-1" data-action="read" data-id="' + n.id + '">Mark read</button>') +
      '<button type="button" class="btn btn-sm btn-outline-danger" data-action="delete" data-id="' + n.id + '" aria-label="Delete notification">Delete</button></div></div></li>').join('')
      : '<li class="list-group-item text-center text-gray-500 py-5">' + (tab === 'unread' && all.length ? 'No unread notifications. You are all caught up.' : 'No notifications yet. Add or detect a meeting to see updates here.') + '</li>';
  }

  $('notifList').addEventListener('click', event => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'read') MeetFlowNotifications.markRead(button.dataset.id);
    else MeetFlowNotifications.remove(button.dataset.id);
  });
  document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => {
    tab = b.dataset.tab;
    document.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('active', x === b));
    render();
  }));
  $('markAllBtn').addEventListener('click', () => { MeetFlowNotifications.markAllRead(); MeetFlowUI.toast('All notifications marked as read'); });
  $('clearAllBtn').addEventListener('click', () => {
    Swal.fire({ title: 'Clear all notifications?', icon: 'warning', showCancelButton: true, confirmButtonText: 'Clear all', confirmButtonColor: '#E11D48' })
      .then(result => { if (result.isConfirmed) MeetFlowNotifications.clear(); });
  });
  render();
  window.addEventListener('meetflow:data-changed', render);
});
