/* Sign In page */
MeetFlowUI.onReady(() => {
  if (MeetFlowAuth.currentUser()) { window.location.href = MeetFlowUI.dashboardUrl(); return; }
  const form = document.getElementById('signInForm');
  const button = form.querySelector('button[type="submit"]');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    MeetFlowUI.clearErrors(form);
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    const errors = {};
    if (!email) errors.email = 'Email is required.';
    if (!password) errors.password = 'Password is required.';
    if (Object.keys(errors).length) return MeetFlowUI.showErrors(form, errors);
    button.disabled = true; button.textContent = 'Signing in...';
    const result = await MeetFlowAuth.login(email, password);
    if (!result.ok) { button.disabled = false; button.textContent = 'Sign in'; return MeetFlowUI.showFormAlert(form, result.error); }
    window.location.href = MeetFlowUI.dashboardUrl();
  });
});
