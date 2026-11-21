import { getListingForBooking } from "../services/bookingService.js";
import { escapeHtml, isVerified, money } from "../utils/html.js";
import { StatusBadge } from "../components/StatusBadge.js";

export function BookingDetails({ state, bookingId }) {
  const booking = state.bookings.find((item) => item.id === bookingId);
  if (!booking || ![booking.borrowerId, booking.ownerId].includes(state.currentUserId)) {
    return '<div class="empty">Booking not found or you do not have access.</div>';
  }
  const listing = getListingForBooking(state, booking);
  const borrower = state.users.find((user) => user.id === booking.borrowerId);
  const owner = state.users.find((user) => user.id === booking.ownerId);
  const dispute = state.disputes.find((item) => item.bookingId === booking.id);
  const due = booking.returnDeadline || `${booking.returnDate}T23:59:59`;
  const pickupTime = booking.pickupAt
    ? new Date(booking.pickupAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
    : `${booking.pickupDate} · Pickup time pending`;
  const dueTime = new Date(due).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  return `<a class="btn ghost" href="#/bookings">← My bookings</a>
    <section class="card narrow-card">
      <div class="item-title-row"><h1>${escapeHtml(listing.name)}</h1>${StatusBadge(booking.status)}</div>
      <div class="meta-row"><span>Booking ${escapeHtml(booking.id)}</span><span>${escapeHtml(booking.pickupDate)} → ${escapeHtml(booking.returnDate)}</span></div>
      <p class="small">Borrower: ${escapeHtml(borrower?.name || "Campus member")} ${isVerified(borrower) ? '<span class="badge">✓ Verified</span>' : ""}
        <br>Owner: ${escapeHtml(owner?.name || "Campus member")} ${isVerified(owner) ? '<span class="badge">✓ Verified</span>' : ""}</p>
      <p><b>Pickup:</b> ${escapeHtml(listing.pickup)}<br><b>Availability:</b> ${escapeHtml(listing.availability)}</p>
      ${["active", "returning"].includes(booking.status) ? `<div class="summary">
        <div class="summary-row"><span>Pickup date and time</span><strong>${escapeHtml(pickupTime)}</strong></div>
        <div class="summary-row"><span>Due date and time</span><strong>${escapeHtml(dueTime)}</strong></div>
        <div class="summary-row total"><span>Time remaining</span><strong class="countdown" data-countdown="${escapeHtml(due)}">Calculating…</strong></div>
      </div>` : ""}
      <div class="summary">
        <div class="summary-row"><span>Rental fee (${booking.days} booked days)</span><strong>${money(booking.rentalFee)}</strong></div>
        <div class="summary-row"><span>Service fee</span><strong>${money(booking.serviceFee)}</strong></div>
        <div class="summary-row"><span>Refundable deposit</span><strong class="held">${money(booking.depositAmount)} · ${escapeHtml(booking.depositStatus)}</strong></div>
        <div class="summary-row total"><span>Simulated payment (excluding held deposit)</span><strong>${money(booking.rentalFee + booking.serviceFee)}</strong></div>
      </div>
      <div class="notice">Payment status: <b>${escapeHtml(state.transactions.find((item) => item.bookingId === booking.id)?.paymentStatus || "Not recorded")}</b>. No real money is transferred.</div>
      ${booking.pickupPayment ? `<div class="summary">
        <div class="summary-row"><span>Pickup rental charge (simulated)</span><strong>${money(booking.pickupPayment.rentalAmount)} · ${escapeHtml(booking.pickupPayment.rentalChargeStatus)}</strong></div>
        <div class="summary-row"><span>Pickup deposit hold (simulated)</span><strong class="held">${money(booking.pickupPayment.depositAmount)} · ${escapeHtml(booking.pickupPayment.depositHoldStatus)}</strong></div>
      </div>` : ""}
      ${(() => {
        const settlementTransaction = state.transactions.find((item) => item.bookingId === booking.id);
        if (booking.status !== "done" || !settlementTransaction) return "";
        if (settlementTransaction.ownerPayoutStatus?.startsWith("Paid")) {
          return `<div class="notice good">Confirmation complete: refundable deposit released (simulated) and owner payout of ${money(settlementTransaction.ownerPayoutAmount || 0)} sent to the owner's bank (simulated), minus ${money(settlementTransaction.platformCommission || 0)} platform commission.</div>`;
        }
        if (settlementTransaction.ownerPayoutStatus?.includes("pending dispute") || settlementTransaction.ownerPayoutStatus?.includes("Held")) {
          return '<div class="notice warn">Dispute resolved with the deposit held (simulated). No owner payout is marked as paid pending dispute settlement.</div>';
        }
        return "";
      })()}
      ${booking.status === "done" ? `<div class="notice good">Booking completed. Deposit status: ${escapeHtml(booking.depositStatus)}. No actual payment or refund occurred.</div>` : ""}
      ${dispute ? `<div class="notice warn">Dispute ${escapeHtml(dispute.status)} · deposit ${escapeHtml(dispute.depositStatus)}.</div>` : ""}
      <div class="actions">
        ${booking.status === "approved" ? `<a class="btn teal" href="#/pickup/${encodeURIComponent(booking.id)}">Continue pickup</a>` : ""}
        ${booking.status === "active" ? `<a class="btn teal" href="#/active/${encodeURIComponent(booking.id)}">Open active booking</a>` : ""}
        ${booking.status === "returning" ? `<a class="btn teal" href="#/return/${encodeURIComponent(booking.id)}">Continue return</a>` : ""}
        ${booking.status === "disputed" && ["active", "returning"].includes(booking.disputedFromStatus) ? `<a class="btn teal" href="#/return/${encodeURIComponent(booking.id)}">Continue return</a>` : ""}
        ${booking.status !== "done" && !dispute ? `<a class="btn ghost" href="#/disputes/new/${encodeURIComponent(booking.id)}">Open a dispute</a>` : ""}
        ${state.transactions.some((item) => item.bookingId === booking.id) ? `<a class="btn ghost" href="#/receipt/${encodeURIComponent(state.transactions.find((item) => item.bookingId === booking.id).id)}">View receipt</a>` : ""}
      </div>
    </section>`;
}
