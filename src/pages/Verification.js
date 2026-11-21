import { escapeHtml, isVerified } from "../utils/html.js";

export function Verification({ user }) {
  const steps = user.verificationSteps || {};
  const emailComplete = Boolean(steps.email);
  const idComplete = Boolean(steps.governmentId);
  const selfieComplete = Boolean(steps.selfie);
  const stepNumber = !emailComplete ? 1 : !idComplete ? 2 : !selfieComplete ? 3 : 4;
  return `<section class="card narrow-card">
    <h1>Identity verification</h1>
    <p>Complete this guided prototype process before listing or requesting items. No government ID or selfie is sent to a provider or saved in LocalStorage.</p>
    <div class="notice">Current status: <b>${escapeHtml(user.verification)}</b>${user.verificationMethod ? ` · ${escapeHtml(user.verificationMethod)}` : ""}</div>
    <ol class="verification-steps" aria-label="Verification progress">
      <li class="${emailComplete ? "complete" : stepNumber === 1 ? "current" : ""}"><span>1</span><div><b>Email</b><small>${emailComplete ? "Verified" : "Verify account email"}</small></div></li>
      <li class="${idComplete ? "complete" : stepNumber === 2 ? "current" : ""}"><span>2</span><div><b>Government ID</b><small>${idComplete ? "Prototype submitted" : "Add a demo preview"}</small></div></li>
      <li class="${selfieComplete ? "complete" : stepNumber === 3 ? "current" : ""}"><span>3</span><div><b>Selfie</b><small>${selfieComplete ? "Prototype submitted" : "Add a demo preview"}</small></div></li>
      <li class="${isVerified(user) ? "complete" : stepNumber === 4 ? "current" : ""}"><span>4</span><div><b>Review</b><small>${isVerified(user) ? "Verified" : "Complete simulation"}</small></div></li>
    </ol>

    ${!emailComplete ? `<section class="verification-panel">
      <p class="eyebrow">Step 1 of 4</p><h2>Verify your email</h2>
      <p class="muted">A demo verification email is sent to <b>${escapeHtml(user.email)}</b>. It verifies automatically after five seconds, or you can select the demo verify button.</p>
      ${steps.emailSent ? `<div class="notice good"><b>Demo email sent</b><br><span data-email-countdown>5</span> seconds until automatic verification.</div>
        <button class="btn teal" data-action="verify-email">Verify email now</button>` :
        `<button class="btn teal" data-action="verify-email-send">Send demo verification email</button>`}
    </section>` : ""}

    ${emailComplete && !idComplete ? `<section class="verification-panel">
      <p class="eyebrow">Step 2 of 4</p><h2>Government ID simulation</h2>
      <p class="muted">Upload a clearly fake or blurred image for preview only. Do not upload a real identity document.</p>
      <form data-form="verify-government-id" novalidate>
        <div class="field"><label for="demo-government-id">Demo government-ID image</label><input id="demo-government-id" type="file" name="governmentId" accept="image/*" required><div class="evidence-preview" data-verification-preview></div></div>
        <label class="checkline"><input type="checkbox" name="simulationConsent" required><span>I understand this is a prototype and no real identity document is being processed.</span></label>
        <div class="error-text" data-error role="alert"></div>
        <button class="btn teal" disabled data-action-invalid="government-id">Continue with demo ID</button>
      </form>
    </section>` : ""}

    ${emailComplete && idComplete && !selfieComplete ? `<section class="verification-panel">
      <p class="eyebrow">Step 3 of 4</p><h2>Selfie simulation</h2>
      <p class="muted">Upload a demo selfie or an obviously fake self-image. Do not use or provide a real photo.</p>
      <form data-form="verify-selfie" novalidate>
        <div class="field"><label for="demo-selfie">Demo selfie image</label><input id="demo-selfie" type="file" name="selfie" accept="image/*" required><div class="evidence-preview" data-verification-preview></div></div>
        <label class="checkline"><input type="checkbox" name="simulationConsent" required><span>I understand this selfie is a simulation and will not be stored.</span></label>
        <div class="error-text" data-error role="alert"></div>
        <button class="btn teal" disabled data-action-invalid="selfie">Submit demo selfie</button>
      </form>
    </section>` : ""}

    ${emailComplete && idComplete && selfieComplete && !isVerified(user) ? `<section class="verification-panel">
      <p class="eyebrow">Step 4 of 4</p><h2>Final demo review</h2>
      <div class="notice warn">The simulated submission is pending review. Complete the final step below to finish the prototype verification.</div>
      <button class="btn teal" data-action="verify-approve">Complete demo verification</button>
    </section>` : ""}

    ${isVerified(user) ? `<div class="notice good">Demo identity verification complete. Your profile and eligible listings display the verified badge.</div>
      <button class="btn ghost" data-action="verify-reset">Reset verification demo</button>` : ""}
    ${!isVerified(user) ? `<div class="notice">
      <b>Fast prototype option</b><br>
      For testing only, this button skips the guided steps and completes automatic verification.
      <div class="actions"><button class="btn primary" data-action="verify-auto">Automatic verification demo</button></div>
    </div>` : ""}
    <div class="actions"><a class="btn ghost" href="#/profile">Back to profile</a></div>
  </section>`;
}
