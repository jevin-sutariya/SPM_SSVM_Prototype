import { DEMO_PASSWORD } from "../utils/constants.js";
import { escapeHtml } from "../utils/html.js";

export function Home({ state }) {
  const accounts = state.users.filter((user) => user.email.endsWith("@borrowit.demo"));
  return `<section class="hero card">
    <p class="eyebrow">Campus sharing, made simple</p>
    <h1>Borrow what you need.<br><span>Share what you have.</span></h1>
    <p>Find trusted items from your campus community. Borrow or rent gear, coordinate handovers, and keep every booking in one place.</p>
    <div class="actions"><a class="btn primary" href="#/login">Sign in</a><a class="btn ghost" href="#/register">Create account</a></div>
  </section>
  <div class="grid feature-grid">
    <article class="card"><h2>Verified community</h2><p class="muted">Every demo account can complete simulated campus verification.</p></article>
    <article class="card"><h2>Clear handovers</h2><p class="muted">Private exchange codes and checklists support both pickup and return.</p></article>
    <article class="card"><h2>Transparent totals</h2><p class="muted">Rental fees, service fees, refundable deposits, and settlements are shown separately.</p></article>
  </div>
  <section class="notice">
    <b>Demo sign-in</b><br>
    ${accounts.map((user) => `${escapeHtml(user.name)} · ${escapeHtml(user.email)}${user.passwordChanged ? " · password changed" : ""}`).join("<br>")}
    <br>${accounts.some((user) => !user.passwordChanged) ? `Default password for unchanged seed accounts: <code>${DEMO_PASSWORD}</code>.` : "Use the password you set."}
    Password changes are hashed locally and are not displayed or stored in plaintext.
  </section>`;
}
