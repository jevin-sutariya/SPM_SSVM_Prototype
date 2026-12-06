import { escapeHtml, money } from "../utils/html.js";
import { StatusBadge } from "../components/StatusBadge.js";

export function OwnerRequests({ state }) {
  const ownListings = new Set(state.listings.filter((listing) => listing.ownerId === state.currentUserId).map((listing) => listing.id));
  const requests = state.requests
    .filter((request) => ownListings.has(request.listingId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!requests.length) return `<h1>Incoming Requests</h1><div class="empty">No borrowing or rental requests for your listings yet.</div>`;
  return `<h1>Incoming Requests</h1><p class="muted">Review requested dates, member details and estimated costs before deciding.</p>
    <div class="grid">${requests.map((request) => {
      const listing = state.listings.find((item) => item.id === request.listingId) || request.listingSnapshot;
      const borrower = state.users.find((user) => user.id === request.borrowerId);
      return `<article class="card">
        <div class="item-title-row"><h2>${escapeHtml(listing.name)}</h2>${StatusBadge(request.status)}</div>
        <p class="small">Borrower: ${escapeHtml(borrower?.name || "Campus member")} <span class="badge">Campus member</span></p>
        <div class="request-meta">
          <span><b>Dates</b><strong>${escapeHtml(request.pickupDate)} → ${escapeHtml(request.returnDate)}</strong></span>
          <span><b>Duration</b><strong>${request.days} day${request.days === 1 ? "" : "s"}</strong></span>
          <span><b>Mode</b><strong>${escapeHtml(request.mode)}</strong></span>
        </div>
        <div class="summary">
          <div class="summary-row"><span>Rental fee</span><strong>${money(request.rentalFee)}</strong></div>
          <div class="summary-row"><span>Service fee</span><strong>${money(request.serviceFee)}</strong></div>
          <div class="summary-row"><span>Security deposit</span><strong class="held">${money(request.depositAmount)}</strong></div>
          <div class="summary-row total"><span>Estimated total amount</span><strong>${money(request.rentalFee + request.serviceFee + request.depositAmount)}</strong></div>
        </div>
        <p class="small muted">Amounts are estimates. Payments and deposit authorization are not processed.</p>
        ${request.declineReason ? `<p class="small muted">${escapeHtml(request.declineReason)}</p>` : ""}
        ${request.status === "pending"
          ? `<div class="actions"><button class="btn teal" data-action="approve-request" data-id="${escapeHtml(request.id)}">Approve request</button><button class="btn danger" data-action="decline-request" data-id="${escapeHtml(request.id)}">Decline request</button></div>`
          : request.bookingId ? `<a class="btn ghost" href="#/booking/${encodeURIComponent(request.bookingId)}">Open booking workflow</a>` : ""}
      </article>`;
    }).join("")}</div>`;
}
