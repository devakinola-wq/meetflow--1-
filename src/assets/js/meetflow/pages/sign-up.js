/* Sign Up page */
MeetFlowUI.onReady(() => {
  if (MeetFlowAuth.currentUser()) { window.location.href = MeetFlowUI.dashboardUrl(); return; }
  const form = document.getElementById('signUpForm');
  const button = form.querySelector('button[type="submit"]');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    MeetFlowUI.clearErrors(form);
    button.disabled = true; button.textContent = 'Creating account...';
    const f = form.elements;
    const result = await MeetFlowAuth.register({ name: f.name.value, email: f.email.value, password: f.password.value, confirm: f.confirm.value });
    if (!result.ok) {
      button.disabled = false; button.textContent = 'Create account';
      if (result.errors.general) MeetFlowUI.showFormAlert(form, result.errors.general);
      return MeetFlowUI.showErrors(form, result.errors);
    }
    if (result.needsConfirmation) { button.textContent = 'Check your email'; return MeetFlowUI.showFormAlert(form, 'Almost done! Open the confirmation email we sent, then sign in.'); }
    window.location.href = MeetFlowUI.dashboardUrl();
  });
});
