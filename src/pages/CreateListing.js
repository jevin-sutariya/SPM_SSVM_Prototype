import { CATEGORIES } from "../utils/constants.js";
import { escapeHtml } from "../utils/html.js";

export function CreateListing({ state, listingId }) {
  const listing = listingId ? state.listings.find((item) => item.id === listingId) : null;
  if (listingId && (!listing || listing.ownerId !== state.currentUserId)) {
    return '<div class="empty">You can only edit your own listing.</div>';
  }
  const value = (key, fallback = "") => escapeHtml(listing ? listing[key] : fallback);
  const borrowOnly = !listing || listing.mode === "borrow";
  return `<a class="btn ghost" href="#/listings">← My listings</a>
    <section class="card narrow-card">
      <h1>${listing ? "Edit listing" : "Create a listing"}</h1>
      <p class="muted">Add accurate details so borrowers know what to expect.</p>
      <form data-form="save-listing" data-id="${listing ? escapeHtml(listing.id) : ""}" novalidate>
        <div class="field"><label for="listing-name">Item name</label><input id="listing-name" name="name" required maxlength="100" value="${value("name")}"></div>
        <div class="field"><label for="listing-description">Description</label><textarea id="listing-description" name="description" required maxlength="1200">${value("description")}</textarea></div>
        <div class="field"><label for="listing-image">Photo or image upload</label><input id="listing-image" type="file" name="image" accept="image/*"><small>Optional image preview; saved locally in this browser.</small>
          <div class="evidence-preview" data-image-preview>${listing?.image ? `<img class="evidence" src="${escapeHtml(listing.image)}" alt="Current listing photo">` : ""}</div>
        </div>
        <div class="two-col">
          <div class="field"><label for="listing-category">Category</label><select id="listing-category" name="category" required>
            ${CATEGORIES.map((category) => `<option value="${escapeHtml(category)}" ${listing?.category === category ? "selected" : ""}>${escapeHtml(category)}</option>`).join("")}
          </select></div>
          <div class="field"><label for="listing-value">Declared item value ($)</label><input id="listing-value" type="number" name="value" min="0" step="1" required value="${value("value", "50")}"></div>
        </div>
        <div class="two-col">
          <div class="field"><label for="listing-mode">Lending mode</label><select id="listing-mode" name="mode" data-listing-mode required>
            <option value="borrow" ${listing?.mode === "borrow" ? "selected" : ""}>Borrow (free)</option>
            <option value="rent" ${listing?.mode === "rent" ? "selected" : ""}>Rent</option>
            <option value="both" ${listing?.mode === "both" ? "selected" : ""}>Both borrow and rent</option>
          </select></div>
          <div class="field"><label for="listing-price">Daily rental price ($)</label><input id="listing-price" type="number" name="price" data-rental-price min="0" step="0.01" value="${value("price", "0")}" ${borrowOnly ? "disabled" : ""}>
            <small data-price-help>${borrowOnly ? "Free borrowing has no rental charge." : "Required for rent and both modes."}</small>
          </div>
        </div>
        <div class="two-col">
          <div class="field"><label for="listing-deposit">Refundable deposit ($)</label><input id="listing-deposit" type="number" name="deposit" min="0" step="0.01" required value="${value("deposit", "0")}"><small>Can be required for borrowing and/or renting.</small></div>
          <div class="field"><label for="listing-availability">Availability</label><input id="listing-availability" name="availability" required maxlength="120" value="${value("availability", "By arrangement")}"></div>
        </div>
        <div class="field"><label for="listing-pickup">Pickup location</label><input id="listing-pickup" name="pickup" required maxlength="160" value="${value("pickup", "Concordia campus")}"></div>
        <div class="error-text" data-error role="alert"></div>
        <div class="actions"><button class="btn teal">${listing ? "Save changes" : "Publish listing"}</button><a class="btn ghost" href="#/listings">Cancel</a></div>
      </form>
      <div class="notice">Identity verification is simulated. Verified users are required to publish a listing.</div>
    </section>`;
}
