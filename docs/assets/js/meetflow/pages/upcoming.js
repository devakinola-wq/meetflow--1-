/* Upcoming Meetings page: upcoming + ongoing meetings grouped by day, plus meetings awaiting confirmation */
MeetFlowUI.onReady(() => {
  const $ = id => document.getElementById(id);
  const dayStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());

  function groupOf(meeting) {
    const days = Math.round((dayStart(MeetFlowMeetings.startOf(meeting)) - dayStart(new Date())) / 86400000);
    if (days <= 0) return 'Today';
    if (days === 1) return 'Tomorrow';
    return days <= 7 ? 'Next 7 days' : 'Later';
  }

  function render() {
    const all = MeetFlowMeetings.list().map(m => ({ m: m, status: MeetFlowMeetings.getStatus(m) }));
    const coming = all.filter(x => x.status === 'upcoming' || x.status === 'ongoing')
      .sort((a, b) => MeetFlowMeetings.startOf(a.m) - MeetFlowMeetings.startOf(b.m));
    const awaiting = all.filter(x => x.status === 'awaiting');

    $('upcomingSummary').textContent = coming.length ? coming.length + ' upcoming meeting' + (coming.length === 1 ? '' : 's') + ', soonest first.' : 'Nothing is scheduled right now.';
    $('awaitingCard').classList.toggle('d-none', awaiting.length === 0);
    $('awaitingList').innerHTML = awaiting.map(x =>
      '<li class="list-group-item px-0 d-flex justify-content-between align-items-center flex-wrap gap-2"><div><div class="fw-bold">' + MeetFlowUI.escape(x.m.title) + '</div>' +
      '<div class="small text-gray-600">' + MeetFlowUI.formatDate(x.m.date, x.m.time) + '</div></div>' +
      '<button type="button" class="btn btn-sm btn-secondary" data-action="complete" data-id="' + x.m.id + '">Mark completed</button></li>').join('');

    if (!coming.length) {
      $('upcomingGroups').innerHTML = '<div class="card border-0 shadow mb-4"><div class="card-body text-center text-gray-500 py-5">You have no upcoming meetings. <a href="add-meeting.html">Add a meeting</a> or use the link detection demo on the dashboard.</div></div>';
      return;
    }
    $('upcomingGroups').innerHTML = ['Today', 'Tomorrow', 'Next 7 days', 'Later'].map(name => {
      const items = coming.filter(x => groupOf(x.m) === name);
      if (!items.length) return '';
      return '<div class="card border-0 shadow mb-4"><div class="card-header border-bottom"><h2 class="fs-5 fw-bold mb-0">' + name + '</h2></div><div class="card-body"><ul class="list-group list-group-flush">' +
        items.map(x => '<li class="list-group-item px-0"><div class="row align-items-center g-2">' +
          '<div class="col-auto text-center" style="min-width:72px"><div class="h5 mb-0">' + x.m.time + '</div><div class="small text-gray-500">' +
          MeetFlowMeetings.startOf(x.m).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + '</div></div>' +
          '<div class="col"><div class="fw-bold">' + MeetFlowUI.escape(x.m.title) + ' ' + MeetFlowUI.statusBadge(x.status) + '</div>' +
          '<div class="small text-gray-600">' + MeetFlowPlatform.label(x.m.platform) + ' · ' + MeetFlowUI.escape(x.m.source) + ' · ' + MeetFlowUI.countdown(x.m) + '</div></div>' +
          '<div class="col-12 col-md-auto text-md-end"><button type="button" class="btn btn-sm btn-gray-800 me-1" data-action="join" data-id="' + x.m.id + '">Join</button>' +
          (x.status === 'ongoing' ? '<button type="button" class="btn btn-sm btn-secondary me-1" data-action="complete" data-id="' + x.m.id + '">Mark completed</button>' : '') +
          '<a class="btn btn-sm btn-outline-gray-600" href="add-meeting.html?id=' + encodeURIComponent(x.m.id) + '">Edit</a></div></div></li>').join('') +
        '</ul></div></div>';
    }).join('');
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-action]');
    const meeting = button && MeetFlowMeetings.get(button.dataset.id);
    if (!meeting) return;
    if (button.dataset.action === 'join') {
      window.open(meeting.url, '_blank', 'noopener');
      MeetFlowMeetings.markJoined(meeting.id);
      MeetFlowUI.toast('Joined ' + meeting.title);
    } else if (button.dataset.action === 'complete') {
      MeetFlowMeetings.markCompleted(meeting.id);
      MeetFlowUI.toast('Marked as completed');
    }
  });

  render();
  window.addEventListener('meetflow:data-changed', render);
  // Keep countdowns, reminders and missed meetings fresh while the page stays open.
  setInterval(() => { MeetFlowMeetings.syncStatuses(); render(); }, 30000);
});
