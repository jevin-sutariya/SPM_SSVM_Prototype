import { escapeHtml, money } from "../utils/html.js";

export function Receipt({ state, transactionId }) {
  const transaction = state.transactions.find((item) => item.id === transactionId);
  if (!transaction || ![transaction.borrowerId, transaction.ownerId].includes(state.currentUserId)) {
    return '<div class="empty">Receipt not found.</div>';
  }
  const rental = transaction.finalRentalFee ?? transaction.rentalFee;
  const service = transaction.finalServiceFee ?? transaction.serviceFee;
  return `<a class="btn ghost" href="#/transactions">← Transactions</a>
    <section class="receipt narrow-card">
      <p class="eyebrow">BorrowIT simulated receipt</p><h1>${escapeHtml(transaction.itemName)}</h1>
      <p class="muted">No actual charge, deposit hold, or transfer has occurred.</p>
      <div class="summary">
        <div class="summary-row"><span>Booking ID</span><strong>${escapeHtml(transaction.bookingId)}</strong></div>
        <div class="summary-row"><span>Rental dates</span><strong>${escapeHtml(transaction.pickupDate)} → ${escapeHtml(transaction.returnDate)}</strong></div>
        <div class="summary-row"><span>Booked rental fee</span><strong>${money(transaction.rentalFee)}</strong></div>
        <div class="summary-row"><span>Early-return rental refund</span><strong>${money(transaction.rentalRefund)}</strong></div>
        <div class="summary-row"><span>Service fee refund</span><strong>${money(transaction.serviceFeeRefund)}</strong></div>
        <div class="summary-row"><span>Final rental charge</span><strong>${money(rental)}</strong></div>
        ${transaction.rentalChargeStatus ? `<div class="summary-row"><span>Pickup rental charge status</span><strong>${escapeHtml(transaction.rentalChargeStatus)}</strong></div>` : ""}
        ${transaction.depositHoldStatus ? `<div class="summary-row"><span>Pickup deposit hold status</span><strong>${escapeHtml(transaction.depositHoldStatus)}</strong></div>` : ""}
        <div class="summary-row"><span>Platform service fee</span><strong>${money(service)}</strong></div>
        <div class="summary-row"><span>Owner payout (simulated)</span><strong>${money(Math.max(0, rental - service))}</strong></div>
        <div class="summary-row"><span>Owner bank payout status</span><strong>${escapeHtml(transaction.ownerPayoutStatus || "Pending return confirmation")}</strong></div>
        <div class="summary-row"><span>Late fee</span><strong>${money(transaction.lateFee)}</strong></div>
        <div class="summary-row"><span>Refundable deposit</span><strong>${money(transaction.depositAmount)} · ${escapeHtml(transaction.depositStatus)}</strong></div>
        <div class="summary-row"><span>Deposit release (simulated)</span><strong>${money(transaction.depositRefund)}</strong></div>
        <div class="summary-row total"><span>Net simulated rental charge</span><strong>${money(rental + service + (transaction.lateFee || 0))}</strong></div>
        <div class="summary-row"><span>Payment status</span><strong>${escapeHtml(transaction.paymentStatus)}</strong></div>
      </div>
      <p class="small muted">Receipt date: ${new Date(transaction.createdAt).toLocaleString()}</p>
    </section>`;
}
