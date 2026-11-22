import { escapeHtml, isVerified } from "../utils/html.js";

export function Verification({ user }) {
  const status = user.verification === "pending"
    ? "Verification Pending"
    : user.verification === "unsuccessful"
      ? "Verification Unsuccessful"
      : isVerified(user) ? "Verification status unavailable" : "Not Started";
  return `<section class="card narrow-card">
    <p class="eyebrow">A safer campus community</p>
    <h1>Identity Verification</h1>
    <p>Identity verification helps maintain a trusted campus community and supports safer borrowing and lending.</p>
    <div class="notice">Current status: <b>${escapeHtml(status)}</b></div>
    <div class="notice warn">Secure identity verification is not currently available in BorrowIT. This page does not collect or transmit documents. Please do not upload an identity document or selfie here.</div>
    <ol class="verification-steps" aria-label="Identity verification steps">
      <li class="current"><span>1</span><div><b>Government-issued ID</b><small>Use a current, unexpired photo ID with your name and photo clearly visible.</small></div></li>
      <li><span>2</span><div><b>Selfie</b><small>Be prepared to take a clear, well-lit selfie without sunglasses or face coverings.</small></div></li>
      <li><span>3</span><div><b>Review</b><small>Your verification status will update after a secure review is available.</small></div></li>
    </ol>
    <section class="verification-panel upload-panel" aria-disabled="true">
      <h2>Government-issued ID</h2>
      <p class="muted">A secure upload area will be available when identity verification is enabled.</p>
      <label class="field">Upload photo ID<input type="file" accept="image/*" disabled aria-label="Government-issued photo ID upload unavailable"></label>
    </section>
    <section class="verification-panel upload-panel" aria-disabled="true">
      <h2>Selfie verification</h2>
      <p class="muted">A secure capture or upload option will be available when identity verification is enabled.</p>
      <label class="field">Upload a selfie<input type="file" accept="image/*" disabled aria-label="Selfie upload unavailable"></label>
    </section>
    <div class="actions"><a class="btn ghost" href="#/profile">Back to profile</a></div>
  </section>`;
}
