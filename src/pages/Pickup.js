import { getBooking, getListingForBooking, getRole } from "../services/bookingService.js";
import { escapeHtml } from "../utils/html.js";
import { StatusBadge } from "../components/StatusBadge.js";
import { ConditionChecklist, ExchangeCodes } from "../components/Checklist.js";

export function Pickup({ state, bookingId }) {
  const booking = getBooking(state, bookingId);
  if (!booking || ![booking.borrowerId, booking.ownerId].includes(state.currentUserId)) return '<div class="empty">Booking not found or you do not have access.</div>';
  if (!["approved", "active"].includes(booking.status)) return `<div class="notice warn">Pickup is not available for a booking with status ${escapeHtml(booking.status)}.</div>`;
  const listing = getListingForBooking(state, booking);
  const role = getRole(booking, state.currentUserId);
  return `<a class="btn ghost" href="#/bookings">← My bookings</a>
    <section class="narrow-card">
      <div class="item-title-row"><h1>Pickup handover</h1>${StatusBadge(booking.status)}</div>
      <p class="muted">${escapeHtml(listing.name)} · ${escapeHtml(booking.pickupDate)} → ${escapeHtml(booking.returnDate)}</p>
      <p><b>Pickup location:</b> ${escapeHtml(listing.pickup)}</p>
      ${booking.status === "approved" && !booking.pickupCodes ? `<div class="notice">Start the handover to generate separate private codes for each participant.</div><button class="btn primary" data-action="start-pickup" data-id="${escapeHtml(booking.id)}">Start pickup and reveal my code</button>` : ""}
      ${ExchangeCodes(booking, "pickup", role)}
      ${ConditionChecklist(booking, "pickup", role)}
      ${booking.status === "active" ? `<div class="notice good">Pickup complete. The rental is active.</div><a class="btn teal" href="#/active/${encodeURIComponent(booking.id)}">Open active booking</a>` : ""}
      ${booking.pickupPayment ? `<div class="notice good"><b>Simulated payment after pickup confirmation</b><br>
        Rental charge: ${booking.pickupPayment.rentalChargeStatus} · ${escapeHtml(String(booking.pickupPayment.rentalAmount.toFixed(2)))}<br>
        Deposit hold: ${escapeHtml(booking.pickupPayment.depositHoldStatus)} · ${escapeHtml(String(booking.pickupPayment.depositAmount.toFixed(2)))}
      </div>` : ""}
    </section>`;
}
