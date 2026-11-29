/* Settings page */
MeetFlowUI.onReady(() => {
  const $ = id => document.getElementById(id);
  const profile = $('profileForm'), password = $('passwordForm');

  function fill() {
    const user = MeetFlowAuth.currentUser(), settings = MeetFlowSettings.get();
    profile.elements.name.value = user.name;
    profile.elements.email.value = user.email;
    $('reminderMinutes').value = String(settings.reminderMinutes);
    $('notifSwitch').checked = settings.inAppNotifications;
    $('detectionSwitch').checked = settings.detectionDemo;
  }
  const confirmAction = (title, text, button) => Swal.fire({ title: title, text: text, icon: 'warning', showCancelButton: true, confirmButtonText: button, confirmButtonColor: '#E11D48' });

  profile.addEventListener('submit', async event => {
    event.preventDefault();
    MeetFlowUI.clearErrors(profile);
    const result = await MeetFlowAuth.updateProfile({ name: profile.elements.name.value });
    if (!result.ok) return MeetFlowUI.showErrors(profile, result.errors);
    MeetFlowUI.renderChrome();
    MeetFlowUI.toast('Profile saved');
  });

  password.addEventListener('submit', async event => {
    event.preventDefault();
    MeetFlowUI.clearErrors(password);
    const f = password.elements;
    const result = await MeetFlowAuth.changePassword(f.current.value, f.password.value, f.confirm.value);
    if (!result.ok) return MeetFlowUI.showErrors(password, result.errors);
    password.reset();
    MeetFlowUI.toast('Password updated');
  });

  // Preferences save as soon as they change
  $('reminderMinutes').addEventListener('change', () => { MeetFlowSettings.update({ reminderMinutes: Number($('reminderMinutes').value) }); MeetFlowUI.toast('Preference saved'); });
  $('notifSwitch').addEventListener('change', () => { MeetFlowSettings.update({ inAppNotifications: $('notifSwitch').checked }); MeetFlowUI.toast('Preference saved'); });
  $('detectionSwitch').addEventListener('change', () => { MeetFlowSettings.update({ detectionDemo: $('detectionSwitch').checked }); MeetFlowUI.toast('Preference saved'); });

  $('exportBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(MeetFlowSettings.exportData(), null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'meetflow-data.json';
    link.click();
    URL.revokeObjectURL(link.href);
  });
  $('resetBtn').addEventListener('click', () => {
    confirmAction('Reset to sample data?', 'Your meetings, history and notifications will be replaced.', 'Reset').then(async result => {
      if (result.isConfirmed) { MeetFlowSettings.resetSampleData(); await MeetFlowStorage.flush(); MeetFlowUI.toast('Sample data restored'); }
    });
  });
  $('deleteAccountBtn').addEventListener('click', () => {
    confirmAction('Delete your account?', 'This removes your profile and all your data from this browser.', 'Delete account').then(async result => {
      if (!result.isConfirmed) return;
      const outcome = await MeetFlowAuth.deleteAccount();
      if (outcome.ok) window.location.href = MeetFlowUI.signInUrl();
      else MeetFlowUI.toast('Could not delete the account: ' + outcome.error, 'error');
    });
  });
  fill();
});
