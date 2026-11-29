/* All Meetings page: search, filters, details, join, complete, edit, delete */
MeetFlowUI.onReady(() => {
  const $ = id => document.getElementById(id);
  const modal = bootstrap.Modal.getOrCreateInstance($('detailsModal'));
  let openId = null; // meeting shown in the details modal

  function filtered() {
    const text = $('searchInput').value.trim().toLowerCase();
    const platform = $('platformFilter').value;
    const status = $('statusFilter').value;
    return MeetFlowMeetings.list()
      .map(m => ({ m: m, status: MeetFlowMeetings.getStatus(m) }))
      .filter(x => (platform === 'all' || x.m.platform === platform) && (status === 'all' || x.status === status) &&
        (!text || [x.m.title, x.m.url, x.m.description, x.m.source].join(' ').toLowerCase().includes(text)))
      .sort((a, b) => MeetFlowMeetings.startOf(b.m) - MeetFlowMeetings.startOf(a.m));
  }

  function render() {
    const total = MeetFlowMeetings.list().length;
    const rows = filtered();
    $('resultCount').textContent = 'Showing ' + rows.length + ' of ' + total;
    if (!rows.length) {
      $('meetingsBody').innerHTML = '<tr><td colspan="4" class="text-center text-gray-500 py-5">' + (total
        ? 'No meetings match your search or filters.'
        : 'You have no meetings yet. <a href="add-meeting.html">Add your first meeting</a>.') + '</td></tr>';
      return;
    }
    $('meetingsBody').innerHTML = rows.map(x => {
      const id = x.m.id;
      return '<tr><th class="text-gray-900" scope="row"><div class="fw-bold">' + MeetFlowUI.escape(x.m.title) + '</div>' +
        '<div class="small fw-normal text-gray-500">' + MeetFlowPlatform.label(x.m.platform) + ' · ' + MeetFlowUI.escape(x.m.source) + '</div></th>' +
        '<td class="fw-bolder text-gray-500 text-nowrap">' + MeetFlowUI.formatDate(x.m.date, x.m.time) + '</td>' +
        '<td>' + MeetFlowUI.statusBadge(x.status) + '</td>' +
        '<td class="text-end text-nowrap">' +
        (x.status === 'completed' ? '' : '<button type="button" class="btn btn-sm btn-gray-800 me-1" data-action="join" data-id="' + id + '">Join</button>') +
        '<button type="button" class="btn btn-sm btn-outline-gray-600 me-1" data-action="view" data-id="' + id + '">Details</button>' +
        '<button type="button" class="btn btn-sm btn-outline-gray-600 me-1" data-action="edit" data-id="' + id + '">Edit</button>' +
        '<button type="button" class="btn btn-sm btn-outline-danger" data-action="delete" data-id="' + id + '">Delete</button></td></tr>';
    }).join('');
  }

  function showDetails(id) {
    const m = MeetFlowMeetings.get(id);
    if (!m) return;
    openId = id;
    const status = MeetFlowMeetings.getStatus(m);
    $('detailsTitle').textContent = m.title;
    $('detailsBody').innerHTML = '<dl class="row mb-0">' +
      '<dt class="col-4">Status</dt><dd class="col-8">' + MeetFlowUI.statusBadge(status) + '</dd>' +
      '<dt class="col-4">Platform</dt><dd class="col-8">' + MeetFlowPlatform.label(m.platform) + '</dd>' +
      '<dt class="col-4">When</dt><dd class="col-8">' + MeetFlowUI.formatDate(m.date, m.time) + '</dd>' +
      '<dt class="col-4">Link</dt><dd class="col-8 text-break"><a href="' + MeetFlowUI.escape(m.url) + '" target="_blank" rel="noopener noreferrer">' + MeetFlowUI.escape(m.url) + '</a></dd>' +
      '<dt class="col-4">Source</dt><dd class="col-8">' + MeetFlowUI.escape(m.source) + '</dd>' +
      '<dt class="col-4">Description</dt><dd class="col-8">' + (m.description ? MeetFlowUI.escape(m.description) : '<span class="text-gray-500">No description</span>') + '</dd></dl>';
    $('detailsJoin').classList.toggle('d-none', status === 'completed');
    $('detailsComplete').classList.toggle('d-none', status === 'completed');
    modal.show();
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const id = button.dataset.id || openId;
    const meeting = MeetFlowMeetings.get(id);
    if (!meeting) return;
    switch (button.dataset.action) {
      case 'view': showDetails(id); break;
      case 'join':
        window.open(meeting.url, '_blank', 'noopener');
        MeetFlowMeetings.markJoined(id);
        MeetFlowUI.toast('Joined ' + meeting.title);
        break;
      case 'complete':
        MeetFlowMeetings.markCompleted(id);
        modal.hide();
        MeetFlowUI.toast('Marked as completed');
        break;
      case 'edit': window.location.href = 'add-meeting.html?id=' + encodeURIComponent(id); break;
      case 'delete':
        Swal.fire({ title: 'Delete this meeting?', text: meeting.title, icon: 'warning', showCancelButton: true, confirmButtonText: 'Delete', confirmButtonColor: '#E11D48' })
          .then(result => { if (result.isConfirmed) { MeetFlowMeetings.remove(id); MeetFlowUI.toast('Meeting deleted'); } });
        break;
    }
  });

  ['searchInput', 'platformFilter', 'statusFilter'].forEach(id => $(id).addEventListener('input', render));
  render();
  window.addEventListener('meetflow:data-changed', render);
});
