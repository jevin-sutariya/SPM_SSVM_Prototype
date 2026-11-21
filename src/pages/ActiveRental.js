import { getBooking, getListingForBooking, getRole } from "../services/bookingService.js";
import { escapeHtml, money } from "../utils/html.js";
import { StatusBadge } from "../components/StatusBadge.js";

export function ActiveRental({ state, bookingId }) {
  const booking = getBooking(state, bookingId);
  if (!booking || ![booking.borrowerId, booking.ownerId].includes(state.currentUserId)) return '<div class="empty">Booking not found or you do not have access.</div>';
  if (!["active", "returning"].includes(booking.status)) return `<div class="notice warn">This booking is ${escapeHtml(booking.status)}. Review its details in My Bookings.</div><a class="btn ghost" href="#/bookings">My bookings</a>`;
  const listing = getListingForBooking(state, booking);
  const role = getRole(booking, state.currentUserId);
  const due = booking.returnDeadline || `${booking.returnDate}T23:59:59`;
  const pickupTime = booking.pickupAt
    ? new Date(booking.pickupAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
    : `${booking.pickupDate} · Pickup time pending`;
  const dueTime = new Date(due).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  const dailyRate = booking.days ? booking.rentalFee / booking.days : 0;
  const lateFeePerDay = dailyRate * 1.5;
  return `<a class="btn ghost" href="#/bookings">← My bookings</a>
    <section class="card narrow-card">
      <div class="item-title-row"><h1>Active booking</h1>${StatusBadge(booking.status)}</div>
      <h2>${escapeHtml(listing.name)}</h2>
      <div class="summary">
        <div class="summary-row"><span>Pickup date and time</span><strong>${escapeHtml(pickupTime)}</strong></div>
        <div class="summary-row"><span>Due date and time</span><strong>${escapeHtml(dueTime)}</strong></div>
        <div class="summary-row"><span>Pickup location</span><strong>${escapeHtml(listing.pickup)}</strong></div>
        <div class="summary-row total"><span>Time remaining</span><strong class="countdown" data-countdown="${escapeHtml(due)}">Calculating…</strong></div>
      </div>
      <div class="summary">
        <div class="summary-row"><span>Booked rental fee</span><strong>${money(booking.rentalFee)}</strong></div>
        <div class="summary-row"><span>Deposit</span><strong class="held">${money(booking.depositAmount)} · ${escapeHtml(booking.depositStatus)}</strong></div>
      </div>
      <div class="notice">Early return: at least one 24-hour rental day is charged; unused full rental days are refunded after both return checklists are confirmed. Late returns are charged at 1.5× the daily rental price per started 24-hour late day (${money(lateFeePerDay)}/day for this booking). Free borrowing has no rental-based late charge. Deposit release follows return checklist confirmation unless a dispute is opened. All settlement is simulated.</div>
      ${booking.status === "active" ? `<button class="btn primary" data-action="start-return" data-id="${escapeHtml(booking.id)}">Return item</button>` : `<a class="btn teal" href="#/return/${encodeURIComponent(booking.id)}">Continue return</a>`}
      <p class="small muted">You are acting as the ${role} for this booking.</p>
    </section>`;
}
