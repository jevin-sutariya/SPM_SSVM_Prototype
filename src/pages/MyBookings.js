import { getListingForBooking } from "../services/bookingService.js";
import { getListingAvailability } from "../services/listingService.js";
import { displayDate } from "../utils/dateUtils.js";
import { depositStatusLabel, escapeHtml, money } from "../utils/html.js";
import { StatusBadge } from "../components/StatusBadge.js";

function routeForBooking(booking) {
  if (booking.status === "approved") return `pickup/${encodeURIComponent(booking.id)}`;
  if (booking.status === "active") return `active/${encodeURIComponent(booking.id)}`;
  if (booking.status === "returning") return `return/${encodeURIComponent(booking.id)}`;
  return `booking/${encodeURIComponent(booking.id)}`;
}

export function MyBookings({ state }) {
  const bookings = state.bookings
    .filter((booking) => booking.borrowerId === state.currentUserId || booking.ownerId === state.currentUserId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const requests = state.requests
    .filter((request) => request.borrowerId === state.currentUserId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!bookings.length && !requests.length) {
    return `<h1>My bookings</h1><div class="empty">No bookings or open requests yet. Browse a listing and send a request to begin.</div>`;
  }
  return `<h1>My bookings</h1><p class="muted">Your borrower and owner reservations in one place.</p>
    ${requests.length ? `<h2 class="section-title">Booking requests</h2><div class="grid">${requests.map((request) => {
      const listing = state.listings.find((item) => item.id === request.listingId) || request.listingSnapshot;
      return `<article class="card"><div class="item-title-row"><h2>${escapeHtml(listing.name)}</h2>${StatusBadge(request.status)}</div>
        <p class="small muted">${escapeHtml(request.pickupDate)} → ${escapeHtml(request.returnDate)} · ${request.days} day${request.days === 1 ? "" : "s"}</p>
        <p class="small">Rental fee ${money(request.rentalFee)} · service fee ${money(request.serviceFee)} · security deposit ${money(request.depositAmount)} (not processed)</p>
        ${request.declineReason ? `<p class="small muted">${escapeHtml(request.declineReason)}</p>` : ""}
        ${request.bookingId ? `<a class="btn ghost" href="#/booking/${encodeURIComponent(request.bookingId)}">View booking</a>` : ""}
      </article>`;
    }).join("")}</div>` : ""}
    ${bookings.length ? `<h2 class="section-title">Bookings</h2><div class="grid">${bookings.map((booking) => {
      const listing = getListingForBooking(state, booking);
      const availability = getListingAvailability(state, listing);
      const isOwner = booking.ownerId === state.currentUserId;
      const other = state.users.find((user) => user.id === (isOwner ? booking.borrowerId : booking.ownerId));
      const pickupTime = booking.pickupAt
        ? new Date(booking.pickupAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
        : `${booking.pickupDate} · Pickup time pending`;
      const due = booking.returnDeadline || `${booking.returnDate}T23:59:59`;
      const dueTime = new Date(due).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
      const actionLabel = booking.status === "active" ? "Open active booking"
        : booking.status === "returning" ? "Continue return"
          : booking.status === "approved" ? "Continue pickup" : "View booking";
      return `<article class="card"><div class="item-title-row"><h2>${escapeHtml(listing.name)}</h2>${StatusBadge(booking.status)}</div>
        <p class="small muted">${isOwner ? "Borrower" : "Owner"}: ${escapeHtml(other?.name || "Campus member")} · ${escapeHtml(booking.pickupDate)} → ${escapeHtml(booking.returnDate)}</p>
        <p class="small">Item status: ${booking.status === "approved" ? "Reserved" : ["active", "returning", "disputed"].includes(booking.status) ? "On loan / return workflow" : booking.status === "done" ? "Returned" : escapeHtml(booking.status)}</p>
        ${["active", "returning"].includes(booking.status) ? `<div class="booking-time-summary">
          <div><span>Pickup</span><strong>${escapeHtml(pickupTime)}</strong></div>
          <div><span>Due</span><strong>${escapeHtml(dueTime)}</strong></div>
          <div><span>Time remaining</span><strong class="countdown" data-countdown="${escapeHtml(due)}">Calculating…</strong></div>
        </div>` : ""}
        ${availability ? `<p class="small">Next available: ${displayDate(availability.availableDate)}</p>` : ""}
        <p class="small">Rental fee ${money(booking.rentalFee)} · service fee ${money(booking.serviceFee)} · security deposit ${money(booking.depositAmount)} (${escapeHtml(depositStatusLabel(booking.depositStatus))})</p>
        <div class="actions"><a class="btn teal" href="#/${routeForBooking(booking)}">${actionLabel}</a>
        ${booking.status === "active" ? `<a class="btn primary" href="#/return/${encodeURIComponent(booking.id)}">Return item</a>` : ""}</div>
      </article>`;
    }).join("")}</div>` : ""}`;
}
