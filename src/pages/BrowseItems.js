import { CATEGORIES } from "../utils/constants.js";
import { escapeHtml } from "../utils/html.js";
import { searchListings } from "../services/listingService.js";
import { ItemCard } from "../components/ItemCard.js";

export function BrowseItems({ state, ui }) {
  const rows = searchListings(state, state.currentUserId, ui);
  const categories = ["All categories", ...CATEGORIES];
  return `<h1>Browse campus listings</h1>
    <p class="muted">Search by item, description, owner, or keyword.</p>
    <div class="browse-search">
      <input class="search-input" type="search" data-search placeholder="Search items…" value="${escapeHtml(ui.query)}" aria-label="Search listings">
      <select class="search-input" data-filter="category" aria-label="Filter by category">
        ${categories.map((category) => `<option value="${escapeHtml(category)}" ${ui.category === category ? "selected" : ""}>${escapeHtml(category)}</option>`).join("")}
      </select>
      <button class="btn ghost" type="button" data-action="toggle-advanced-search" aria-expanded="${ui.advancedSearch ? "true" : "false"}">
        ${ui.advancedSearch ? "Hide Advanced Search" : "Advanced Search"}
      </button>
    </div>
    <div class="advanced-search" ${ui.advancedSearch ? "" : "hidden"}>
      <div class="filters" aria-label="Filter by lending mode">
        <button class="chip ${ui.mode === "all" ? "active" : ""}" data-action="mode-filter" data-mode="all">All</button>
        <button class="chip ${ui.mode === "borrow" ? "active" : ""}" data-action="mode-filter" data-mode="borrow">Borrow</button>
        <button class="chip ${ui.mode === "rent" ? "active" : ""}" data-action="mode-filter" data-mode="rent">Rent</button>
        <button class="chip ${ui.mode === "both" ? "active" : ""}" data-action="mode-filter" data-mode="both">Both</button>
      </div>
      <div class="two-col">
        <div class="field"><label for="browse-location">Location</label><input id="browse-location" class="search-input" type="text" data-filter="location" value="${escapeHtml(ui.location)}" placeholder="Campus or area"></div>
        <div class="field"><label for="browse-condition">Item condition</label><select id="browse-condition" class="search-input" data-filter="condition">
          <option value="">Any condition</option>${["Excellent","Good","Fair","Needs repair"].map((condition) => `<option ${ui.condition === condition ? "selected" : ""}>${condition}</option>`).join("")}
        </select></div>
      </div>
      <div class="two-col">
        <div class="field"><label for="browse-date-from">Date From</label><input id="browse-date-from" class="search-input" type="date" data-filter="pickup-date" value="${escapeHtml(ui.pickupDate)}"></div>
        <div class="field"><label for="browse-date-to">Date To</label><input id="browse-date-to" class="search-input" type="date" data-filter="return-date" value="${escapeHtml(ui.returnDate)}"></div>
      </div>
      <div class="two-col">
        <div class="field"><label for="browse-min-price">Minimum price</label><input id="browse-min-price" class="search-input" type="number" min="0" step="1" data-filter="min-price" value="${escapeHtml(ui.minPrice)}"></div>
        <div class="field"><label for="browse-max-price">Maximum price</label><input id="browse-max-price" class="search-input" type="number" min="0" step="1" data-filter="max-price" value="${escapeHtml(ui.maxPrice)}"></div>
      </div>
      <div class="field"><label for="browse-sort">Sorting</label><select id="browse-sort" class="search-input" data-filter="sort">
        <option value="newest" ${ui.sort === "newest" ? "selected" : ""}>Newest</option>
        <option value="price" ${ui.sort === "price" ? "selected" : ""}>Lowest price</option>
        <option value="distance" ${ui.sort === "distance" ? "selected" : ""}>Distance</option>
        <option value="relevance" ${ui.sort === "relevance" ? "selected" : ""}>Relevance</option>
      </select></div>
      <div class="actions"><button class="btn ghost" type="button" data-action="clear-browse-filters">Clear Filters</button></div>
      ${ui.pickupDate && ui.returnDate && ui.returnDate < ui.pickupDate ? '<div class="error-text" role="alert">Date To cannot be earlier than Date From.</div>' : ""}
    </div>
    <div id="listing-results" class="grid">
      ${rows.length ? rows.map((listing) => ItemCard(state, listing)).join("") : '<div class="empty" style="grid-column:1/-1">No listings match those filters yet. Try another category or search term.</div>'}
    </div>`;
}
