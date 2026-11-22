import { getTransactionsForUser } from "../services/transactionService.js";
import {
  depositStatusLabel,
  escapeHtml,
  money,
  paymentStatusLabel,
  payoutStatusLabel
} from "../utils/html.js";
import { StatusBadge } from "../components/StatusBadge.js";

export function TransactionHistory({ state }) {
  const rows = getTransactionsForUser(state, state.currentUserId);
  if (!rows.length) return `<h1>Transactions</h1><div class="empty">Booking cost summaries will appear here after an owner approves a request.</div>`;
  return `<h1>Transactions</h1><p class="muted">Review booking costs and settlement estimates. Payments, deposit authorizations, payouts, and refunds are not processed.</p>
    <div class="grid">${rows.map((transaction) => {
      const rentalFee = transaction.finalRentalFee ?? transaction.rentalFee;
      const serviceFee = transaction.finalServiceFee ?? transaction.serviceFee;
      return `<article class="card">
        <div class="item-title-row"><h2>${escapeHtml(transaction.itemName)}</h2>${StatusBadge("paused", paymentStatusLabel(transaction.paymentStatus))}</div>
        <p class="small muted">Booking ${escapeHtml(transaction.bookingId)} · ${escapeHtml(transaction.pickupDate)} → ${escapeHtml(transaction.returnDate)}</p>
        <p class="small">Transaction date: ${new Date(transaction.createdAt).toLocaleString()}</p>
        <div class="summary">
          <div class="summary-row"><span>Rental fee estimate</span><strong>${money(rentalFee)}</strong></div>
          <div class="summary-row"><span>Platform service fee</span><strong>${money(serviceFee)}</strong></div>
          <div class="summary-row total"><span>Estimated total amount</span><strong>${money(rentalFee + serviceFee)}</strong></div>
          <div class="summary-row"><span>Payment method</span><strong>Not connected</strong></div>
          <div class="summary-row"><span>Refund status</span><strong>Not processed</strong></div>
          <div class="summary-row"><span>Estimated owner payout</span><strong>${money(Math.max(0, rentalFee - serviceFee))} · ${escapeHtml(payoutStatusLabel(transaction.ownerPayoutStatus))}</strong></div>
          <div class="summary-row"><span>Estimated late fee</span><strong>${money(transaction.lateFee)}</strong></div>
          <div class="summary-row"><span>Security deposit</span><strong>${money(transaction.depositAmount)} · ${escapeHtml(depositStatusLabel(transaction.depositStatus))}</strong></div>
        </div>
        <div class="meta-row"><span>Payment status: ${escapeHtml(paymentStatusLabel(transaction.paymentStatus))}</span><span>Deposit status: ${escapeHtml(depositStatusLabel(transaction.depositStatus))}</span></div>
        <a class="btn ghost" href="#/receipt/${encodeURIComponent(transaction.id)}">View transaction details</a>
      </article>`;
    }).join("")}</div>`;
}
