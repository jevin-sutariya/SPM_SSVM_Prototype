import { escapeHtml, isVerified } from "../utils/html.js";

export function Verification({ user }) {
  return `<section class="card narrow-card">
    <h1>Identity verification</h1>
    <p>Verification gates listing and booking actions. This is a prototype simulation only; no government ID, selfie, or identity document is requested or processed.</p>
    <div class="notice">Current status: <b>${escapeHtml(user.verification)}</b>${user.verificationMethod ? ` · ${escapeHtml(user.verificationMethod)}` : ""}</div>
    <div class="actions">
      <button class="btn teal" data-action="verify-auto">Use automatically verified demo account</button>
      <button class="btn primary" data-action="verify-manual">Simulate manual verification (pending)</button>
    </div>
    ${user.verification === "pending" ? `<div class="notice warn">Manual demo review is pending. You can complete the simulated review below.</div><button class="btn teal" data-action="verify-approve">Complete demo verification</button>` : ""}
    ${isVerified(user) ? '<div class="notice good">Your profile and eligible listings display the verified badge.</div>' : ""}
    <div class="actions"><a class="btn ghost" href="#/profile">Back to profile</a></div>
  </section>`;
}
