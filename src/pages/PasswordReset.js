export function PasswordReset() {
  return `<section class="card auth-card">
    <p class="eyebrow">Account access</p><h1>Password recovery</h1>
    <div class="notice warn">Email recovery is currently unavailable until a recovery email provider is configured. No password will be changed from this form.</div>
    <form data-form="reset-request" novalidate>
      <div class="field"><label for="reset-email">Account email</label><input id="reset-email" name="email" type="email" autocomplete="email" required></div>
      <div class="error-text" data-error role="alert"></div>
      <button class="btn teal">Request password reset</button>
    </form>
    <div class="actions"><a class="btn teal" href="#/login">Back to sign in</a><a class="btn ghost" href="#/home">Back to home</a></div>
  </section>`;
}
