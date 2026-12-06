import { CATEGORIES } from "../utils/constants.js";
import { DEPOSIT_VALUE_THRESHOLD, DEFAULT_DEPOSIT_RATIO } from "../utils/constants.js";
import { escapeHtml } from "../utils/html.js";

export function CreateListing({ state, listingId }) {
  const listing = listingId ? state.listings.find((item) => item.id === listingId) : null;
  if (listingId && (!listing || listing.ownerId !== state.currentUserId)) {
    return '<div class="empty">You can only edit your own listing.</div>';
  }
  const value = (key, fallback = "") => escapeHtml(listing ? listing[key] : fallback);
  const borrowOnly = !listing || listing.mode === "borrow";
  const initialItemValue = listing ? Number(listing.value || 0) : 50;
  const initialDeposit = listing
    ? Number(listing.deposit || 0)
    : initialItemValue > DEPOSIT_VALUE_THRESHOLD
      ? Math.round(initialItemValue * DEFAULT_DEPOSIT_RATIO * 100) / 100
      : 0;
  return `<a class="btn ghost" href="#/listings">← My listings</a>
    <section class="card narrow-card">
      <h1>${listing ? "Edit listing" : "Create a listing"}</h1>
      <p class="muted">Add accurate details so borrowers know what to expect.</p>
      <form data-form="save-listing" data-id="${listing ? escapeHtml(listing.id) : ""}" novalidate>
        <div class="field"><label for="listing-name">Item name</label><input id="listing-name" name="name" required maxlength="100" value="${value("name")}"></div>
        <div class="field"><label for="listing-description">Description</label><textarea id="listing-description" name="description" required maxlength="1200">${value("description")}</textarea></div>
        <div class="field"><label for="listing-image">Product photos</label><input id="listing-image" type="file" name="images" accept="image/jpeg,image/png,image/webp" multiple><small>Up to 5 photos. JPEG, PNG or WebP.</small>
          <div class="evidence-preview" data-image-preview>${(listing?.images?.length ? listing.images : listing?.image ? [listing.image] : []).map((photo) => `<img class="evidence" src="${escapeHtml(photo)}" alt="Current listing photo">`).join("")}</div>
        </div>
        <div class="two-col">
          <div class="field"><label for="listing-category">Category</label><select id="listing-category" name="category" required>
            ${CATEGORIES.map((category) => `<option value="${escapeHtml(category)}" ${listing?.category === category ? "selected" : ""}>${escapeHtml(category)}</option>`).join("")}
          </select></div>
          <div class="field"><label for="listing-condition">Condition</label><select id="listing-condition" name="condition" required>
            ${["Excellent","Good","Fair","Needs repair"].map((condition) => `<option ${listing?.condition === condition ? "selected" : ""}>${condition}</option>`).join("")}
          </select></div>
          <div class="field"><label for="listing-value">Declared item value ($)</label><input id="listing-value" type="number" name="value" min="0" step="1" required value="${value("value", "50")}"><small>Items above $${DEPOSIT_VALUE_THRESHOLD} require a security deposit.</small></div>
        </div>
        <div class="two-col">
          <div class="field"><label for="listing-mode">Lending mode</label><select id="listing-mode" name="mode" data-listing-mode required>
            <option value="borrow" ${listing?.mode === "borrow" ? "selected" : ""}>Borrow (free)</option>
            <option value="rent" ${listing?.mode === "rent" ? "selected" : ""}>Rent</option>
            <option value="both" ${listing?.mode === "both" ? "selected" : ""}>Borrow or rent</option>
          </select></div>
          <div class="field"><label for="listing-price">Daily rental price ($)</label><input id="listing-price" type="number" name="price" data-rental-price min="0" step="0.01" value="${value("price", "0")}" ${borrowOnly ? "disabled" : ""}>
            <small data-price-help>${borrowOnly ? "Free borrowing has no rental charge." : "Required for rental listings."}</small>
          </div>
        </div>
        <div class="two-col">
          <div class="field"><label for="listing-deposit">Security deposit ($)</label><input id="listing-deposit" type="number" name="deposit" min="0" step="0.01" required data-auto-deposit="true" value="${listing ? value("deposit", "0") : initialDeposit}"><small>Default is 70% of declared value for items above $${DEPOSIT_VALUE_THRESHOLD}. Both free lending and rental can require a deposit.</small></div>
          <div class="field"><label for="listing-availability">Availability</label><input id="listing-availability" name="availability" required maxlength="120" value="${value("availability", "By arrangement")}"></div>
        </div>
        <div class="field"><label for="listing-pickup">Pickup location</label><input id="listing-pickup" name="pickup" required maxlength="160" value="${value("pickup", "Concordia campus")}"></div>
        <div class="error-text" data-error role="alert"></div>
        <div class="actions"><button class="btn teal">${listing ? "Save changes" : "Publish listing"}</button><a class="btn ghost" href="#/listings">Cancel</a></div>
      </form>
      <div class="notice">Identity verification is required before publishing a listing. Secure identity verification is not currently available.</div>
    </section>`;
}
