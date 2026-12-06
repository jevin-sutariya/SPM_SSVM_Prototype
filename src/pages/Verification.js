import { escapeHtml, isVerified } from "../utils/html.js";

export function Verification({ user, onboarding = false, draft = null }) {
  const status = user.verification === "pending"
    ? "Verification Pending"
    : user.verification === "unsuccessful"
      ? "Verification Unsuccessful"
      : isVerified(user) ? "Verification status unavailable" : "Not Started";
  if (onboarding) {
    return `<section class="card narrow-card onboarding-card">
      <p class="eyebrow">Complete required onboarding</p>
      <h1>Government Identification</h1>
      <p>Verify your email and submit dummy identity information for manual review. Your selfie will be used only as your default profile picture after submission.</p>
      <div class="notice">Email status: <b>${user.emailVerified ? "Verified" : "Not verified"}</b></div>
      ${user.emailVerified ? "" : '<button class="btn ghost" type="button" data-action="resend-email-verification">Send verification email</button>'}
      ${draft?.status ? `<div class="notice good">A saved draft is available. Review it below before submitting.</div>` : ""}
      <form data-form="identity-submit" novalidate>
        <div class="field"><label for="identity-name">Person's full name</label><input id="identity-name" name="fullName" maxlength="80" value="${escapeHtml(draft?.fullName || "")}" required></div>
        <div class="field"><label for="identity-document-type">Government ID type</label><select id="identity-document-type" name="documentType" required>
          <option value="">Choose document type</option>
          ${["Passport","National ID","National identity card","Driver's licence","Other supported government identification"].map((type) => `<option ${draft?.documentType === type ? "selected" : ""}>${escapeHtml(type)}</option>`).join("")}
        </select></div>
        <div class="field"><label for="identity-last4">Final 4 digits of the mock document number</label><input id="identity-last4" name="documentNumberLast4" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" value="${escapeHtml(draft?.documentNumberLast4 || "")}" required></div>
        <div class="field"><label for="identity-front">Identification front</label><input id="identity-front" name="documentFront" type="file" accept="image/jpeg,image/png,image/webp" required></div>
        ${draft?.documentFront ? `<div class="evidence-preview"><img class="evidence" src="${escapeHtml(draft.documentFront)}" alt="Saved identification front preview"></div>` : ""}
        ${draft?.documentFront ? `<input type="hidden" name="draftDocumentFront" value="${escapeHtml(draft.documentFront)}">` : ""}
        <div class="field"><label for="identity-back">Identification back, if applicable</label><input id="identity-back" name="documentBack" type="file" accept="image/jpeg,image/png,image/webp"></div>
        ${draft?.documentBack ? `<div class="evidence-preview"><img class="evidence" src="${escapeHtml(draft.documentBack)}" alt="Saved identification back preview"></div>` : ""}
        <div class="field"><label for="identity-face">Separate selfie</label><input id="identity-face" name="facePhoto" type="file" accept="image/jpeg,image/png,image/webp" required></div>
        ${draft?.facePhoto ? `<div class="evidence-preview"><img class="profile-large" src="${escapeHtml(draft.facePhoto)}" alt="Saved selfie preview"></div>` : ""}
        ${draft?.facePhoto ? `<input type="hidden" name="draftFacePhoto" value="${escapeHtml(draft.facePhoto)}">` : ""}
        <label class="checkline"><input type="checkbox" name="mockIdentity" required><span>I confirm this is mock identity evidence for this demo</span></label>
        <div class="error-text" data-error role="alert"></div>
        <div class="actions"><button class="btn teal" type="button" data-action="save-identity-draft">Save draft</button><button class="btn primary">Submit for Review</button><button class="btn ghost" type="button" data-action="logout">Sign out</button></div>
      </form>
    </section>`;
  }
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
    ${!isVerified(user) ? `<form data-form="identity-submit" novalidate>
      <h2>Controlled test identity submission</h2>
      <p class="muted">Use mock/test identity details only. This demo does not connect to a government verification provider.</p>
      <div class="field"><label for="identity-name">Person's full name</label><input id="identity-name" name="fullName" maxlength="80" required></div>
      <div class="field"><label for="identity-document-type">Document type</label><select id="identity-document-type" name="documentType" required>
        <option value="">Choose document type</option><option>Passport</option><option>National identity card</option><option>Driver's licence</option>
      </select></div>
      <div class="field"><label for="identity-last4">Mock document number, final 4 digits</label><input id="identity-last4" name="documentNumberLast4" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" required></div>
      <div class="field"><label for="identity-front">Identification front</label><input id="identity-front" name="documentFront" type="file" accept="image/jpeg,image/png,image/webp"></div>
      <div class="field"><label for="identity-back">Identification back, when applicable</label><input id="identity-back" name="documentBack" type="file" accept="image/jpeg,image/png,image/webp"></div>
      <div class="field"><label for="identity-face">Face/selfie photo</label><input id="identity-face" name="facePhoto" type="file" accept="image/jpeg,image/png,image/webp"></div>
      <label class="checkline"><input type="checkbox" name="mockIdentity" required><span>I confirm this is mock/test identity evidence only</span></label>
      <div class="error-text" data-error role="alert"></div>
      <button class="btn teal">Submit for manual review</button>
    </form>` : ""}
  </section>`;
}
