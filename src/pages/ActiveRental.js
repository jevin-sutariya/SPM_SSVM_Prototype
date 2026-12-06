import { getBooking, getListingForBooking, getRole } from "../services/bookingService.js";
import { escapeHtml, money } from "../utils/html.js";
import { StatusBadge } from "../components/StatusBadge.js";
import { calculatePaymentBreakdown } from "../services/paymentService.js";
import { depositStatusLabel, payoutStatusLabel, paymentStatusLabel } from "../utils/html.js";

export function ActiveRental({ state, bookingId }) {
  const booking = getBooking(state, bookingId);
  if (!booking || ![booking.borrowerId, booking.ownerId].includes(state.currentUserId)) return '<div class="empty">Booking not found or you do not have access.</div>';
  if (!["active", "returning"].includes(booking.status)) return `<div class="notice warn">This booking is ${escapeHtml(booking.status)}. Review its details in My Bookings.</div><a class="btn ghost" href="#/bookings">My bookings</a>`;
  const listing = getListingForBooking(state, booking);
  const role = getRole(booking, state.currentUserId);
  const transaction = state.transactions.find((item) => item.bookingId === booking.id);
  const dispute = state.disputes.find((item) => item.bookingId === booking.id && item.status !== "Resolved");
  const breakdown = calculatePaymentBreakdown({ listing, booking, transaction, dispute });
  const due = booking.returnDeadline || `${booking.returnDate}T23:59:59`;
  const pickupTime = booking.pickupAt
    ? new Date(booking.pickupAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
    : `${booking.pickupDate} · Pickup time pending`;
  const dueTime = new Date(due).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  const dailyRate = booking.days ? booking.rentalFee / booking.days : 0;
  const lateFeePerDay = dailyRate * 1.5;
  return `<a class="btn ghost" href="#/bookings">← My bookings</a>
    <section class="card narrow-card">
      <div class="item-title-row"><h1>Active booking</h1>${StatusBadge(booking.status)}</div>
      <h2>${escapeHtml(listing.name)}</h2>
      <div class="summary">
        <div class="summary-row"><span>Pickup date and time</span><strong>${escapeHtml(pickupTime)}</strong></div>
        <div class="summary-row"><span>Due date and time</span><strong>${escapeHtml(dueTime)}</strong></div>
        <div class="summary-row"><span>Pickup location</span><strong>${escapeHtml(listing.pickup)}</strong></div>
        <div class="summary-row total"><span>Time remaining</span><strong class="countdown" data-countdown="${escapeHtml(due)}">Calculating…</strong></div>
      </div>
      <div class="summary payment-breakdown">
        <p class="summary-section-title">Rental charges</p>
        <div class="summary-row"><span>Rental fee</span><strong>${breakdown.rentalFee > 0 ? money(breakdown.rentalFee) : "No rental charge"}</strong></div>
        <div class="summary-row"><span>Platform service fee</span><strong>${breakdown.serviceFee > 0 ? money(breakdown.serviceFee) : "No service fee"}</strong></div>
        <div class="summary-row"><span>Late fee</span><strong>${breakdown.lateFee > 0 ? money(breakdown.lateFee) : "No late fee"}</strong></div>
        <p class="summary-section-title">Refundable deposit</p>
        <div class="summary-row"><span>Security deposit</span><strong>${breakdown.depositAmount > 0 ? money(breakdown.depositAmount) : "No deposit"} · ${escapeHtml(depositStatusLabel(breakdown.depositStatus))}</strong></div>
        <p class="summary-section-title">Payment summary</p>
        <div class="summary-row total"><span>Total amount due</span><strong>${breakdown.checkoutTotal > 0 ? money(breakdown.checkoutTotal) : "Not yet charged"}</strong></div>
        <div class="summary-row"><span>Payment status</span><strong>${escapeHtml(paymentStatusLabel(breakdown.paymentStatus))}</strong></div>
        <p class="summary-section-title">Owner settlement</p>
        <div class="summary-row"><span>Estimated owner payout</span><strong>${breakdown.ownerPayout > 0 ? money(breakdown.ownerPayout) : "Pending settlement"}</strong></div>
        <div class="summary-row"><span>Settlement status</span><strong>${escapeHtml(payoutStatusLabel(breakdown.payoutStatus))}</strong></div>
      </div>
      <div class="notice">Early returns may reduce the estimated rental fee for unused full days. The late-fee rate is ${money(lateFeePerDay)} per started 24-hour period after the due time. These amounts are informational; no real charge or payout is processed.</div>
      ${booking.status === "active" ? `<button class="btn primary" data-action="start-return" data-id="${escapeHtml(booking.id)}">Return item</button>` : `<a class="btn teal" href="#/return/${encodeURIComponent(booking.id)}">Continue return</a>`}
      ${role === "borrower" ? `<form data-form="request-extension" data-id="${escapeHtml(booking.id)}" novalidate>
        <div class="field"><label for="extension-date">Request a later return date</label><input id="extension-date" name="newReturnDate" type="date" min="${escapeHtml(booking.returnDate)}" required></div>
        <div class="error-text" data-error role="alert"></div>
        <button class="btn ghost">Request extension</button>
      </form>` : ""}
      <p class="small muted">You are acting as the ${role} for this booking.</p>
    </section>`;
}
