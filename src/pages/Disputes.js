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

export function Support({ state }) {
  const rows = state.disputes;
  return `<h1>Dispute review</h1><p class="muted">Review case details and record a resolution decision. No funds are transferred or held through this screen.</p>
    ${!rows.length ? '<div class="empty">No disputes to review. A user can open a dispute from their booking.</div>' :
      `<div class="grid">${rows.map((dispute) => `<article class="card">
        <div class="item-title-row"><h2>${escapeHtml(dispute.itemName)}</h2>${StatusBadge(dispute.status === "Resolved" ? "done" : "disputed", dispute.status)}</div>
        <p class="small"><b>${escapeHtml(dispute.category)}</b><br>${escapeHtml(dispute.description)}</p>
        <p class="small muted">Borrower: ${escapeHtml(state.users.find((user) => user.id === dispute.borrowerId)?.name || "")} · Owner: ${escapeHtml(state.users.find((user) => user.id === dispute.ownerId)?.name || "")}</p>
        <p class="small">Security deposit: ${money(dispute.depositAmount)} · ${escapeHtml(depositStatusLabel(dispute.depositStatus))} · photos ${dispute.evidence.length}</p>
        ${dispute.evidence.map((photo) => `<img class="evidence" src="${escapeHtml(photo)}" alt="Dispute evidence">`).join("")}
        ${dispute.status !== "Resolved" ? `<div class="actions">
          <button class="btn ghost" data-action="dispute-review" data-id="${escapeHtml(dispute.id)}">Mark under review</button>
          <button class="btn teal" data-action="resolve-dispute" data-id="${escapeHtml(dispute.id)}" data-outcome="release">Record release decision</button>
          <button class="btn danger" data-action="resolve-dispute" data-id="${escapeHtml(dispute.id)}" data-outcome="withhold">Record withholding decision</button>
        </div>` : `<p class="small">Resolution: ${escapeHtml(dispute.resolution)}</p>`}
      </article>`).join("")}`}
    </div>`;
}
