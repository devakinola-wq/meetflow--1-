/* Smart Assistant page: the chat window. The command logic lives in assistant.js */
MeetFlowUI.onReady(() => {
  const $ = id => document.getElementById(id);

  function bubble(role, text, items) {
    const mine = role === 'user';
    const list = items && items.length ? '<ul class="list-unstyled mb-0 mt-2">' + items.map(i =>
      '<li class="mb-2"><div class="fw-bold">' + MeetFlowUI.escape(i.title) + ' ' + MeetFlowUI.statusBadge(i.status) + '</div><div class="small">' + MeetFlowUI.escape(i.when) + ' · ' + MeetFlowUI.escape(i.platform) + '</div></li>').join('') + '</ul>' : '';
    return '<div class="d-flex mb-3 ' + (mine ? 'justify-content-end' : '') + '"><div class="rounded px-3 py-2 ' + (mine ? 'bg-gray-800 text-white' : 'bg-gray-100') + '" style="max-width:85%">' +
      '<div>' + MeetFlowUI.escape(text) + '</div>' + list + '</div></div>';
  }

  function render() {
    const messages = MeetFlowAssistant.history();
    const welcome = bubble('assistant', 'Hi ' + MeetFlowAuth.currentUser().name.split(' ')[0] + '! Ask me about your meetings. Tap an example below or type your own question.');
    $('chatLog').innerHTML = welcome + messages.map(m => bubble(m.role, m.text, m.items)).join('');
    $('chatLog').scrollTop = $('chatLog').scrollHeight;
  }

  function send(text) {
    text = text.trim();
    if (!text) return;
    MeetFlowAssistant.push('user', text);
    const reply = MeetFlowAssistant.respond(text);
    MeetFlowAssistant.push('assistant', reply.text, reply.items);
    $('chatInput').value = '';
    $('chatInput').focus();
  }

  $('chatChips').innerHTML = MeetFlowAssistant.EXAMPLES.map(e => '<button type="button" class="btn btn-sm btn-outline-gray-600 me-1 mb-1" data-example>' + MeetFlowUI.escape(e) + '</button>').join('');
  $('chatChips').addEventListener('click', event => { const b = event.target.closest('[data-example]'); if (b) send(b.textContent); });
  $('chatForm').addEventListener('submit', event => { event.preventDefault(); send($('chatInput').value); });
  $('clearChatBtn').addEventListener('click', () => { MeetFlowAssistant.clear(); MeetFlowUI.toast('Chat cleared'); });
  render();
  window.addEventListener('meetflow:data-changed', event => { if (event.detail && event.detail.name === 'chat') render(); });
});
