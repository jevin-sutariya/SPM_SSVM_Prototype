import { getListingForBooking } from "../services/bookingService.js";
import {
  depositStatusLabel,
  escapeHtml,
  money,
  paymentStatusLabel,
  payoutStatusLabel
} from "../utils/html.js";
import { StatusBadge } from "../components/StatusBadge.js";
import { dateString } from "../utils/dateUtils.js";
import { calculatePaymentBreakdown } from "../services/paymentService.js";

export function BookingDetails({ state, bookingId }) {
  const booking = state.bookings.find((item) => item.id === bookingId);
  if (!booking || ![booking.borrowerId, booking.ownerId].includes(state.currentUserId)) {
    return '<div class="empty">Booking not found or you do not have access.</div>';
  }
  const listing = getListingForBooking(state, booking);
  const borrower = state.users.find((user) => user.id === booking.borrowerId);
  const owner = state.users.find((user) => user.id === booking.ownerId);
  const dispute = state.disputes.find((item) => item.bookingId === booking.id);
  const transaction = state.transactions.find((item) => item.bookingId === booking.id);
  const cancellationRefund = transaction?.refundRecords?.find((item) => item.bookingId === booking.id);
  const isOwner = booking.ownerId === state.currentUserId;
  const returnHandoverComplete = booking.status === "done" ||
    (booking.returnConfirmed?.owner && booking.returnConfirmed?.borrower);
  const breakdown = calculatePaymentBreakdown({ listing, booking, transaction, dispute });
  const existingReview = (state.reviews || []).find((review) =>
    review.bookingId === booking.id && review.reviewerId === state.currentUserId
  );
  const due = booking.returnDeadline || `${booking.returnDate}T23:59:59`;
  const pickupTime = booking.pickupAt
    ? new Date(booking.pickupAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
    : `${booking.pickupDate} · Pickup time pending`;
  const dueTime = new Date(due).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  return `<a class="btn ghost" href="#/bookings">← My bookings</a>
    <section class="card narrow-card">
      <div class="item-title-row"><h1>${escapeHtml(listing.name)}</h1>${StatusBadge(booking.status)}</div>
      <div class="meta-row"><span>Booking ${escapeHtml(booking.id)}</span><span>${escapeHtml(booking.pickupDate)} → ${escapeHtml(booking.returnDate)}</span></div>
      <p class="small">Borrower: ${escapeHtml(borrower?.name || "Campus member")}
        <br>Owner: ${escapeHtml(owner?.name || "Campus member")}</p>
      <p><b>Pickup:</b> ${escapeHtml(listing.pickup)}<br><b>Availability:</b> ${escapeHtml(listing.availability)}</p>
      ${["active", "returning"].includes(booking.status) ? `<div class="summary">
        <div class="summary-row"><span>Pickup date and time</span><strong>${escapeHtml(pickupTime)}</strong></div>
        <div class="summary-row"><span>Due date and time</span><strong>${escapeHtml(dueTime)}</strong></div>
        <div class="summary-row total"><span>Time remaining</span><strong class="countdown" data-countdown="${escapeHtml(due)}">Calculating…</strong></div>
      </div>` : ""}
      <div class="summary payment-breakdown">
        <p class="summary-section-title">Rental charges</p>
        <div class="summary-row"><span>Rental fee (${booking.days} booked days)</span><strong>${breakdown.rentalFee > 0 ? money(breakdown.rentalFee) : "No rental charge"}</strong></div>
        <div class="summary-row"><span>Platform service fee</span><strong>${breakdown.serviceFee > 0 ? money(breakdown.serviceFee) : "No service fee"}</strong></div>
        <div class="summary-row"><span>Late fee</span><strong>${breakdown.lateFee > 0 ? money(breakdown.lateFee) : "No late fee"}</strong></div>
        <p class="summary-section-title">Refundable deposit</p>
        <div class="summary-row"><span>Security deposit</span><strong>${breakdown.depositAmount > 0 ? money(breakdown.depositAmount) : "No deposit"} · ${escapeHtml(depositStatusLabel(breakdown.depositStatus))}</strong></div>
        <p class="summary-section-title">Payment summary</p>
        <div class="summary-row total"><span>Total amount due</span><strong>${breakdown.checkoutTotal > 0 ? money(breakdown.checkoutTotal) : "Not yet charged"}</strong></div>
        <div class="summary-row"><span>Payment method</span><strong>No payment method connected</strong></div>
        <div class="summary-row"><span>Payment status</span><strong>${escapeHtml(paymentStatusLabel(breakdown.paymentStatus))}</strong></div>
        <p class="summary-section-title">Owner settlement</p>
        <div class="summary-row"><span>Estimated owner payout</span><strong>${breakdown.ownerPayout > 0 ? money(breakdown.ownerPayout) : "Pending settlement"}</strong></div>
        <div class="summary-row"><span>Settlement status</span><strong>${escapeHtml(payoutStatusLabel(breakdown.payoutStatus))}</strong></div>
      </div>
      <div class="notice">Payment processing is unavailable. No funds have been charged, authorized, transferred, or refunded.</div>
      ${booking.pickupPayment ? `<div class="summary">
        <div class="summary-row"><span>Estimated rental fee</span><strong>${money(booking.pickupPayment.rentalAmount)}</strong></div>
        <div class="summary-row"><span>Deposit authorization</span><strong class="held">${money(booking.pickupPayment.depositAmount)} · Not collected</strong></div>
      </div>` : ""}
      ${(() => {
        const settlementTransaction = state.transactions.find((item) => item.bookingId === booking.id);
        if (booking.status !== "done" || !settlementTransaction) return "";
        return `<div class="notice">Return recorded. Estimated owner payout: ${money(settlementTransaction.ownerPayoutAmount || 0)} · ${escapeHtml(payoutStatusLabel(settlementTransaction.ownerPayoutStatus))}. Security deposit status: ${escapeHtml(depositStatusLabel(booking.depositStatus))}.</div>`;
      })()}
      ${dispute ? `<div class="notice warn">Dispute ${escapeHtml(dispute.status)} · deposit status: ${escapeHtml(depositStatusLabel(dispute.depositStatus))}. No funds are held while the case is reviewed.</div>` : ""}
      ${booking.status === "unavailable" ? `<div class="notice warn"><b>Item unavailable — pickup is on hold.</b> ${escapeHtml(booking.unavailabilityReport?.reason || "The owner reported that this item is unavailable.")} The owner will resolve the issue or cancel the booking.</div>` : ""}
      ${booking.borrowerNotice?.type === "item-availability-resolved" ? `<div class="notice good">The owner resolved the item issue. Pickup can continue as scheduled.</div>` : ""}
      ${booking.status === "cancelled" ? `<div class="notice warn"><b>Booking cancelled by the owner.</b> ${escapeHtml(booking.cancellationReason || "The item is unavailable.")} ${cancellationRefund ? `A full refund estimate of ${money(cancellationRefund.totalAmount)} was recorded; refund status: ${escapeHtml(cancellationRefund.status)}.` : ""} No funds were charged or refunded.</div>` : ""}
      ${isOwner && ["approved", "unavailable"].includes(booking.status) && booking.pickupDate >= dateString() ? `<section class="card availability-report">
        <h2>Item availability</h2>
        ${booking.status === "approved" ? `<p class="muted">If the item is damaged, unavailable, or under review, report the reason. Pausing prevents new bookings and holds pickup for upcoming approved bookings.</p>
        <form data-form="item-unavailable" data-id="${escapeHtml(booking.id)}" novalidate>
          <div class="field"><label for="unavailable-reason">Reason the item is unavailable</label><textarea id="unavailable-reason" name="reason" maxlength="500" required placeholder="Explain why this item cannot be handed over."></textarea></div>
          <div class="error-text" data-error role="alert"></div>
          <p class="small muted">Canceling records a full refund estimate for the rental fee, service fee, and deposit. Payment processing is not connected, so no refund can be processed in BorrowIT.</p>
          <div class="actions"><button class="btn ghost" type="submit" name="decision" value="pause">Pause Item and Notify Borrower</button><button class="btn danger" type="submit" name="decision" value="cancel">Cancel Booking</button></div>
        </form>` : `<p class="notice warn"><b>Reported reason:</b> ${escapeHtml(booking.unavailabilityReport?.reason || "Item unavailable")}<br>The item remains paused until the owner resolves the issue.</p>
        <form data-form="item-unavailable" data-id="${escapeHtml(booking.id)}" novalidate>
          <input type="hidden" name="reason" value="${escapeHtml(booking.unavailabilityReport?.reason || "")}">
          <div class="error-text" data-error role="alert"></div>
          <button class="btn danger" type="submit" name="decision" value="cancel">Cancel Booking</button>
        </form>`}
      </section>` : ""}
      ${isOwner && !returnHandoverComplete && ["active", "returning"].includes(booking.status) && (booking.extensions || []).some((extension) => extension.status === "Pending") ? `<section class="card">
        <h2>Extension requests</h2>
        ${(booking.extensions || []).filter((extension) => extension.status === "Pending").map((extension) =>
          `<p>Requested return date: ${escapeHtml(extension.newReturnDate)}
          <button class="btn teal" data-action="respond-extension" data-id="${escapeHtml(booking.id)}" data-extension="${escapeHtml(extension.id)}" data-decision="Approved">Approve</button>
          <button class="btn ghost" data-action="respond-extension" data-id="${escapeHtml(booking.id)}" data-extension="${escapeHtml(extension.id)}" data-decision="Rejected">Reject</button></p>`
        ).join("")}
      </section>` : ""}
      <div class="actions">
        ${booking.status === "approved" ? `<a class="btn teal" href="#/pickup/${encodeURIComponent(booking.id)}">Continue pickup</a>` : ""}
        ${booking.status === "active" ? `<a class="btn teal" href="#/active/${encodeURIComponent(booking.id)}">Open active booking</a>` : ""}
        ${booking.status === "returning" ? `<a class="btn teal" href="#/return/${encodeURIComponent(booking.id)}">Continue return</a>` : ""}
        ${booking.status === "disputed" && ["active", "returning"].includes(booking.disputedFromStatus) ? `<a class="btn teal" href="#/return/${encodeURIComponent(booking.id)}">Continue return</a>` : ""}
        ${booking.status !== "done" && booking.status !== "cancelled" && !dispute ? `<a class="btn ghost" href="#/disputes/new/${encodeURIComponent(booking.id)}">Open a dispute</a>` : ""}
        ${state.transactions.some((item) => item.bookingId === booking.id) ? `<a class="btn ghost" href="#/receipt/${encodeURIComponent(state.transactions.find((item) => item.bookingId === booking.id).id)}">View receipt</a>` : ""}
      </div>
      ${booking.status === "done" && !existingReview ? `<section class="card">
        <h2>Review the ${isOwner ? "borrower" : "owner"}</h2>
        <form data-form="submit-review" data-id="${escapeHtml(booking.id)}" novalidate>
          <div class="field"><label for="review-rating">Rating</label><select id="review-rating" name="rating" required>
            <option value="5">5 - Excellent</option><option value="4">4 - Good</option><option value="3">3 - Fair</option><option value="2">2 - Poor</option><option value="1">1 - Very poor</option>
          </select></div>
          <div class="field"><label for="review-text">Written feedback</label><textarea id="review-text" name="text" maxlength="1200"></textarea></div>
          <div class="error-text" data-error role="alert"></div>
          <button class="btn teal">Submit review</button>
        </form>
      </section>` : ""}
    </section>`;
}
