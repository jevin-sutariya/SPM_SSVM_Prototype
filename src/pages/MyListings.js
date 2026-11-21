import { getListingAvailability } from "../services/listingService.js";
import { displayDate } from "../utils/dateUtils.js";
import { escapeHtml, modeLabel, money } from "../utils/html.js";
import { StatusBadge } from "../components/StatusBadge.js";

export function MyListings({ state, ui }) {
  const rows = state.listings
    .filter((listing) => listing.ownerId === state.currentUserId)
    .sort((a, b) => ui.sort === "price-low" ? a.price - b.price
      : ui.sort === "price-high" ? b.price - a.price
        : b.createdAt.localeCompare(a.createdAt))
    .filter((listing) => listing.status !== "deleted" || ui.showDeleted);
  const filtered = rows.filter((listing) => ui.mode === "all" ||
    listing.mode === ui.mode);

  return `<div class="item-title-row"><div><h1>My Listings</h1><p class="muted">Create and manage the items you share with campus.</p></div><div class="actions"><a class="btn ghost" href="#/owner">Owner dashboard</a><a class="btn primary" href="#/listing/new">+ Create listing</a></div></div>
    <div class="toolbar">
      <label class="small">Sort by <select data-filter="sort">
        <option value="newest" ${ui.sort === "newest" ? "selected" : ""}>Date added</option>
        <option value="price-low" ${ui.sort === "price-low" ? "selected" : ""}>Price: low to high</option>
        <option value="price-high" ${ui.sort === "price-high" ? "selected" : ""}>Price: high to low</option>
      </select></label>
      <div class="filters">
        <button class="chip ${ui.mode === "all" ? "active" : ""}" data-action="listing-filter" data-mode="all">All modes</button>
        <button class="chip ${ui.mode === "borrow" ? "active" : ""}" data-action="listing-filter" data-mode="borrow">Free lending</button>
        <button class="chip ${ui.mode === "rent" ? "active" : ""}" data-action="listing-filter" data-mode="rent">For rent</button>
      </div>
      <label class="small checkline"><input type="checkbox" data-show-deleted ${ui.showDeleted ? "checked" : ""}> Show deleted</label>
    </div>
    <div class="grid">${filtered.map((listing) => {
      const availability = getListingAvailability(state, listing);
      return `<article class="card">
        <div class="item-title-row"><h2>${escapeHtml(listing.name)}</h2>${StatusBadge(listing.status, listing.status[0].toUpperCase() + listing.status.slice(1))}</div>
        ${availability ? `<p class="small">${availability.status} ${displayDate(availability.pickupDate)}–${displayDate(availability.availableDate)} · Next available ${displayDate(availability.availableDate)}</p>` : '<p class="small muted">No active bookings · Available now</p>'}
        <div class="listing-meta-list">
          <div><span>Mode / rental price</span><strong>${modeLabel(listing.mode)} · ${listing.mode === "borrow" ? "Free" : `${money(listing.price)} / day`}</strong></div>
          <div><span>Refundable deposit</span><strong>${money(listing.deposit)}</strong></div>
        </div>
        <p class="small muted">${escapeHtml(listing.availability)} · ${escapeHtml(listing.pickup)}</p>
        ${listing.status !== "deleted" ? `<div class="actions">
          <a class="btn ghost" href="#/listing/edit/${encodeURIComponent(listing.id)}">Edit</a>
          <button class="btn ghost" data-action="toggle-listing" data-id="${escapeHtml(listing.id)}">${listing.status === "paused" ? "Unpause" : "Pause"}</button>
          <button class="btn danger" data-action="delete-listing" data-id="${escapeHtml(listing.id)}">Delete</button>
        </div>` : ""}
      </article>`;
    }).join("") || '<div class="empty" style="grid-column:1/-1">No listings in this filter. Create your first campus listing.</div>'}</div>`;
}
