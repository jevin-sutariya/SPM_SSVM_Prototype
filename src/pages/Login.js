export function Login() {
  return `<section class="card auth-card">
    <p class="eyebrow">Welcome back</p><h1>Log in to BorrowIT</h1>
    <form data-form="login" novalidate>
      <div class="field"><label for="login-email">Email</label><input id="login-email" name="email" type="email" autocomplete="username" required></div>
      <div class="field"><label for="login-password">Password</label><input id="login-password" name="password" type="password" autocomplete="current-password" required></div>
      <div class="error-text" data-error role="alert"></div>
      <div class="actions"><button class="btn teal">Log in</button><a class="btn ghost" href="#/reset">Reset password on this device</a></div>
    </form>
    <div class="actions"><a class="btn primary" href="#/register">Create account</a><a class="btn ghost" href="#/home">Back to home</a></div>
  </section>`;
}
