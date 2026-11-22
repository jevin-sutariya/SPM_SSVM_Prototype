export function PasswordReset() {
  return `<section class="card auth-card">
    <p class="eyebrow">Account access</p><h1>Password recovery</h1>
    <div class="notice warn">Secure password recovery is not available because BorrowIT does not have an email verification or account recovery service connected. No password has been changed.</div>
    <p class="muted">If you still have access to your account, sign in with your current password. For account recovery, contact your campus BorrowIT administrator.</p>
    <div class="actions"><a class="btn teal" href="#/login">Back to sign in</a><a class="btn ghost" href="#/home">Back to home</a></div>
  </section>`;
}
