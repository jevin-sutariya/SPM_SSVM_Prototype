import {
  depositStatusLabel,
  escapeHtml,
  money,
  paymentStatusLabel,
  payoutStatusLabel
} from "../utils/html.js";
import { calculatePaymentBreakdown } from "../services/paymentService.js";

export function Receipt({ state, transactionId }) {
  const transaction = state.transactions.find((item) => item.id === transactionId);
  if (!transaction || ![transaction.borrowerId, transaction.ownerId].includes(state.currentUserId)) {
    return '<div class="empty">Receipt not found.</div>';
  }
  const booking = state.bookings.find((item) => item.id === transaction.bookingId);
  const dispute = state.disputes.find((item) => item.bookingId === transaction.bookingId && item.status !== "Resolved");
  const breakdown = calculatePaymentBreakdown({ booking, transaction, dispute });
  return `<a class="btn ghost" href="#/transactions">← Transactions</a>
    <section class="receipt narrow-card">
      <p class="eyebrow">Booking summary</p><h1>${escapeHtml(transaction.itemName)}</h1>
      <p class="muted">${breakdown.isActual ? "Payment and settlement records are based on confirmed demo-provider events." : "Estimated breakdown only. No real charge, deposit authorization, payout, or refund has been processed."}</p>
      <div class="summary payment-breakdown">
        <div class="summary-row"><span>Booking ID</span><strong>${escapeHtml(transaction.bookingId)}</strong></div>
        <div class="summary-row"><span>Rental dates</span><strong>${escapeHtml(transaction.pickupDate)} → ${escapeHtml(transaction.returnDate)}</strong></div>
        <p class="summary-section-title">Rental charges</p>
        <div class="summary-row"><span>Rental fee</span><strong>${breakdown.rentalFee > 0 ? money(breakdown.rentalFee) : "No rental charge"}</strong></div>
        <div class="summary-row"><span>Platform service fee</span><strong>${breakdown.serviceFee > 0 ? money(breakdown.serviceFee) : "No service fee"}</strong></div>
        <div class="summary-row"><span>Late fee</span><strong>${breakdown.lateFee > 0 ? money(breakdown.lateFee) : "No late fee"}</strong></div>
        <p class="summary-section-title">Refundable deposit</p>
        <div class="summary-row"><span>Security deposit</span><strong>${breakdown.depositAmount > 0 ? money(breakdown.depositAmount) : "No deposit"}</strong></div>
        <div class="summary-row"><span>Deposit status</span><strong>${escapeHtml(depositStatusLabel(breakdown.depositStatus))}</strong></div>
        <div class="summary-row"><span>Refunded deposit amount</span><strong>${breakdown.refundAmount > 0 ? money(breakdown.refundAmount) : "No refund completed"}</strong></div>
        <p class="summary-section-title">Payment summary</p>
        <div class="summary-row total"><span>Total amount due</span><strong>${breakdown.checkoutTotal > 0 ? money(breakdown.checkoutTotal) : "Not yet charged"}</strong></div>
        <div class="summary-row"><span>Payment method</span><strong>No payment method connected</strong></div>
        <div class="summary-row"><span>Payment status</span><strong>${escapeHtml(paymentStatusLabel(breakdown.paymentStatus))}</strong></div>
        <p class="summary-section-title">Owner settlement</p>
        <div class="summary-row"><span>Estimated owner payout</span><strong>${breakdown.ownerPayout > 0 ? money(breakdown.ownerPayout) : "Pending settlement"}</strong></div>
        <div class="summary-row"><span>Settlement status</span><strong>${escapeHtml(payoutStatusLabel(breakdown.payoutStatus))}</strong></div>
        ${(transaction.refundRecords || []).map((refund) => `<div class="summary-row"><span>Cancellation refund estimate</span><strong>${money(refund.totalAmount)} · ${escapeHtml(refund.status)}</strong></div>
          <div class="summary-row"><span>Refund breakdown</span><strong>Rental ${money(refund.amounts.rentalFee)} · service ${money(refund.amounts.serviceFee)} · deposit ${money(refund.amounts.securityDeposit)}</strong></div>
          <div class="summary-row"><span>Cancellation reason</span><strong>${escapeHtml(refund.reason)}</strong></div>`).join("")}
      </div>
      <p class="small muted">Receipt date: ${new Date(transaction.createdAt).toLocaleString()}</p>
    </section>`;
}
