import { escapeHtml } from "../utils/html.js";

export function Login({ state }) {
  const accounts = state.users.filter((user) => user.email.endsWith("@borrowit.demo"));
  return `<section class="card auth-card">
    <p class="eyebrow">Welcome back</p><h1>Log in to BorrowIT</h1>
    <form data-form="login" novalidate>
      <div class="field"><label for="login-email">Email</label><input id="login-email" name="email" type="email" autocomplete="username" required></div>
      <div class="field"><label for="login-password">Password</label><input id="login-password" name="password" type="password" autocomplete="current-password" required></div>
      <div class="error-text" data-error role="alert"></div>
      <div class="actions"><button class="btn teal">Log in</button><a class="btn ghost" href="#/reset">Forgot password?</a></div>
    </form>
    <div class="notice" id="demo-account-info"><b>Demo accounts</b><br>
      ${accounts.map((user) => `${escapeHtml(user.email)}${user.passwordChanged ? " · password changed" : ""}`).join("<br>")}
      <br>${accounts.some((user) => !user.passwordChanged) ? 'Default password for unchanged seed accounts: <code>BorrowIT1</code>.' : "Use the password you set."}
      If you reset a password, use the new password you just chose.
    </div>
    <div class="actions"><a class="btn primary" href="#/register">Create account</a><a class="btn ghost" href="#/home">Back to home</a></div>
  </section>`;
}
