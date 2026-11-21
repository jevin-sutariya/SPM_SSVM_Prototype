import { CATEGORIES } from "../utils/constants.js";
import { escapeHtml } from "../utils/html.js";
import { searchListings } from "../services/listingService.js";
import { ItemCard } from "../components/ItemCard.js";

export function BrowseItems({ state, ui }) {
  const rows = searchListings(state, state.currentUserId, ui);
  const categories = ["All categories", ...CATEGORIES];
  return `<h1>Browse campus listings</h1>
    <p class="muted">Search by item, description, owner, or keyword. Browse by category and borrowing mode.</p>
    <div class="toolbar">
      <input class="search-input" type="search" data-search placeholder="Search items…" value="${escapeHtml(ui.query)}" aria-label="Search listings">
      <select class="search-input" data-filter="category" aria-label="Filter by category">
        ${categories.map((category) => `<option value="${escapeHtml(category)}" ${ui.category === category ? "selected" : ""}>${escapeHtml(category)}</option>`).join("")}
      </select>
      <div class="filters" aria-label="Filter by lending mode">
        <button class="chip ${ui.mode === "all" ? "active" : ""}" data-action="mode-filter" data-mode="all">All</button>
        <button class="chip ${ui.mode === "borrow" ? "active" : ""}" data-action="mode-filter" data-mode="borrow">Free Lending</button>
        <button class="chip ${ui.mode === "rent" ? "active" : ""}" data-action="mode-filter" data-mode="rent">For Rent</button>
      </div>
    </div>
    <div id="listing-results" class="grid">
      ${rows.length ? rows.map((listing) => ItemCard(state, listing)).join("") : '<div class="empty" style="grid-column:1/-1">No listings match those filters yet. Try another category or search term.</div>'}
    </div>`;
}
