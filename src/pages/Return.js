import { getBooking, getListingForBooking, getRole } from "../services/bookingService.js";
import { escapeHtml } from "../utils/html.js";
import { StatusBadge } from "../components/StatusBadge.js";
import { ConditionChecklist, ExchangeCodes } from "../components/Checklist.js";

export function Return({ state, bookingId }) {
  const booking = getBooking(state, bookingId);
  if (!booking || ![booking.borrowerId, booking.ownerId].includes(state.currentUserId)) return '<div class="empty">Booking not found or you do not have access.</div>';
  if (!["active", "returning", "disputed"].includes(booking.status)) return `<div class="notice warn">The return workflow is not available for this booking.</div><a class="btn ghost" href="#/bookings">My bookings</a>`;
  const listing = getListingForBooking(state, booking);
  const role = getRole(booking, state.currentUserId);
  const earlyReturn = booking.returnDate > new Date().toISOString().slice(0, 10);
  const returnAgreement = booking.earlyReturnAgreement || { owner: false, borrower: false };
  const returnAgreed = returnAgreement[role];
  const bothReturnAgreed = returnAgreement.owner && returnAgreement.borrower;
  return `<a class="btn ghost" href="#/bookings">← My bookings</a>
    <section class="narrow-card">
      <div class="item-title-row"><h1>Return item</h1>${StatusBadge(booking.status)}</div>
      <p class="muted">${escapeHtml(listing.name)} · Return due ${escapeHtml(booking.returnDate)}</p>
      ${earlyReturn ? `<div class="notice warn">This return is before the scheduled due date. Both participants must agree before it can start.</div>
        ${!returnAgreed ? `<button class="btn primary" data-action="agree-early-return" data-id="${escapeHtml(booking.id)}">Agree to Early Return</button>` : '<div class="notice good">You agreed to the early return.</div>'}
        ${bothReturnAgreed ? '<div class="notice good">Both participants agreed. Early return is allowed.</div>' : '<div class="notice">Waiting for both participants to agree.</div>'}` : ""}
      ${["active", "returning"].includes(booking.status) && !booking.returnCodes ? `<div class="notice">Start the return exchange to generate a new pair of private six-digit codes.</div><button class="btn primary" data-action="start-return" data-id="${escapeHtml(booking.id)}">Start return and reveal my code</button>` : ""}
      ${booking.status === "disputed" && booking.disputedFromStatus === "active" && !booking.returnCodes ? `<div class="notice warn">A dispute is open. Complete the return handover while the case is under review. No funds are held by BorrowIT.</div><button class="btn primary" data-action="start-return" data-id="${escapeHtml(booking.id)}">Start return handover</button>` : ""}
      ${ExchangeCodes(booking, "return", role)}
      ${ConditionChecklist(booking, "return", role)}
      ${booking.returnConfirmed.owner && booking.returnConfirmed.borrower && booking.status === "done"
        ? '<div class="notice good">Return confirmed by both parties. Payment and deposit status remain not processed.</div>' : ""}
      ${booking.status === "disputed" ? '<div class="notice warn">A dispute is open and pending review. No funds are held by BorrowIT.</div>' : ""}
    </section>`;
}
