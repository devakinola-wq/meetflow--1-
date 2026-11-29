const { open, ok, results, submit, fill, wait } = require('./supa-harness');
const { makeClient, newDB } = require('./fake-supabase');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pad = n => String(n).padStart(2, '0'); const t = new Date(Date.now() + 86400000);
const tomorrow = t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate());
(async () => {
  const db = newDB();
  // ---------- Sign up ----------
  let d = await open('/pages/examples/sign-up.html', db);
  ok(d.errs.length === 0, 'sign-up page loads without errors ' + d.errs.join('|'));
  submit(d.w, 'signUpForm'); await wait(50);
  ok(d.w.document.querySelectorAll('#signUpForm .is-invalid').length === 3, 'empty sign-up flags 3 fields');
  fill(d.w, 'signUpForm', { name: 'Ada Obi', email: 'Ada@Test.com', password: 'secret1', confirm: 'nope' }); submit(d.w, 'signUpForm'); await wait(50);
  ok(d.w.document.querySelector('[name=confirm]').classList.contains('is-invalid') && db.users.length === 0, 'mismatched password blocked before contacting the server');
  fill(d.w, 'signUpForm', { confirm: 'secret1' }); submit(d.w, 'signUpForm'); await wait(700);
  const A = db.users[0];
  ok(db.users.length === 1 && A.email === 'ada@test.com' && db.session === A.id, 'account created, email lowercased, signed in');
  ok(db.tables.profiles[0].name === 'Ada Obi' && db.tables.user_settings.length === 1, 'profile + settings rows created');
  ok(db.tables.meetings.length === 6 && db.tables.meetings.every(m => UUID.test(m.id) && m.user_id === A.id), '6 sample meetings saved with real ids, owned by the user');
  ok(db.tables.history.length === 8 && db.tables.notifications.length === 1, 'sample history (8) and welcome notification saved');
  ok(d.navs.length === 1 && d.navs[0].db.meetings.length === 6, 'redirect only happened AFTER all data reached the server');
  ok(d.w.__saveErrors === 0, 'no save errors (data satisfies every database rule)');

  // duplicate + sign in
  db.session = null; d = await open('/pages/examples/sign-up.html', db);
  fill(d.w, 'signUpForm', { name: 'Ada Two', email: 'ada@test.com', password: 'secret1', confirm: 'secret1' }); submit(d.w, 'signUpForm'); await wait(150);
  ok(d.w.document.querySelector('[name=email]').classList.contains('is-invalid') && d.w.document.body.textContent.includes('already exists') && db.users.length === 1, 'duplicate email rejected with a clear message');
  d = await open('/pages/examples/sign-in.html', db);
  fill(d.w, 'signInForm', { email: 'ada@test.com', password: 'wrong' }); submit(d.w, 'signInForm'); await wait(100);
  ok(!d.w.document.querySelector('.form-alert').classList.contains('d-none') && db.session === null, 'wrong password shows an alert and stays signed out');
  fill(d.w, 'signInForm', { password: 'secret1' }); submit(d.w, 'signInForm'); await wait(150);
  ok(db.session === A.id && d.navs.length === 1, 'correct password signs in and redirects');

  // ---------- Dashboard: loads from server, persists ----------
  d = await open('/pages/dashboard/dashboard.html', db);
  ok(d.errs.length === 0 && d.$('upcomingBody').querySelectorAll('[data-join]').length === 4, 'dashboard loads data from the server (4 upcoming)');
  ok(d.w.document.querySelector('[data-stat=total]').textContent === '6' && d.w.document.querySelector('[data-user-name]').textContent === 'Ada Obi', 'stats and user name come from the server');
  d.$('simulateBtn').click(); await d.settle();
  ok(db.tables.meetings.length === 7 && db.tables.history.some(h => h.type === 'detected' && UUID.test(h.meeting_id)) && db.tables.notifications.length === 2, 'simulated detection saved: meeting, history, notification');
  d = await open('/pages/dashboard/dashboard.html', db);
  ok(d.w.document.querySelector('[data-stat=total]').textContent === '7', 'new meeting is still there after reloading the page');
  d.w.document.querySelector('#upcomingBody [data-join]').click(); await d.settle();
  ok(db.tables.history.some(h => h.type === 'joined'), 'Join saved to history');
  ok(d.w.__saveErrors === 0, 'no save errors on the dashboard');

  // ---------- Add / edit / delete ----------
  db.latency = 60; d = await open('/pages/add-meeting.html', db);
  fill(d.w, 'meetingForm', { title: 'Investor update', url: 'https://teams.microsoft.com/l/meetup-join/abc', date: tomorrow, time: '10:30', description: 'Quarterly numbers' }); submit(d.w, 'meetingForm'); await wait(900);
  const row = db.tables.meetings.find(m => m.title === 'Investor update');
  ok(row && row.platform === 'teams' && row.meeting_time === '10:30:00' && row.meeting_date === tomorrow, 'added meeting saved (Teams detected, time stored correctly)');
  ok(d.navs.length === 1 && d.navs[0].db.meetings.some(m => m.title === 'Investor update'), 'page waited for the save before navigating away (slow connection)');
  db.latency = 5;
  d = await open('/pages/add-meeting.html?id=' + row.id, db);
  ok(d.$('title').value === 'Investor update' && d.$('time').value === '10:30', 'edit form is filled from the server data');
  fill(d.w, 'meetingForm', { title: 'Investor update v2', url: 'https://meet.google.com/abc-defg-hij' }); submit(d.w, 'meetingForm'); await wait(400);
  const edited = db.tables.meetings.find(m => m.id === row.id);
  ok(edited.title === 'Investor update v2' && edited.platform === 'google-meet' && db.tables.history.some(h => h.type === 'updated'), 'edit saved in place, platform re-detected, history added');
  d = await open('/pages/meetings.html', db); d.w.Swal = { fire: () => Promise.resolve({ isConfirmed: true }) };
  d.w.document.querySelector('[data-action=delete][data-id="' + row.id + '"]').click(); await wait(100); await d.settle();
  ok(!db.tables.meetings.some(m => m.id === row.id) && db.tables.history.some(h => h.type === 'deleted' && h.title === 'Investor update v2'), 'delete removed the row and kept a history entry');
  ok(d.w.__saveErrors === 0, 'no save errors while adding, editing and deleting');

  // ---------- Settings ----------
  d = await open('/pages/settings.html', db);
  ok(d.$('profileEmail').readOnly && d.$('profileName').value === 'Ada Obi', 'settings show profile; email is read-only');
  fill(d.w, 'profileForm', { name: 'Ada Okafor' }); submit(d.w, 'profileForm'); await wait(200);
  ok(db.tables.profiles[0].name === 'Ada Okafor', 'profile name saved');
  fill(d.w, 'passwordForm', { current: 'wrong', password: 'newpass1', confirm: 'newpass1' }); submit(d.w, 'passwordForm'); await wait(200);
  ok(d.w.document.querySelector('#passwordForm [name=current]').classList.contains('is-invalid') && A.password === 'secret1', 'wrong current password rejected');
  fill(d.w, 'passwordForm', { current: 'secret1' }); submit(d.w, 'passwordForm'); await wait(250);
  ok(A.password === 'newpass1', 'password changed on the server');
  d.$('reminderMinutes').value = '30'; d.$('reminderMinutes').dispatchEvent(new d.w.Event('change')); d.$('notifSwitch').checked = false; d.$('notifSwitch').dispatchEvent(new d.w.Event('change')); await d.settle();
  ok(db.tables.user_settings[0].reminder_minutes === 30 && db.tables.user_settings[0].in_app_notifications === false, 'preferences saved to the server');
  d = await open('/pages/settings.html', db);
  ok(d.$('reminderMinutes').value === '30' && !d.$('notifSwitch').checked, 'preferences are remembered after reload');
  const oldIds = new Set(db.tables.meetings.map(m => m.id)); d.w.Swal = { fire: () => Promise.resolve({ isConfirmed: true }) };
  d.$('resetBtn').click(); await wait(600);
  ok(db.tables.meetings.length === 6 && db.tables.meetings.every(m => !oldIds.has(m.id)), 'reset replaced all meetings with fresh samples on the server');
  ok(d.w.__saveErrors === 0, 'no save errors in settings');

  // ---------- Two users stay separate ----------
  db.session = null; d = await open('/pages/examples/sign-up.html', db);
  fill(d.w, 'signUpForm', { name: 'Bola Ade', email: 'bola@test.com', password: 'secret2', confirm: 'secret2' }); submit(d.w, 'signUpForm'); await wait(700);
  const B = db.users[1];
  ok(B && db.tables.meetings.filter(m => m.user_id === B.id).length === 6 && db.tables.meetings.filter(m => m.user_id === A.id).length === 6, 'second account got its own 6 meetings; first account untouched');
  d = await open('/pages/meetings.html', db);
  ok(d.w.document.querySelectorAll('#meetingsBody tr [data-action=view]').length === 6 && d.w.document.querySelector('[data-user-name]').textContent === 'Bola Ade', 'Bola sees only her 6 meetings');
  const spy = makeClient(db), aRow = db.tables.meetings.find(m => m.user_id === A.id);
  const peek = await spy.from('meetings').select('*').eq('id', aRow.id); const all = await spy.from('meetings').select('*');
  ok(peek.data.length === 0 && all.data.every(m => m.user_id === B.id), "privacy rules: Bola cannot read Ada's rows, even by id");
  const steal = await spy.from('meetings').insert({ id: require('crypto').randomUUID(), user_id: A.id, title: 'x', url: 'https://zoom.us/j/1', platform: 'zoom', meeting_date: tomorrow, meeting_time: '10:00' });
  const wipe = await spy.from('meetings').delete().eq('id', aRow.id);
  ok(steal.error && db.tables.meetings.some(m => m.id === aRow.id) && !wipe.error, "privacy rules: Bola cannot write rows as Ada or delete Ada's data");

  // ---------- Failed saves keep your work and retry ----------
  d = await open('/pages/dashboard/dashboard.html', db);
  db.failNext = 1; d.$('simulateBtn').click(); await d.settle();
  ok(d.w.__saveErrors === 1 && d.w.document.querySelector('[data-stat=total]').textContent === '7', 'save failure is reported, and the meeting stays on screen');
  d.$('simulateBtn').click(); await d.settle();
  ok(db.tables.meetings.filter(m => m.user_id === B.id).length === 8, 'next save retried and sent BOTH meetings');
  // server unreachable on page load
  db.failNext = 3; d = await open('/pages/dashboard/dashboard.html', db);
  ok(d.w.document.body.textContent.includes('could not reach the server'), 'if the server is unreachable, a clear message appears');
  db.failNext = 0;

  // ---------- Sign out, protected pages, delete account ----------
  d = await open('/pages/dashboard/dashboard.html', db); d.w.document.querySelector('[data-logout]').click(); await wait(200);
  ok(db.session === null, 'Sign Out ends the session');
  d = await open('/pages/meetings.html', db);
  ok(d.navs.length === 1 && !d.w.document.body.textContent.includes('Weekly') && d.w.document.querySelectorAll('[data-action=view]').length === 0, 'signed-out visit shows no data and redirects to Sign In');
  db.session = B.id; d = await open('/pages/settings.html', db); d.w.Swal = { fire: () => Promise.resolve({ isConfirmed: true }) };
  d.$('deleteAccountBtn').click(); await wait(300);
  ok(db.users.length === 1 && db.tables.meetings.every(m => m.user_id === A.id) && db.tables.profiles.length === 1 && db.session === null, "deleting Bola's account removed all her data and left Ada's");
  console.log(results.pass + ' passed, ' + results.fail + ' failed'); process.exit(0);
})().catch(e => { console.log('TEST CRASH', e); process.exit(1); });
