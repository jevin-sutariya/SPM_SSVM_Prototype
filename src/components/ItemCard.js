import { getListingAvailability } from "../services/listingService.js";
import { displayDate } from "../utils/dateUtils.js";
import { escapeHtml, modeLabel, money } from "../utils/html.js";
import { StatusBadge } from "./StatusBadge.js";
import { CategoryMeta, LocationMeta } from "./ListingMeta.js";

export function ItemCard(state, listing) {
  const owner = state.users.find((user) => user.id === listing.ownerId);
  const availability = getListingAvailability(state, listing);
  const price = listing.mode === "borrow"
    ? "Free to borrow"
    : listing.mode === "both"
      ? `Free or ${money(listing.price)} / day`
      : `${money(listing.price)} / day`;
  const photo = listing.coverPhoto || listing.images?.[0] || listing.image;
  const isPaused = listing.status === "paused";
  return `<article class="card item-card">
    ${photo
      ? `<img class="item-image" src="${escapeHtml(photo)}" alt="${escapeHtml(listing.name)}" onerror="this.style.display='none';this.parentElement.classList.add('missing-image')">`
      : '<div class="item-image item-image-placeholder" aria-hidden="true">⌂</div>'}
    <div class="item-content">
      <div class="item-title-row"><h2 class="item-title">${escapeHtml(listing.name)}</h2><span class="price">${price}</span></div>
      <div class="meta-row">${CategoryMeta(listing.category)}${LocationMeta(listing.pickup || "Campus pickup")}</div>
      <p class="small">${escapeHtml(listing.description)}</p>
      <div class="meta-row"><span>${modeLabel(listing.mode)}</span><span>${listing.deposit ? `Security deposit: ${money(listing.deposit)}` : "No deposit"}</span></div>
      <div class="meta-row"><span>${owner ? "Campus member" : ""}</span><span>Declared value: ${money(listing.value)}</span></div>
      ${isPaused
        ? `<div class="notice warn">Not available · Owner has paused this listing</div>`
        : availability
          ? `<div class="notice warn">${availability.status} ${displayDate(availability.pickupDate)}–${displayDate(availability.availableDate)} · Next available ${displayDate(availability.availableDate)}</div>`
          : `<div class="notice good">Available now · ${escapeHtml(listing.availability || "By arrangement")}</div>`}
      <div class="actions"><a class="btn ${isPaused ? "ghost" : "teal"}" href="#/item/${encodeURIComponent(listing.id)}">${isPaused ? "View details" : "View details"}</a>
      ${isPaused ? StatusBadge("paused", "Unavailable") : ""}</div>
    </div>
  </article>`;
}
