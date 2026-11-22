export function Register() {
  return `<section class="card auth-card">
    <p class="eyebrow">Join your campus community</p><h1>Create an account</h1>
    <div class="notice">Choose a strong password that you do not use on other sites. Your account details are saved in this browser.</div>
    <form data-form="register" novalidate>
      <div class="field"><label for="register-name">Full name</label><input id="register-name" name="name" autocomplete="name" maxlength="80" required></div>
      <div class="field"><label for="register-email">Email</label><input id="register-email" name="email" type="email" autocomplete="email" required></div>
      <div class="field"><label for="register-password">Password</label><input id="register-password" name="password" type="password" minlength="8" autocomplete="new-password" required><small>At least 8 characters with a letter and a number.</small></div>
      <div class="error-text" data-error role="alert"></div>
      <div class="actions"><button class="btn teal">Create account</button><a class="btn ghost" href="#/login">Back to login</a></div>
    </form>
  </section>`;
}
