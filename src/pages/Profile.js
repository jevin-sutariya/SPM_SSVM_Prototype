import { escapeHtml, isVerified } from "../utils/html.js";

export function Profile({ user, offlineChecklistEnabled }) {
  const accountEmail = user.email.endsWith("@borrowit.demo")
    ? ""
    : `<p class="muted">${escapeHtml(user.email)}</p>`;
  return `<h1>Profile</h1><section class="card narrow-card">
    <h2>${escapeHtml(user.name)}</h2>${accountEmail}
    <p>Identity status: ${isVerified(user) ? '<span class="badge amber">Status unavailable</span>' : `<span class="badge amber">${user.verification === "pending" ? "Verification Pending" : "Not Started"}</span>`}</p>
    <div class="notice">Identity verification is not currently available. You can review the requirements without submitting personal documents.</div>
    <div class="actions">
      <a class="btn teal" href="#/verify">Identity Verification</a>
      <a class="btn ghost" href="#/disputes">My disputes</a>
      <a class="btn ghost" href="#/support">Dispute review</a>
      <button class="btn primary" data-action="toggle-offline-checklist">
        ${offlineChecklistEnabled ? "Resume online mode" : "Enable offline checklist support"}
      </button>
    </div>
    <p class="small muted" style="margin-top:18px">Account details and password changes are saved in this browser. Email-based account recovery is not available.</p>
    <button class="btn danger" data-action="logout">Log out</button>
  </section>`;
}
