export function PasswordReset() {
  return `<section class="card auth-card">
    <h1>Reset your password</h1>
    <p class="muted">Choose a new password for a demo account. No email will be sent.</p>
    <form data-form="reset-password" novalidate>
      <div class="field"><label for="reset-email">Email</label><input id="reset-email" name="email" type="email" autocomplete="username" required></div>
      <div class="field"><label for="reset-password">New password</label><input id="reset-password" name="password" type="password" minlength="8" autocomplete="new-password" required><small>At least 8 characters with a letter and a number.</small></div>
      <div class="error-text" data-error role="alert"></div>
      <div class="actions"><button class="btn teal">Reset password</button><a class="btn ghost" href="#/login">Back to login</a></div>
    </form>
  </section>`;
}
