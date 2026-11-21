import { getTransactionsForUser } from "../services/transactionService.js";
import { escapeHtml, money } from "../utils/html.js";
import { StatusBadge } from "../components/StatusBadge.js";

export function TransactionHistory({ state }) {
  const rows = getTransactionsForUser(state, state.currentUserId);
  if (!rows.length) return `<h1>Transactions</h1><div class="empty">No transactions yet. An approved request creates a simulated payment record.</div>`;
  return `<h1>Transactions</h1><p class="muted">A local simulated ledger; it never charges a card or transfers money.</p>
    <div class="grid">${rows.map((transaction) => {
      const rentalFee = transaction.finalRentalFee ?? transaction.rentalFee;
      const serviceFee = transaction.finalServiceFee ?? transaction.serviceFee;
      return `<article class="card">
        <div class="item-title-row"><h2>${escapeHtml(transaction.itemName)}</h2>${StatusBadge("active", transaction.paymentStatus)}</div>
        <p class="small muted">Booking ${escapeHtml(transaction.bookingId)} · ${escapeHtml(transaction.pickupDate)} → ${escapeHtml(transaction.returnDate)}</p>
        <p class="small">Transaction date: ${new Date(transaction.createdAt).toLocaleString()}</p>
        <div class="summary">
          <div class="summary-row"><span>Rental fee</span><strong>${money(rentalFee)}</strong></div>
          ${transaction.rentalChargeStatus ? `<div class="summary-row"><span>Rental charge</span><strong>${escapeHtml(transaction.rentalChargeStatus)}</strong></div>` : ""}
          <div class="summary-row"><span>Service fee</span><strong>${money(serviceFee)}</strong></div>
          <div class="summary-row"><span>Owner payout (simulated)</span><strong>${money(Math.max(0, rentalFee - serviceFee))}</strong></div>
          <div class="summary-row"><span>Owner payout status</span><strong>${escapeHtml(transaction.ownerPayoutStatus || "Pending return confirmation")}</strong></div>
          <div class="summary-row"><span>Late fee (simulated)</span><strong>${money(transaction.lateFee)}</strong></div>
          <div class="summary-row"><span>Refundable deposit</span><strong>${money(transaction.depositAmount)} · ${escapeHtml(transaction.depositStatus)}</strong></div>
        </div>
        <div class="meta-row"><span>Payment: ${escapeHtml(transaction.paymentStatus)}</span><span>Deposit: ${escapeHtml(transaction.depositStatus)}</span></div>
        <a class="btn ghost" href="#/receipt/${encodeURIComponent(transaction.id)}">View simulated receipt</a>
      </article>`;
    }).join("")}</div>`;
}
