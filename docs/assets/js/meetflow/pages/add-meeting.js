/* Add Meeting page. With ?id=... the same form edits an existing meeting. */
MeetFlowUI.onReady(() => {
  const form = document.getElementById('meetingForm');
  const editId = new URLSearchParams(window.location.search).get('id');
  const editing = editId ? MeetFlowMeetings.get(editId) : null;

  const updateHint = () => {
    const url = form.elements.url.value.trim();
    document.getElementById('platformHint').textContent = MeetFlowPlatform.isValidUrl(url)
      ? MeetFlowPlatform.label(MeetFlowPlatform.detect(url)) : 'paste a link to detect it';
  };

  if (editId && !editing) {
    form.classList.add('d-none');
    document.getElementById('notFound').classList.remove('d-none');
    return;
  }
  if (editing) {
    ['title', 'url', 'date', 'time', 'description'].forEach(name => { form.elements[name].value = editing[name]; });
    document.getElementById('pageHeading').textContent = 'Edit Meeting';
    document.getElementById('pageSubheading').textContent = 'Update the details of this meeting.';
    document.getElementById('saveBtn').textContent = 'Save changes';
    document.getElementById('sourceText').textContent = editing.source;
    document.getElementById('sourceRow').classList.remove('d-none');
    document.title = 'MeetFlow - Edit Meeting';
    updateHint();
  } else {
    const d = new Date();
    form.elements.date.min = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  form.elements.url.addEventListener('input', updateHint);

  form.addEventListener('submit', async event => {
    event.preventDefault();
    MeetFlowUI.clearErrors(form);
    const data = {};
    ['title', 'url', 'date', 'time', 'description'].forEach(name => { data[name] = form.elements[name].value; });
    const result = editing ? MeetFlowMeetings.update(editId, data) : MeetFlowMeetings.add(data, 'Manual');
    if (!result.ok) return MeetFlowUI.showErrors(form, result.errors);
    const button = document.getElementById('saveBtn');
    button.disabled = true; button.textContent = 'Saving...';
    MeetFlowUI.flash(editing ? 'Meeting updated' : 'Meeting added');
    await MeetFlowStorage.flush(); // do not leave the page until the server has the data
    window.location.href = 'meetings.html';
  });
});
