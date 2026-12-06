import { escapeHtml, isVerified } from "../utils/html.js";

export function Profile({ user, offlineChecklistEnabled, reviews = [], notifications = [], paymentMethods = [], section = "" }) {
  const accountEmail = user.email.endsWith("@borrowit.demo")
    ? ""
    : `<p class="muted">${escapeHtml(user.email)}</p>`;
  return `<h1>Profile</h1>
    <nav class="profile-nav" aria-label="Profile sections">
      ${[
        ["profile-personal","Personal Information"],
        ["profile-picture","Profile Picture"],
        ["account-security","Account Security"],
        ["profile-payments","Payment Methods"],
        ["profile-reviews","Reviews"],
        ["profile-deletion","Privacy"]
      ].map(([id,label]) => `<a class="${section === id ? "active" : ""}" href="#/profile/${id}" data-profile-link="${id}">${label}</a>`).join("")}
    </nav>
    <section class="card narrow-card" id="profile-personal">
    <h2>${escapeHtml(user.name)}</h2>${accountEmail}
    <p>Identity status: ${isVerified(user) ? '<span class="badge amber">Status unavailable</span>' : `<span class="badge amber">${user.verification === "pending" ? "Verification Pending" : "Not Started"}</span>`}</p>
    <div class="notice">Identity verification: ${user.verification === "pending" ? "Pending review" : isVerified(user) ? "Approved by manual demo review" : user.verification === "unsuccessful" ? "Rejected or resubmission required" : "Not submitted"}. Government verification requires an external provider.</div>
    <div class="actions">
      <a class="btn teal" href="#/verify">Identity Verification</a>
      <a class="btn ghost" href="#/disputes">My disputes</a>
      <button class="btn primary" data-action="toggle-offline-checklist">
        ${offlineChecklistEnabled ? "Resume online mode" : "Enable offline checklist support"}
      </button>
    </div>
    <form data-form="update-profile" novalidate>
      <div class="field"><label for="profile-name">Display name</label><input id="profile-name" name="name" maxlength="80" value="${escapeHtml(user.name)}" required></div>
      <div class="error-text" data-error role="alert"></div>
      <button class="btn teal">Save profile</button>
    </form>
    <section class="card" id="profile-picture">
      <h2>Profile Picture</h2>
      <div class="profile-picture-preview">${user.profilePhoto ? `<img class="profile-large" src="${escapeHtml(user.profilePhoto)}" alt="Current profile picture">` : `<img class="profile-large" src="./img/profile/default/avatar.svg" alt="Default avatar">`}</div>
      <form data-form="update-profile-picture" novalidate>
        <div class="field"><label for="profile-picture">Upload JPEG, PNG or WebP</label><input id="profile-picture" name="profilePhoto" type="file" accept="image/jpeg,image/png,image/webp"></div>
        <div class="error-text" data-error role="alert"></div>
        <div class="actions"><button class="btn teal">Save picture</button><button class="btn ghost" type="button" data-action="remove-profile-picture">Remove picture</button></div>
      </form>
    </section>
    <section class="card" id="account-security">
      <h2>Account Security</h2>
      <p class="muted">Email status: ${user.emailVerified ? "Verified" : "Not verified"}</p>
      ${user.emailVerified ? "" : '<button class="btn ghost" type="button" data-action="resend-email-verification">Send verification email</button>'}
      <form data-form="change-password" novalidate>
        <div class="field"><label for="current-password">Current password</label><input id="current-password" name="currentPassword" type="password" autocomplete="current-password" required></div>
        <div class="field"><label for="new-password">New password</label><input id="new-password" name="newPassword" type="password" autocomplete="new-password" minlength="8" required></div>
        <div class="error-text" data-error role="alert"></div>
        <button class="btn teal">Change password</button>
      </form>
    </section>
    <section class="card" id="profile-payments">
      <h2>Payment Methods</h2>
      <p class="muted small">Payment methods currently use a demo/sandbox workflow.</p>
      <p class="muted">Add masked sample details only. No real card or bank information is accepted.</p>
      <form data-form="add-test-card" novalidate>
        <div class="field"><label for="payment-password">Account password</label><input id="payment-password" name="paymentPassword" type="password" autocomplete="current-password" required></div>
        <div class="field"><label for="test-cardholder">Cardholder name</label><input id="test-cardholder" name="cardholderName" maxlength="80" required></div>
        <div class="field"><label for="test-card-number">Card number</label><input id="test-card-number" name="cardNumber" inputmode="numeric" autocomplete="off" maxlength="23" placeholder="4242 4242 4242 4242" required></div>
        <div class="two-col">
          <div class="field"><label for="test-card-month">Expiry month</label><input id="test-card-month" name="expiryMonth" inputmode="numeric" maxlength="2" placeholder="12" required></div>
          <div class="field"><label for="test-card-year">Expiry year</label><input id="test-card-year" name="expiryYear" inputmode="numeric" maxlength="4" placeholder="2030" required></div>
        </div>
        <div class="field"><label for="test-card-cvv">CVV</label><input id="test-card-cvv" name="cvv" type="password" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="123" required></div>
        <div class="field"><label for="test-card-address">Billing address</label><input id="test-card-address" name="billingAddress" maxlength="200"></div>
        <div class="two-col">
          <div class="field"><label for="test-card-city">City</label><input id="test-card-city" name="city" maxlength="80" required></div>
          <div class="field"><label for="test-card-province">Province/state</label><input id="test-card-province" name="province" maxlength="80" required></div>
        </div>
        <div class="two-col">
          <div class="field"><label for="test-card-postal">Postal/ZIP code</label><input id="test-card-postal" name="postalCode" maxlength="20" required></div>
          <div class="field"><label for="test-card-country">Country</label><input id="test-card-country" name="country" maxlength="80" required></div>
        </div>
        <label class="checkline"><input type="checkbox" name="isDefault"><span>Set as default card</span></label>
        <label class="checkline"><input type="checkbox" name="testOnly" required><span>I confirm these are masked demo details</span></label>
        <div class="error-text" data-error role="alert"></div>
        <button class="btn teal">Add card</button>
      </form>
      ${paymentMethods.length ? `<div class="grid">${paymentMethods.map((method) => `<article class="card">
        <p><b>${escapeHtml(method.maskedLabel || `${method.brand || "Card"} •••• •••• •••• ${method.last4 || ""}`)}</b></p>
        <p class="small">${escapeHtml(method.cardholderName || "")} · ${escapeHtml(method.expiry || "")} · ${method.isDefault ? "Default" : "Secondary"}</p>
        <div class="actions">
          ${method.isDefault ? "" : `<button class="btn ghost" type="button" data-action="set-default-card" data-id="${escapeHtml(method.id)}">Set default</button>`}
          <button class="btn ghost" type="button" data-action="edit-card" data-id="${escapeHtml(method.id)}">Edit billing address</button>
          <button class="btn danger" type="button" data-action="remove-card" data-id="${escapeHtml(method.id)}">Remove</button>
        </div>
      </article>`).join("")}</div>` : '<div class="empty">No saved payment methods.</div>'}
    </section>
    <section class="card" id="profile-reviews"><h2>Review history</h2>
    ${reviews.length ? reviews.map((review) => `<article class="card">
      <p><b>${"★".repeat(review.rating)}${"☆".repeat(5 - review.rating)}</b></p>
      <p>${escapeHtml(review.text || "No written feedback.")}</p>
      <p class="small muted">${escapeHtml(review.createdAt)}</p>
    </article>`).join("") : '<div class="empty">No reviews yet.</div>'}</section>
    <section class="card" id="profile-deletion">
      <h2>Account privacy and deletion</h2>
      <p class="small muted">Account profile changes are backed by the shared server. Deletion records and required obligations are retained for one month.</p>
      <button class="btn danger" data-action="delete-account">Request account deletion</button>
    </section>
  </section>`;
}
