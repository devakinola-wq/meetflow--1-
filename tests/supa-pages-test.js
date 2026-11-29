const { open, ok, results, submit, fill, wait } = require('./supa-harness');
const { newDB } = require('./fake-supabase');
const crypto = require('crypto');
(async () => {
  const db = newDB();
  let d = await open('/pages/examples/sign-up.html', db);
  fill(d.w, 'signUpForm', { name: 'Ada Obi', email: 'ada@test.com', password: 'secret1', confirm: 'secret1' }); submit(d.w, 'signUpForm'); await wait(700);
  const A = db.users[0]; const mine = t => db.tables[t].filter(r => r.user_id === A.id);

  // ---------- Upcoming ----------
  d = await open('/pages/upcoming.html', db);
  ok(d.errs.length === 0 && d.w.document.querySelectorAll('#upcomingGroups li').length === 4, 'upcoming page lists the 4 upcoming meetings from the server ' + d.errs.join('|'));
  d.w.document.querySelector('#upcomingGroups [data-action=join]').click(); await d.settle();
  ok(mine('history').some(h => h.type === 'joined') && mine('meetings').some(m => m.joined_at), 'Join is saved (history + joined time)');
  const budget = db.tables.meetings.find(m => m.title === 'Budget Review'); budget.status = 'scheduled'; budget.joined_at = new Date().toISOString();
  d = await open('/pages/upcoming.html', db);
  ok(!d.$('awaitingCard').classList.contains('d-none') && budget.status === 'scheduled', 'joined + past meeting waits for confirmation (not auto-completed)');
  d.w.document.querySelector('#awaitingList [data-action=complete]').click(); await d.settle();
  ok(budget.status === 'completed' && mine('history').some(h => h.type === 'completed' && h.title === 'Budget Review'), 'confirming saves completed + history');

  // ---------- Meetings page ----------
  d = await open('/pages/meetings.html', db); const rows = () => d.w.document.querySelectorAll('#meetingsBody [data-action=view]').length;
  const type = (el, v) => { el.value = v; el.dispatchEvent(new d.w.Event('input', { bubbles: true })); };
  ok(rows() === 6, 'all 6 meetings listed'); type(d.$('searchInput'), 'sprint'); ok(rows() === 1, 'search works on server data'); type(d.$('searchInput'), '');
  d.$('platformFilter').value = 'zoom'; d.$('platformFilter').dispatchEvent(new d.w.Event('input')); ok(rows() === 2, 'platform filter works');
  d.$('platformFilter').value = 'all'; d.$('platformFilter').dispatchEvent(new d.w.Event('input'));
  const sprint = db.tables.meetings.find(m => m.title === 'Sprint Planning');
  d.w.document.querySelector('[data-action=view][data-id="' + sprint.id + '"]').click(); await wait(50); d.$('detailsComplete').click(); await d.settle();
  ok(sprint.status === 'completed', 'Mark completed from details is saved');
  ok(d.w.__saveErrors === 0, 'no save errors on meetings / upcoming');

  // ---------- History ----------
  for (let i = 0; i < 30; i++) db.tables.history.push({ id: crypto.randomUUID(), user_id: A.id, type: 'joined', meeting_id: null, title: 'Bulk ' + i, platform: 'zoom', created_at: new Date(Date.now() - i * 1000).toISOString() });
  d = await open('/pages/history.html', db); const hrows = () => [...d.w.document.querySelectorAll('#historyBody tr')].filter(r => r.children.length === 4).length;
  ok(hrows() === 20 && !d.$('moreWrap').classList.contains('d-none'), 'history shows 20 rows + Show more');
  d.$('moreBtn').click(); ok(hrows() === 40, 'first Show more reveals the next 20'); d.$('moreBtn').click(); ok(hrows() === mine('history').length && d.$('moreWrap').classList.contains('d-none'), 'second Show more reveals the rest (' + mine('history').length + ') and hides the button');
  d.$('typeFilter').value = 'missed'; d.$('typeFilter').dispatchEvent(new d.w.Event('input')); ok(hrows() === mine('history').filter(h => h.type === 'missed').length && hrows() >= 1, 'event filter works');

  // ---------- Notifications ----------
  const before = mine('notifications').length; d = await open('/pages/notifications.html', db);
  const list = () => d.w.document.querySelectorAll('#notifList [data-action=delete]').length;
  ok(list() === before && before >= 2, 'notifications listed from the server (' + before + ')');
  d.w.document.querySelector('#notifList [data-action=read]').click(); await d.settle();
  ok(mine('notifications').filter(n => n.read).length === 1, 'mark read saved');
  d.$('markAllBtn').click(); await d.settle(); ok(mine('notifications').every(n => n.read), 'mark all read saved');
  d.w.document.querySelector('#notifList [data-action=delete]').click(); await d.settle(); ok(mine('notifications').length === before - 1, 'delete saved');
  d.w.Swal = { fire: () => Promise.resolve({ isConfirmed: true }) }; d.$('clearAllBtn').click(); await wait(50); await d.settle(); ok(mine('notifications').length === 0, 'clear all saved');

  // ---------- Assistant ----------
  d = await open('/pages/assistant.html', db);
  const ask = async text => { d.$('chatInput').value = text; submit(d.w, 'chatForm'); await d.settle(); };
  await ask('Show missed meetings'); await ask('Find my next meeting');
  const chat = mine('chat_messages');
  ok(chat.length === 4 && chat.every(c => /^[0-9a-f-]{36}$/.test(c.id)) && Array.isArray(chat[1].items), 'chat messages saved (4 rows, items stored as data)');
  ok(chat.map(c => c.role).join() === 'user,assistant,user,assistant', 'chat keeps its order');
  d = await open('/pages/assistant.html', db);
  ok(d.w.document.querySelectorAll('#chatLog .bg-gray-800').length === 2, 'chat history is still there after reload');
  d.$('clearChatBtn').click(); await d.settle(); ok(mine('chat_messages').length === 0, 'clear chat removes it from the server');

  // ---------- Setting takes effect ----------
  db.tables.user_settings[0].detection_demo = false;
  d = await open('/pages/dashboard/dashboard.html', db);
  ok(d.$('detectionCard').classList.contains('d-none'), 'detection demo hidden when the saved setting says so');
  ok(d.w.__saveErrors === 0, 'no save errors on the remaining pages');
  console.log(results.pass + ' passed, ' + results.fail + ' failed'); process.exit(0);
})().catch(e => { console.log('TEST CRASH', e); process.exit(1); });
