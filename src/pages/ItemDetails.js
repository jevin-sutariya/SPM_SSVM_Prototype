import { getListingAvailability, getUnresolvedDisputeForListing } from "../services/listingService.js?disputes=1";
import { displayDate, futureDate } from "../utils/dateUtils.js";
import { escapeHtml, modeLabel, money } from "../utils/html.js";
import { StatusBadge } from "../components/StatusBadge.js";
import { CategoryMeta, LocationMeta } from "../components/ListingMeta.js";
import { DEPOSIT_VALUE_THRESHOLD } from "../utils/constants.js";

export function ItemDetails({ state, listingId }) {
  const listing = state.listings.find((item) => item.id === listingId);
  if (!listing || listing.status === "deleted") return '<div class="empty">This listing is no longer available.</div>';
  const owner = state.users.find((user) => user.id === listing.ownerId);
  const availability = getListingAvailability(state, listing);
  const activeDispute = getUnresolvedDisputeForListing(state, listing.id);
  const canRent = ["rent", "both"].includes(listing.mode);
  const canBorrow = ["borrow", "both"].includes(listing.mode);
  const isMine = listing.ownerId === state.currentUserId;
  const unavailable = listing.status !== "active" || Boolean(activeDispute);
  const ownerReviews = (state.reviews || []).filter((review) =>
    review.revieweeId === listing.ownerId && review.status !== "Hidden"
  );
  const average = ownerReviews.length
    ? (ownerReviews.reduce((sum, review) => sum + Number(review.rating || 0), 0) / ownerReviews.length).toFixed(1)
    : "New";
  return `<a class="btn ghost" href="#/browse">← Back to browse</a>
    <section class="card narrow-card detail-card">
      ${listing.image ? `<img class="detail-image" src="${escapeHtml(listing.image)}" alt="${escapeHtml(listing.name)}">` : ""}
      <div class="item-title-row"><h1>${escapeHtml(listing.name)}</h1>${unavailable ? StatusBadge("paused", "Unavailable") : ""}</div>
      <div class="meta-row">${CategoryMeta(listing.category)}<span>${owner ? "Campus member" : ""}</span><span>Declared value: ${money(listing.value)}</span></div>
      <p class="pre-line">${escapeHtml(listing.description)}</p>
      <p><b>Availability:</b> ${escapeHtml(listing.availability)}</p>
      <p class="meta-row">${LocationMeta(listing.pickup)}</p>
      <div class="summary">
        <div class="summary-row"><span>Borrowing mode</span><strong>${listing.mode === "both" ? "Borrow or rent" : modeLabel(listing.mode)}</strong></div>
        <div class="summary-row"><span>Rental fee</span><strong>${canRent ? `${money(listing.price)} / day` : "Free"}</strong></div>
        <div class="summary-row"><span>Security deposit</span><strong class="held">${listing.deposit ? money(listing.deposit) : "None"}</strong></div>
      </div>
      ${listing.value > DEPOSIT_VALUE_THRESHOLD && listing.deposit <= 0
        ? `<div class="notice warn">This item is above the $${DEPOSIT_VALUE_THRESHOLD} value threshold and needs a security deposit before it can be published.</div>`
        : ""}
      ${unavailable
        ? activeDispute
          ? '<div class="notice warn">Booking requests are paused while a dispute involving this item is under review.</div>'
          : `<div class="notice warn">This item is unavailable${listing.unavailabilityReport?.reason ? `: ${escapeHtml(listing.unavailabilityReport.reason)}` : " because it is paused by its owner"} and cannot be requested right now.</div>`
        : availability
          ? `<div class="notice warn">${availability.status} ${displayDate(availability.pickupDate)}–${displayDate(availability.availableDate)} · Next available ${displayDate(availability.availableDate)}</div>`
          : `<div class="notice good">Available now · ${escapeHtml(listing.availability || "By arrangement")}</div>`}
      ${owner ? `<p class="small muted">Listed by ${escapeHtml(owner.name)} · Campus member</p>` : ""}
      ${owner ? `<p class="small">Owner rating: <b>${escapeHtml(average)}</b> · ${ownerReviews.length} review${ownerReviews.length === 1 ? "" : "s"}</p>` : ""}
      ${isMine
        ? '<div class="notice">This is your listing. Manage it in My Listings.</div>'
        : unavailable
          ? ""
          : `<form data-form="request-booking" data-id="${escapeHtml(listing.id)}" novalidate>
            <div class="two-col">
              <div class="field"><label for="pickup-date">Pickup date</label><input id="pickup-date" type="date" name="pickupDate" min="${futureDate(0)}" value="${futureDate(1)}" required></div>
              <div class="field"><label for="return-date">Return date</label><input id="return-date" type="date" name="returnDate" min="${futureDate(1)}" value="${futureDate(3)}" required></div>
            </div>
            ${listing.mode === "both"
              ? `<div class="field"><label for="request-mode">Request type</label><select name="requestMode" id="request-mode"><option value="borrow">Borrow free</option><option value="rent">Rent · ${money(listing.price)} per day</option></select></div>`
              : canRent
                ? `<div class="field"><label for="request-mode">Request type</label><select name="requestMode" id="request-mode"><option value="rent">Rent · ${money(listing.price)} per day</option></select></div>`
                : '<input type="hidden" name="requestMode" value="borrow">'}
            <div id="request-estimate" class="summary" aria-live="polite"></div>
            <div class="error-text" data-error role="alert"></div><button class="btn primary">Send booking request</button>
          </form>
          <div class="notice">Requests are subject to owner approval. Payment processing and deposit authorization are not currently available; no funds are charged or held.</div>`}
    </section>`;
}
