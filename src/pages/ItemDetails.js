import { getListingAvailability } from "../services/listingService.js";
import { displayDate, futureDate } from "../utils/dateUtils.js";
import { escapeHtml, isVerified, modeLabel, money } from "../utils/html.js";
import { StatusBadge } from "../components/StatusBadge.js";
import { DEPOSIT_VALUE_THRESHOLD } from "../utils/constants.js";

export function ItemDetails({ state, listingId }) {
  const listing = state.listings.find((item) => item.id === listingId);
  if (!listing || listing.status === "deleted") return '<div class="empty">This listing is no longer available.</div>';
  const owner = state.users.find((user) => user.id === listing.ownerId);
  const availability = getListingAvailability(state, listing);
  const canRent = listing.mode === "rent";
  const isMine = listing.ownerId === state.currentUserId;
  const unavailable = listing.status !== "active";
  return `<a class="btn ghost" href="#/browse">← Back to browse</a>
    <section class="card narrow-card detail-card">
      ${listing.image ? `<img class="detail-image" src="${escapeHtml(listing.image)}" alt="${escapeHtml(listing.name)}">` : ""}
      <div class="item-title-row"><h1>${escapeHtml(listing.name)}</h1>${unavailable ? StatusBadge("paused", "Unavailable") : ""}</div>
      <div class="meta-row"><span>${escapeHtml(listing.category)}</span><span>${owner && isVerified(owner) ? '<span class="badge">✓ Verified owner</span>' : "Owner not verified"}</span><span>Declared value: ${money(listing.value)}</span></div>
      <p class="pre-line">${escapeHtml(listing.description)}</p>
      <p><b>Availability:</b> ${escapeHtml(listing.availability)}<br><b>Pickup:</b> ${escapeHtml(listing.pickup)}</p>
      <div class="summary">
        <div class="summary-row"><span>Borrowing mode</span><strong>${modeLabel(listing.mode)}</strong></div>
        <div class="summary-row"><span>Daily rental charge</span><strong>${canRent ? `${money(listing.price)} / day` : "Free"}</strong></div>
        <div class="summary-row"><span>Refundable deposit</span><strong class="held">${listing.deposit ? `${money(listing.deposit)} (held on approval)` : "None"}</strong></div>
      </div>
      ${listing.value > DEPOSIT_VALUE_THRESHOLD && listing.deposit <= 0
        ? `<div class="notice warn">This item is above the $${DEPOSIT_VALUE_THRESHOLD} value threshold and needs a refundable deposit before it can be published.</div>`
        : ""}
      ${unavailable
        ? '<div class="notice warn">This item is paused by its owner and cannot be requested right now.</div>'
        : availability
          ? `<div class="notice warn">${availability.status} ${displayDate(availability.pickupDate)}–${displayDate(availability.availableDate)} · Next available ${displayDate(availability.availableDate)}</div>`
          : `<div class="notice good">Available now · ${escapeHtml(listing.availability || "By arrangement")}</div>`}
      ${owner ? `<p class="small muted">Listed by ${escapeHtml(owner.name)}${isVerified(owner) ? " · identity verified" : ""}</p>` : ""}
      ${isMine
        ? '<div class="notice">This is your listing. Manage it in My Listings.</div>'
        : unavailable
          ? ""
          : `<form data-form="request-booking" data-id="${escapeHtml(listing.id)}" novalidate>
            <div class="two-col">
              <div class="field"><label for="pickup-date">Pickup date</label><input id="pickup-date" type="date" name="pickupDate" min="${futureDate(0)}" value="${futureDate(1)}" required></div>
              <div class="field"><label for="return-date">Return date</label><input id="return-date" type="date" name="returnDate" min="${futureDate(1)}" value="${futureDate(3)}" required></div>
            </div>
            ${canRent ? `<div class="field"><label for="request-mode">Request type</label><select name="requestMode" id="request-mode"><option value="rent">Rent · ${money(listing.price)} per day</option></select></div>` : '<input type="hidden" name="requestMode" value="borrow">'}
            <div id="request-estimate" class="summary" aria-live="polite"></div>
            <div class="error-text" data-error role="alert"></div><button class="btn primary">Send booking request</button>
          </form>
          <div class="notice">Verified users only may request, list, or message. This prototype does not provide real-time messaging. Deposits are simulated holds; no real payment is made.</div>`}
    </section>`;
}
