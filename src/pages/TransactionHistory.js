import { getTransactionsForUser } from "../services/transactionService.js";
import {
  depositStatusLabel,
  escapeHtml,
  money,
  paymentStatusLabel,
  payoutStatusLabel
} from "../utils/html.js";
import { StatusBadge } from "../components/StatusBadge.js";
import { calculatePaymentBreakdown } from "../services/paymentService.js";

export function TransactionHistory({ state }) {
  const rows = getTransactionsForUser(state, state.currentUserId);
  if (!rows.length) return `<h1>Transactions</h1><div class="empty">Booking cost summaries will appear here after an owner approves a request.</div>`;
  return `<h1>Transactions</h1><p class="muted">Review booking costs and settlement estimates. Payments, deposit authorizations, payouts, and refunds are not processed.</p>
    <div class="grid">${rows.map((transaction) => {
      const booking = state.bookings.find((item) => item.id === transaction.bookingId);
      const dispute = state.disputes.find((item) => item.bookingId === transaction.bookingId && item.status !== "Resolved");
      const breakdown = calculatePaymentBreakdown({ booking, transaction, dispute });
      return `<article class="card">
        <div class="item-title-row"><h2>${escapeHtml(transaction.itemName)}</h2>${StatusBadge("paused", paymentStatusLabel(transaction.paymentStatus))}</div>
        <p class="small muted">Booking ${escapeHtml(transaction.bookingId)} · ${escapeHtml(transaction.pickupDate)} → ${escapeHtml(transaction.returnDate)}</p>
        <p class="small">Transaction date: ${new Date(transaction.createdAt).toLocaleString()}</p>
        <div class="summary payment-breakdown">
          <p class="summary-section-title">Rental charges</p>
          <div class="summary-row"><span>Rental fee</span><strong>${breakdown.rentalFee > 0 ? money(breakdown.rentalFee) : "No rental charge"}</strong></div>
          <div class="summary-row"><span>Platform service fee</span><strong>${breakdown.serviceFee > 0 ? money(breakdown.serviceFee) : "No service fee"}</strong></div>
          <div class="summary-row"><span>Estimated late fee</span><strong>${breakdown.lateFee > 0 ? money(breakdown.lateFee) : "No late fee"}</strong></div>
          <p class="summary-section-title">Refundable deposit</p>
          <div class="summary-row"><span>Security deposit</span><strong>${breakdown.depositAmount > 0 ? money(breakdown.depositAmount) : "No deposit"}</strong></div>
          <div class="summary-row"><span>Deposit status</span><strong>${escapeHtml(depositStatusLabel(breakdown.depositStatus))}</strong></div>
          <p class="summary-section-title">Payment summary</p>
          <div class="summary-row total"><span>Total amount due</span><strong>${breakdown.checkoutTotal > 0 ? money(breakdown.checkoutTotal) : "Not yet charged"}</strong></div>
          <div class="summary-row"><span>Payment method</span><strong>No payment method connected</strong></div>
          <div class="summary-row"><span>Payment status</span><strong>${escapeHtml(paymentStatusLabel(breakdown.paymentStatus))}</strong></div>
          <p class="summary-section-title">Owner settlement</p>
          <div class="summary-row"><span>Estimated owner payout</span><strong>${breakdown.ownerPayout > 0 ? money(breakdown.ownerPayout) : "Pending settlement"}</strong></div>
          <div class="summary-row"><span>Settlement status</span><strong>${escapeHtml(payoutStatusLabel(breakdown.payoutStatus))}</strong></div>
          ${(transaction.refundRecords || []).map((refund) => `<div class="summary-row"><span>Cancellation refund estimate</span><strong>${money(refund.totalAmount)} · ${escapeHtml(refund.status)}</strong></div>
            <div class="summary-row"><span>Refund breakdown</span><strong>Rental ${money(refund.amounts.rentalFee)} · service ${money(refund.amounts.serviceFee)} · deposit ${money(refund.amounts.securityDeposit)}</strong></div>`).join("")}
        </div>
        <a class="btn ghost" href="#/receipt/${encodeURIComponent(transaction.id)}">View transaction details</a>
      </article>`;
    }).join("")}</div>`;
}
