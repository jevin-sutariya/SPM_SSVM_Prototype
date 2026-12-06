import { DISPUTE_KINDS } from "../utils/constants.js";
import { depositStatusLabel, escapeHtml, money } from "../utils/html.js";
import { StatusBadge } from "../components/StatusBadge.js";

export function DisputeForm({ state, bookingId }) {
  const booking = state.bookings.find((item) => item.id === bookingId);
  if (!booking || ![booking.borrowerId, booking.ownerId].includes(state.currentUserId)) {
    return '<div class="empty">Booking not found or you do not have access.</div>';
  }
  return `<section class="card narrow-card"><h1>Open a dispute</h1>
    <p class="muted">Pickup and return checklists and photos already saved for this booking will be attached automatically.</p>
    <form data-form="create-dispute" data-id="${escapeHtml(booking.id)}" novalidate>
      <div class="field"><label for="dispute-category">Dispute category</label><select id="dispute-category" name="category" required>
        ${DISPUTE_KINDS.map((kind) => `<option value="${escapeHtml(kind)}">${escapeHtml(kind)}</option>`).join("")}
      </select></div>
      <div class="field"><label for="dispute-description">Description</label><textarea id="dispute-description" name="description" maxlength="1200" required placeholder="Describe what happened and what resolution you are requesting."></textarea></div>
      <div class="field"><label for="dispute-evidence">Additional photo evidence (optional)</label><input id="dispute-evidence" type="file" name="evidence" accept="image/*" multiple><div class="evidence-preview" data-evidence-preview></div></div>
      <div class="error-text" data-error role="alert"></div>
      <div class="actions"><button class="btn danger">Submit dispute</button><a class="btn ghost" href="#/booking/${encodeURIComponent(booking.id)}">Cancel</a></div>
    </form>
  </section>`;
}

export function Disputes({ state }) {
  const rows = state.disputes.filter((dispute) =>
    dispute.borrowerId === state.currentUserId || dispute.ownerId === state.currentUserId
  );
  if (!rows.length) return `<h1>My disputes</h1><div class="empty">No disputes. You can open one from any of your booking details.</div>`;
  return `<h1>My disputes</h1><p class="muted">Dispute evidence and case status remain visible to both booking participants. BorrowIT does not hold funds.</p>
    <div class="grid">${rows.map((dispute) => `<article class="card">
      <div class="item-title-row"><h2>${escapeHtml(dispute.itemName)}</h2>${StatusBadge(dispute.status === "Resolved" ? "done" : "disputed", dispute.status)}</div>
      <p><b>${escapeHtml(dispute.category)}</b></p><p class="small">${escapeHtml(dispute.description)}</p>
      <p class="small muted">Security deposit ${money(dispute.depositAmount)} · ${escapeHtml(depositStatusLabel(dispute.depositStatus))} · ${dispute.evidence.length} evidence photo(s) · checklist evidence attached</p>
      ${dispute.evidence.map((photo) => `<img class="evidence" src="${escapeHtml(photo)}" alt="Dispute evidence">`).join("")}
      <a class="btn ghost" href="#/booking/${encodeURIComponent(dispute.bookingId)}">View booking</a>
    </article>`).join("")}</div>`;
}

export function Support({ state } = {}) {
  const user = state?.users?.find((entry) => entry.id === state.currentUserId);
  const authorized = user?.role === "support" || user?.role === "admin";
  if (!authorized) {
    return `<section class="card narrow-card">
      <h1>Dispute review</h1>
      <div class="notice warn">Restricted: this area is available only to authorized support staff.</div>
    </section>`;
  }
  return `<section class="card narrow-card">
    <h1>Dispute review</h1>
    <div class="notice warn">Dispute review is unavailable until secure support staff access is configured. Your case remains visible to the booking participants in My Disputes. BorrowIT does not hold funds.</div>
  </section>`;
}
