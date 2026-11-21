import { escapeHtml, isVerified } from "../utils/html.js";

export function Profile({ user, prototypeOffline }) {
  return `<h1>Profile</h1><section class="card narrow-card">
    <h2>${escapeHtml(user.name)}</h2><p class="muted">${escapeHtml(user.email)}</p>
    <p>Identity status: ${isVerified(user) ? '<span class="badge">✓ Verified</span>' : `<span class="badge amber">${escapeHtml(user.verification)}</span>`}</p>
    <div class="notice">Identity verification is simulated for this prototype. No government ID, selfie, or identity document is requested or processed.</div>
    <div class="actions">
      <a class="btn teal" href="#/verify">Manage simulated verification</a>
      <a class="btn ghost" href="#/disputes">My disputes</a>
      <a class="btn ghost" href="#/support">Admin/support demo</a>
      <button class="btn primary" data-action="toggle-prototype-offline">
        ${prototypeOffline ? "Go back online (prototype)" : "Simulate offline mode"}
      </button>
    </div>
    <p class="small muted" style="margin-top:18px">Password reset is simulated locally. Passwords are stored only as salted hashes. Real account recovery and data management are outside this prototype.</p>
    <button class="btn danger" data-action="logout">Log out</button>
  </section>`;
}
