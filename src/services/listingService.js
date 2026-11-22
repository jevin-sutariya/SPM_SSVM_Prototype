import { isVerified, makeId } from "../utils/html.js";
import { datesOverlap, dateString } from "../utils/dateUtils.js";
import { DEPOSIT_VALUE_THRESHOLD } from "../utils/constants.js";

export function getListing(state, id) {
  return state.listings.find((listing) => listing.id === id);
}

export function getListingAvailability(state, listing) {
  const today = dateString();
  const bookings = state.bookings
    .filter((booking) => booking.listingId === listing.id &&
      ["approved", "active", "returning", "disputed"].includes(booking.status) &&
      booking.returnDate >= today)
    .sort((a, b) => a.pickupDate.localeCompare(b.pickupDate));
  if (!bookings.length) return null;

  const first = bookings[0];
  let availableDate = first.returnDate;
  for (const booking of bookings.slice(1)) {
    if (booking.pickupDate > availableDate) break;
    if (booking.returnDate > availableDate) availableDate = booking.returnDate;
  }
  return {
    status: ["active", "returning"].includes(first.status) ? "On loan" : "Reserved",
    pickupDate: first.pickupDate,
    availableDate
  };
}

export function searchListings(state, userId, filters) {
  const query = filters.query.trim().toLowerCase();
  return state.listings.filter((listing) => {
    if (listing.status !== "active" || listing.ownerId === userId) return false;
    const owner = state.users.find((user) => user.id === listing.ownerId);
    const content = [listing.name, listing.description, listing.keywords, listing.category, owner?.name].join(" ").toLowerCase();
    const modeMatch = filters.mode === "all" || listing.mode === filters.mode;
    return modeMatch && (filters.category === "All categories" || listing.category === filters.category) &&
      (!query || content.includes(query));
  });
}

export function saveListing(state, userId, values, listingId) {
  const owner = state.users.find((user) => user.id === userId);
  if (!isVerified(owner)) throw new Error("Identity verification is required before publishing a listing, but verification is not currently available.");
  if (!values.name || !values.description || !values.availability || !values.pickup) {
    throw new Error("Complete all required fields.");
  }
  if (![values.price, values.deposit, values.value].every((amount) => Number.isFinite(amount) && amount >= 0)) {
    throw new Error("Enter valid non-negative amounts for price, deposit, and item value.");
  }
  if (values.mode === "borrow" && values.price !== 0) throw new Error("Free borrowing listings must have a daily rental price of $0.");
  if (values.mode === "rent" && values.price <= 0) throw new Error("Rental listings need a daily rental price greater than $0.");
  if (values.value > DEPOSIT_VALUE_THRESHOLD && values.deposit <= 0) {
    throw new Error(`Items declared above $${DEPOSIT_VALUE_THRESHOLD} require a refundable deposit.`);
  }

  const existing = listingId ? getListing(state, listingId) : null;
  if (listingId && (!existing || existing.ownerId !== userId)) throw new Error("You can only edit your own listing.");
  const listing = {
    ...(existing || {
      id: makeId("listing"),
      ownerId: userId,
      createdAt: new Date().toISOString(),
      status: "active"
    }),
    ...values,
    keywords: `${values.name} ${values.description}`.toLowerCase()
  };
  if (existing) Object.assign(existing, listing);
  else state.listings.unshift(listing);
  return { listing, updated: Boolean(existing) };
}

export function toggleListing(state, userId, listingId) {
  const listing = getListing(state, listingId);
  if (!listing || listing.ownerId !== userId || listing.status === "deleted") {
    throw new Error("You can only pause or activate your own listing.");
  }
  listing.status = listing.status === "paused" ? "active" : "paused";
  return listing;
}

export function deleteListing(state, userId, listingId) {
  const listing = getListing(state, listingId);
  if (!listing || listing.ownerId !== userId) throw new Error("You can only delete your own listing.");
  listing.status = "deleted";
  return listing;
}

export function findApprovedCollision(state, listingId, pickupDate, returnDate, excludeId) {
  return state.bookings.some((booking) =>
    booking.id !== excludeId && booking.listingId === listingId &&
    ["approved", "active", "returning", "disputed"].includes(booking.status) &&
    datesOverlap(pickupDate, returnDate, booking.pickupDate, booking.returnDate)
  );
}
