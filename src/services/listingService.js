import { isVerified, makeId } from "../utils/html.js";
import { datesOverlap, dateString } from "../utils/dateUtils.js";
import { DEPOSIT_VALUE_THRESHOLD } from "../utils/constants.js";

export function getListing(state, id) {
  return state.listings.find((listing) => listing.id === id);
}

export function getUnresolvedDisputeForListing(state, listingId) {
  return state.disputes.find((dispute) =>
    dispute.status !== "Resolved" &&
    state.bookings.some((booking) => booking.id === dispute.bookingId && booking.listingId === listingId)
  ) || null;
}

export function getListingAvailability(state, listing) {
  const today = dateString();
  const bookings = state.bookings
    .filter((booking) => booking.listingId === listing.id &&
      ["approved", "unavailable", "active", "returning", "disputed"].includes(booking.status) &&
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
    status: first.status === "unavailable" ? "Unavailable"
      : ["active", "returning"].includes(first.status) ? "On loan" : "Reserved",
    pickupDate: first.pickupDate,
    availableDate
  };
}

export function searchListings(state, userId, filters) {
  const query = String(filters.query || "").trim().toLowerCase();
  const rows = state.listings.filter((listing) => {
    if (listing.status !== "active" || listing.ownerId === userId ||
        getUnresolvedDisputeForListing(state, listing.id)) return false;
    const owner = state.users.find((user) => user.id === listing.ownerId);
    const content = [listing.name, listing.description, listing.keywords, listing.category, owner?.name].join(" ").toLowerCase();
    const modeMatch = filters.mode === "all" || listing.mode === filters.mode ||
      (listing.mode === "both" && ["borrow", "rent"].includes(filters.mode));
    const pickupDate = filters.pickupDate || filters.date;
    const returnDate = filters.returnDate;
    const invalidRange = pickupDate && returnDate && returnDate < pickupDate;
    if (invalidRange) return false;
    const dateAvailable = !pickupDate || (!returnDate
      ? !state.bookings.some((booking) =>
          booking.listingId === listing.id &&
          ["approved", "unavailable", "active", "returning", "disputed"].includes(booking.status) &&
          booking.pickupDate <= pickupDate && booking.returnDate >= pickupDate
        )
      : !state.bookings.some((booking) =>
          booking.listingId === listing.id &&
          ["approved", "unavailable", "active", "returning", "disputed"].includes(booking.status) &&
          booking.pickupDate < returnDate && pickupDate < booking.returnDate
        ));
    const distanceOk = !filters.distanceKm || !listing.distanceKm ||
      Number(listing.distanceKm) <= Number(filters.distanceKm);
    const locationMatch = !filters.location || String(listing.pickup || "").toLowerCase().includes(String(filters.location).toLowerCase());
    const conditionMatch = !filters.condition || String(listing.condition || "").toLowerCase() === String(filters.condition).toLowerCase();
    const minOk = !Number.isFinite(Number(filters.minPrice)) || Number(listing.price || 0) >= Number(filters.minPrice);
    const maxOk = !Number.isFinite(Number(filters.maxPrice)) || Number(listing.price || 0) <= Number(filters.maxPrice);
    return modeMatch && dateAvailable && distanceOk && locationMatch && conditionMatch && minOk && maxOk &&
      (filters.category === "All categories" || listing.category === filters.category) &&
      (!query || content.includes(query));
  });
  if (filters.sort === "price") rows.sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
  else if (filters.sort === "distance") rows.sort((a, b) => Number(a.distanceKm || 999) - Number(b.distanceKm || 999));
  else if (filters.sort === "relevance" && query) rows.sort((a, b) =>
    String(a.name || "").toLowerCase().indexOf(query) - String(b.name || "").toLowerCase().indexOf(query)
  );
  else rows.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  return rows;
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
  if (listing.status === "paused") {
    if (getUnresolvedDisputeForListing(state, listing.id)) {
      throw new Error("This item cannot be reactivated while a related dispute is under review.");
    }
    listing.status = "active";
    const report = listing.unavailabilityReport;
    if (report && !report.resolvedAt) {
      report.resolvedAt = new Date().toISOString();
      report.resolvedBy = userId;
      state.bookings
        .filter((booking) => booking.unavailabilityReport?.id === report.id)
        .forEach((booking) => {
          booking.unavailabilityReport.resolvedAt = report.resolvedAt;
          if (booking.status === "unavailable") {
            booking.status = "approved";
            booking.borrowerNotice = {
              type: "item-availability-resolved",
              reason: report.reason,
              createdAt: report.resolvedAt
            };
            const request = state.requests.find((item) => item.id === booking.requestId);
            if (request && request.status === "unavailable") {
              request.status = "approved";
              request.unavailabilityResolvedAt = report.resolvedAt;
            }
          }
        });
    }
  } else {
    listing.status = "paused";
  }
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
    ["approved", "unavailable", "active", "returning", "disputed"].includes(booking.status) &&
    datesOverlap(pickupDate, returnDate, booking.pickupDate, booking.returnDate)
  );
}
