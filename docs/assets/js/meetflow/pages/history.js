/* Meeting History page: search + filters + "show more" */
MeetFlowUI.onReady(() => {
  const $ = id => document.getElementById(id);
  const PAGE_SIZE = 20;
  let visible = PAGE_SIZE;

  function render() {
    const text = $('historySearch').value.trim().toLowerCase();
    const type = $('typeFilter').value;
    const platform = $('historyPlatform').value;
    const all = MeetFlowHistory.list();
    const matches = all.filter(h => (type === 'all' || h.type === type) && (platform === 'all' || h.platform === platform) &&
      (!text || h.title.toLowerCase().includes(text)));
    const shown = matches.slice(0, visible);

    $('historyCount').textContent = 'Showing ' + shown.length + ' of ' + matches.length + (matches.length !== all.length ? ' (' + all.length + ' total)' : '');
    $('moreWrap').classList.toggle('d-none', matches.length <= visible);
    $('historyBody').innerHTML = shown.length ? shown.map(h => {
      const style = MeetFlowUI.HISTORY_STYLE[h.type] || { label: h.type, css: '' };
      return '<tr><td class="fw-bold ' + style.css + '">' + style.label + '</td>' +
        '<td class="text-gray-900">' + MeetFlowUI.escape(h.title) + '</td>' +
        '<td class="text-gray-600">' + MeetFlowPlatform.label(h.platform) + '</td>' +
        '<td class="text-gray-500 text-nowrap">' + new Date(h.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) +
        ' <span class="small">(' + MeetFlowUI.timeAgo(h.at) + ')</span></td></tr>';
    }).join('') : '<tr><td colspan="4" class="text-center text-gray-500 py-5">' + (all.length ? 'No activity matches your filters.' : 'No activity yet. Add or join a meeting to get started.') + '</td></tr>';
  }

  ['historySearch', 'typeFilter', 'historyPlatform'].forEach(id => $(id).addEventListener('input', () => { visible = PAGE_SIZE; render(); }));
  $('moreBtn').addEventListener('click', () => { visible += PAGE_SIZE; render(); });
  render();
  window.addEventListener('meetflow:data-changed', render);
});
