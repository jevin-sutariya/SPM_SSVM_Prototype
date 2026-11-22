import {
  depositStatusLabel,
  escapeHtml,
  money,
  paymentStatusLabel,
  payoutStatusLabel
} from "../utils/html.js";

export function Receipt({ state, transactionId }) {
  const transaction = state.transactions.find((item) => item.id === transactionId);
  if (!transaction || ![transaction.borrowerId, transaction.ownerId].includes(state.currentUserId)) {
    return '<div class="empty">Receipt not found.</div>';
  }
  const rental = transaction.finalRentalFee ?? transaction.rentalFee;
  const service = transaction.finalServiceFee ?? transaction.serviceFee;
  return `<a class="btn ghost" href="#/transactions">← Transactions</a>
    <section class="receipt narrow-card">
      <p class="eyebrow">Booking summary</p><h1>${escapeHtml(transaction.itemName)}</h1>
      <p class="muted">Cost estimates only. No charge, deposit authorization, payout, or refund has been processed.</p>
      <div class="summary">
        <div class="summary-row"><span>Booking ID</span><strong>${escapeHtml(transaction.bookingId)}</strong></div>
        <div class="summary-row"><span>Rental dates</span><strong>${escapeHtml(transaction.pickupDate)} → ${escapeHtml(transaction.returnDate)}</strong></div>
        <div class="summary-row"><span>Rental fee estimate</span><strong>${money(transaction.rentalFee)}</strong></div>
        <div class="summary-row"><span>Estimated early-return adjustment</span><strong>${money(transaction.rentalRefund + transaction.serviceFeeRefund)}</strong></div>
        <div class="summary-row"><span>Estimated final rental fee</span><strong>${money(rental)}</strong></div>
        <div class="summary-row"><span>Platform service fee</span><strong>${money(service)}</strong></div>
        <div class="summary-row"><span>Estimated owner payout</span><strong>${money(Math.max(0, rental - service))} · ${escapeHtml(payoutStatusLabel(transaction.ownerPayoutStatus))}</strong></div>
        <div class="summary-row"><span>Estimated late fee</span><strong>${money(transaction.lateFee)}</strong></div>
        <div class="summary-row"><span>Security deposit</span><strong>${money(transaction.depositAmount)} · ${escapeHtml(depositStatusLabel(transaction.depositStatus))}</strong></div>
        <div class="summary-row"><span>Estimated deposit release</span><strong>${money(transaction.depositRefund)} · ${escapeHtml(depositStatusLabel(transaction.depositReleaseStatus))}</strong></div>
        <div class="summary-row total"><span>Estimated total amount</span><strong>${money(rental + service + (transaction.lateFee || 0))}</strong></div>
        <div class="summary-row"><span>Payment method</span><strong>Not connected</strong></div>
        <div class="summary-row"><span>Refund status</span><strong>Not processed</strong></div>
        ${(transaction.refundRecords || []).map((refund) => `<div class="summary-row"><span>Cancellation refund estimate</span><strong>${money(refund.totalAmount)} · ${escapeHtml(refund.status)}</strong></div>
          <div class="summary-row"><span>Refund breakdown</span><strong>Rental ${money(refund.amounts.rentalFee)} · service ${money(refund.amounts.serviceFee)} · deposit ${money(refund.amounts.securityDeposit)}</strong></div>
          <div class="summary-row"><span>Cancellation reason</span><strong>${escapeHtml(refund.reason)}</strong></div>`).join("")}
        <div class="summary-row"><span>Payment status</span><strong>${escapeHtml(paymentStatusLabel(transaction.paymentStatus))}</strong></div>
      </div>
      <p class="small muted">Receipt date: ${new Date(transaction.createdAt).toLocaleString()}</p>
    </section>`;
}
