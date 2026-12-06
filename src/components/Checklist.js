import { CATEGORY_CHECKLIST_LABELS, CHECKLIST_LABELS } from "../utils/constants.js";
import { escapeHtml } from "../utils/html.js";

export function ExchangeCodes(booking, phase, role) {
  const exchange = booking[`${phase}Exchange`];
  const codes = booking[`${phase}Codes`];
  const otherRole = role === "owner" ? "borrower" : "owner";
  const complete = exchange[role];
  const both = exchange.owner && exchange.borrower;
  const phaseTitle = phase === "pickup" ? "Pickup" : "Return";
  if (!codes) return `<div class="notice">The ${phaseTitle.toLowerCase()} code exchange has not started yet.</div>`;
  return `<section class="card">
    <h2>${phaseTitle} code exchange</h2>
    <div class="notice">Show only your private code to the other person. Do not send it to the other party in advance.</div>
    <div class="codes">
      <div class="code-box"><div class="small">Your ${role} code</div><div class="code">${escapeHtml(codes[role])}</div><div class="small">Share this code in person only.</div></div>
      <div class="code-box">
        <form data-form="exchange-code" data-id="${escapeHtml(booking.id)}" data-phase="${phase}" novalidate>
          <label class="small" for="code-${phase}">Enter the ${otherRole}'s code</label>
          <input id="code-${phase}" class="code-input" name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="6-digit code" required ${complete ? "disabled" : ""}>
          <div class="error-text" data-error role="alert"></div>
          <button class="btn teal" style="margin-top:8px" ${complete ? "disabled" : ""}>${complete ? "Code confirmed ✓" : "Confirm code"}</button>
        </form>
      </div>
    </div>
    <p class="small">${both ? "Both codes confirmed. The checklist is unlocked." : `Your confirmation: ${complete ? "complete" : "waiting"} · Other party: ${exchange[otherRole] ? "complete" : "waiting"}`}</p>
  </section>`;
}

export function ConditionChecklist(booking, phase, role) {
  const listingCategory = booking.listingSnapshot?.category;
  const labels = CATEGORY_CHECKLIST_LABELS[listingCategory] || CHECKLIST_LABELS;
  const unlocked = booking[`${phase}Exchange`].owner && booking[`${phase}Exchange`].borrower;
  if (!unlocked) return `<div class="notice">Complete the two-person code exchange to unlock the ${phase} checklist.</div>`;
  const confirmed = booking[`${phase}Confirmed`][role];
  const checks = booking[`${phase}Checks`][role] || {};
  const allChecked = CHECKLIST_LABELS.every((_, index) => checks[index]);
  const incompleteAllowed = phase === "return" &&
    ["damage", "missing-accessories"].includes(booking.condition);
  const evidence = booking[`${phase}Evidence`] || [];
  return `<form class="card" data-form="complete-checklist" data-id="${escapeHtml(booking.id)}" data-phase="${phase}" data-incomplete-allowed="${incompleteAllowed}" novalidate>
    <h2>${phase === "pickup" ? "Pickup condition checklist" : "Return condition checklist"}</h2>
    <p class="small muted">Both parties complete their own checklist. At least one clear photo is required.</p>
    <div class="notice warn" data-incomplete-notice ${incompleteAllowed ? "" : "hidden"}>Unchecked items will be marked as needing review. Both participants can submit this return checklist.</div>
    ${labels.map((label, index) => {
      const warning = incompleteAllowed && !checks[index];
      return `<label class="checkline ${warning ? "warning" : ""}" data-checkline="${index}">
        <input type="checkbox" name="check-${index}" ${checks[index] ? "checked" : ""} ${confirmed ? "disabled" : ""}>
        <span>${escapeHtml(label)}</span><small class="check-warning" ${warning ? "" : "hidden"}>Needs review</small>
      </label>`;
    }).join("")}
    <div class="field"><label>${phase === "pickup" ? "Pickup condition photos" : "Return condition photos"}</label>
      <input type="file" name="evidence" accept="image/*" multiple ${confirmed ? "disabled" : ""}>
      <small>Images are resized before local storage.</small>
      <div class="evidence-preview" data-phase-image-preview>${evidence.map((photo) => `<img class="evidence" src="${escapeHtml(photo)}" alt="${phase} condition evidence">`).join("")}</div>
    </div>
    ${phase === "return" && role === "owner" ? `<div class="field"><label for="return-condition">Owner's condition decision</label><select id="return-condition" name="condition" ${confirmed ? "disabled" : ""}>
      <option value="acceptable" ${booking.condition === "acceptable" ? "selected" : ""}>Returned in acceptable condition</option>
      <option value="damage" ${booking.condition === "damage" ? "selected" : ""}>Report item damage</option>
      <option value="missing-accessories" ${booking.condition === "missing-accessories" ? "selected" : ""}>Report missing accessories</option>
    </select></div>` : ""}
    ${phase === "pickup" ? `<div class="field"><label for="pickup-notes">Pickup notes (optional)</label><textarea id="pickup-notes" name="pickupNotes" maxlength="500" ${confirmed ? "disabled" : ""}>${escapeHtml(booking.pickupNotes || "")}</textarea></div>` : ""}
    ${phase === "return" ? `<div class="field"><label for="return-notes">Return notes (optional)</label><textarea id="return-notes" name="returnNotes" maxlength="500" ${confirmed ? "disabled" : ""}>${escapeHtml(booking.returnNotes || "")}</textarea></div>` : ""}
    <div class="error-text" data-error role="alert"></div>
    <div class="actions"><button class="btn teal" ${confirmed || (!allChecked && !incompleteAllowed) ? "disabled" : ""}>${confirmed ? "Checklist confirmed ✓" : "Save checklist and confirm"}</button></div>
    <div class="small muted">${booking[`${phase}Confirmed`].owner ? "Owner confirmed" : "Owner not confirmed"} · ${booking[`${phase}Confirmed`].borrower ? "Borrower confirmed" : "Borrower not confirmed"}</div>
  </form>`;
}
