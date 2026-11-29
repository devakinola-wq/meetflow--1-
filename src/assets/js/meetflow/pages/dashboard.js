/* Dashboard page */
MeetFlowUI.onReady(() => {
  const COLOURS = { 'google-meet': '#10b981', 'zoom': '#3b82f6', 'teams': '#6366f1', 'other': '#9ca3af' };
  const todayText = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

  function render() {
    document.getElementById('detectionCard').classList.toggle('d-none', !MeetFlowSettings.get().detectionDemo);
    const meetings = MeetFlowMeetings.list();
    const withStatus = meetings.map(m => ({ m: m, status: MeetFlowMeetings.getStatus(m) }));

    // Statistics
    const stats = {
      total: meetings.length,
      upcoming: withStatus.filter(x => x.status === 'upcoming' || x.status === 'ongoing').length,
      today: meetings.filter(m => m.date === todayText()).length,
      missed: withStatus.filter(x => x.status === 'missed').length
    };
    Object.keys(stats).forEach(key => { document.querySelector('[data-stat="' + key + '"]').textContent = stats[key]; });

    // Upcoming table (next 5, soonest first)
    const next = withStatus.filter(x => x.status === 'upcoming' || x.status === 'ongoing')
      .sort((a, b) => MeetFlowMeetings.startOf(a.m) - MeetFlowMeetings.startOf(b.m)).slice(0, 5);
    document.getElementById('upcomingBody').innerHTML = next.length ? next.map(x =>
      '<tr><th class="text-gray-900" scope="row"><div class="fw-bold">' + MeetFlowUI.escape(x.m.title) + '</div>' +
      '<div class="small fw-normal text-gray-500">' + MeetFlowPlatform.label(x.m.platform) + ' · ' + MeetFlowUI.escape(x.m.source) + '</div></th>' +
      '<td class="fw-bolder text-gray-500">' + MeetFlowUI.formatDate(x.m.date, x.m.time) + '</td>' +
      '<td>' + MeetFlowUI.statusBadge(x.status) + '</td>' +
      '<td class="text-end"><button type="button" class="btn btn-sm btn-gray-800" data-join="' + x.m.id + '">Join</button></td></tr>').join('')
      : '<tr><td colspan="4" class="text-center text-gray-500 py-5">No upcoming meetings. <a href="../add-meeting.html">Add one</a> or try the link detection demo.</td></tr>';

    // Recent activity
    const history = MeetFlowHistory.list().slice(0, 6);
    document.getElementById('activityList').innerHTML = history.length ? history.map(h => {
      const style = MeetFlowUI.HISTORY_STYLE[h.type] || { label: h.type, css: '' };
      return '<li class="list-group-item px-0"><div class="d-flex justify-content-between align-items-center">' +
        '<div><span class="fw-bold ' + style.css + '">' + style.label + '</span><div class="small text-gray-600">' + MeetFlowUI.escape(h.title) + '</div></div>' +
        '<small class="text-gray-500">' + MeetFlowUI.timeAgo(h.at) + '</small></div></li>';
    }).join('') : '<li class="list-group-item px-0 text-center text-gray-500 py-4">Nothing has happened yet.</li>';

    // Platform chart
    const keys = ['google-meet', 'zoom', 'teams', 'other'];
    const counts = keys.map(k => meetings.filter(m => m.platform === k).length);
    const chartBox = document.getElementById('platformChart');
    if (meetings.length && typeof Chartist !== 'undefined') {
      chartBox.classList.remove('d-none');
      const chart = new Chartist.Pie('#platformChart', { series: counts }, { donut: true, donutWidth: 32, showLabel: false });
      chart.on('draw', data => { if (data.type === 'slice') data.element.attr({ style: 'stroke:' + COLOURS[keys[data.index]] }); });
    } else {
      chartBox.classList.add('d-none');
    }
    document.getElementById('platformLegend').innerHTML = meetings.length ? keys.map((k, i) =>
      '<div class="d-flex justify-content-between small mb-2"><span><span class="d-inline-block rounded-circle me-2" style="width:10px;height:10px;background:' + COLOURS[k] + '"></span>' +
      MeetFlowPlatform.label(k) + '</span><span class="fw-bold">' + counts[i] + '</span></div>').join('')
      : '<p class="text-center text-gray-500 small mb-0">Add a meeting to see the breakdown.</p>';
  }

  // Join: open the link, then record it in history
  document.getElementById('upcomingBody').addEventListener('click', event => {
    const button = event.target.closest('[data-join]');
    if (!button) return;
    const meeting = MeetFlowMeetings.get(button.dataset.join);
    if (!meeting) return;
    window.open(meeting.url, '_blank', 'noopener');
    MeetFlowMeetings.markJoined(meeting.id);
  });

  function reportDetection(result) {
    if (result.ok) return MeetFlowUI.toast('Detected: ' + result.meeting.title + ' (' + MeetFlowPlatform.label(result.meeting.platform) + ')');
    const messages = { 'no-link': 'No link found in that message.', 'not-a-meeting': 'That link does not look like a meeting link.', 'duplicate': 'That meeting is already saved.', 'invalid': 'The detected details were not valid.' };
    MeetFlowUI.toast(messages[result.reason] || 'Nothing detected.', 'error');
  }
  document.getElementById('simulateBtn').addEventListener('click', () => reportDetection(MeetFlowDetection.simulate()));
  document.getElementById('pasteForm').addEventListener('submit', event => {
    event.preventDefault();
    const box = document.getElementById('pasteMessage');
    reportDetection(MeetFlowDetection.ingestNotification({ app: 'Pasted message (simulated)', text: box.value }));
    if (MeetFlowPlatform.extractUrl(box.value)) box.value = '';
  });

  render();
  window.addEventListener('meetflow:data-changed', render);
});
