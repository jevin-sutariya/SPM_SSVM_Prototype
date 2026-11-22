import { CHECKLIST_LABELS } from "../utils/constants.js";
import { dayCount, datesOverlap, dateString } from "../utils/dateUtils.js";
import { isVerified, makeId } from "../utils/html.js";
import { getListing, findApprovedCollision } from "./listingService.js";
import { createTransaction, serviceFee } from "./paymentService.js";

const BOOKED_STATUSES = ["approved", "active", "returning", "disputed"];

function randomCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function rentalPrice(listing, requestedMode) {
  return requestedMode === "rent" && listing.mode === "rent" ? Number(listing.price) : 0;
}

export function getBooking(state, id) {
  return state.bookings.find((booking) => booking.id === id);
}

export function getListingForBooking(state, booking) {
  return getListing(state, booking.listingId) || booking.listingSnapshot;
}

export function getRole(booking, userId) {
  return booking.ownerId === userId ? "owner" : "borrower";
}

export function createRequest(state, borrowerId, input) {
  const borrower = state.users.find((user) => user.id === borrowerId);
  const listing = getListing(state, input.listingId);
  if (!isVerified(borrower)) throw new Error("Identity verification is required before requesting a booking, but verification is not currently available.");
  if (!listing || listing.status !== "active" || listing.ownerId === borrowerId) {
    throw new Error("This listing is unavailable for your account.");
  }

  const { pickupDate, returnDate, requestMode } = input;
  if (!pickupDate || !returnDate || pickupDate < dateString() || returnDate <= pickupDate) {
    throw new Error("Choose a pickup date today or later and a return date after pickup.");
  }
  if (listing.availability?.toLowerCase().includes("weekdays")) {
    const pickupDay = new Date(`${pickupDate}T12:00:00`).getDay();
    if (pickupDay === 0 || pickupDay === 6) throw new Error("This listing is available on weekdays only.");
  }
  const duplicate = state.requests.some((request) => {
    if (request.listingId !== listing.id || request.borrowerId !== borrowerId) return false;
    if (request.status === "pending") return true;
    if (request.status !== "approved" || !request.bookingId) return false;
    const booking = getBooking(state, request.bookingId);
    return booking && BOOKED_STATUSES.includes(booking.status);
  });
  if (duplicate) throw new Error("You already have an open request for this item. Check My Bookings before submitting another.");
  if (findApprovedCollision(state, listing.id, pickupDate, returnDate)) {
    throw new Error("Those dates overlap an approved booking. Choose different dates.");
  }
  if (!["borrow", "rent"].includes(requestMode) ||
      (requestMode === "rent" && listing.mode !== "rent") ||
      (requestMode === "borrow" && listing.mode !== "borrow")) {
    throw new Error("This listing does not support the selected borrowing mode.");
  }

  const days = dayCount(pickupDate, returnDate);
  const rentalFee = rentalPrice(listing, requestMode) * days;
  const request = {
    id: makeId("request"),
    listingId: listing.id,
    listingSnapshot: { ...listing },
    borrowerId,
    ownerId: listing.ownerId,
    pickupDate,
    returnDate,
    days,
    mode: requestMode === "rent" ? "Rent" : "Free borrowing",
    rentalFee,
    serviceFee: serviceFee(rentalFee),
    depositAmount: Number(listing.deposit || 0),
    status: "pending",
    bookingId: null,
    createdAt: new Date().toISOString()
  };
  state.requests.unshift(request);
  return request;
}

export function approveRequest(state, ownerId, requestId) {
  const request = state.requests.find((item) => item.id === requestId);
  if (!request || request.ownerId !== ownerId || request.status !== "pending") {
    throw new Error("This request is not available to approve.");
  }
  const listing = getListing(state, request.listingId);
  if (!listing || listing.status !== "active") {
    request.status = "declined";
    request.declineReason = "The listing is paused or deleted and is no longer available.";
    return { request, booking: null, conflict: true };
  }
  if (findApprovedCollision(state, request.listingId, request.pickupDate, request.returnDate)) {
    request.status = "declined";
    request.declineReason = "Dates overlap a booking that has already been approved.";
    return { request, booking: null, conflict: true };
  }

  const booking = {
    id: makeId("booking"),
    requestId: request.id,
    listingId: request.listingId,
    listingSnapshot: { ...listing },
    borrowerId: request.borrowerId,
    ownerId: request.ownerId,
    pickupDate: request.pickupDate,
    returnDate: request.returnDate,
    days: request.days,
    rentalFee: request.rentalFee,
    serviceFee: request.serviceFee,
    depositAmount: request.depositAmount,
    depositStatus: request.depositAmount ? "Not processed" : "No deposit",
    status: "approved",
    pickupCodes: null,
    returnCodes: null,
    pickupExchange: { owner: false, borrower: false },
    returnExchange: { owner: false, borrower: false },
    pickupChecks: { owner: {}, borrower: {} },
    returnChecks: { owner: {}, borrower: {} },
    pickupEvidence: [],
    returnEvidence: [],
    pickupConfirmed: { owner: false, borrower: false },
    returnConfirmed: { owner: false, borrower: false },
    condition: "acceptable",
    createdAt: new Date().toISOString()
  };
  state.bookings.unshift(booking);
  request.status = "approved";
  request.bookingId = booking.id;

  state.requests
    .filter((other) => other.id !== request.id && other.listingId === request.listingId &&
      other.status === "pending" &&
      datesOverlap(request.pickupDate, request.returnDate, other.pickupDate, other.returnDate))
    .forEach((other) => {
      other.status = "declined";
      other.declineReason = "Automatically declined because another overlapping request was approved.";
    });
  createTransaction(state, booking, listing);
  return { request, booking, conflict: false };
}

export function declineRequest(state, ownerId, requestId, reason = "") {
  const request = state.requests.find((item) => item.id === requestId);
  if (!request || request.ownerId !== ownerId || request.status !== "pending") {
    throw new Error("This request is not available to decline.");
  }
  request.status = "declined";
  request.declineReason = reason.trim() || "Declined by owner.";
  return request;
}

export function startExchange(booking, phase) {
  const codesKey = `${phase}Codes`;
  if (!booking[codesKey]) {
    booking[codesKey] = { borrower: randomCode(), owner: randomCode() };
  }
  return booking[codesKey];
}

export function confirmExchange(booking, phase, userId, enteredCode) {
  const codes = booking[`${phase}Codes`];
  if (!codes) throw new Error("The code exchange has not started.");
  const role = getRole(booking, userId);
  const otherRole = role === "owner" ? "borrower" : "owner";
  if (enteredCode !== codes[otherRole]) {
    throw new Error("That code does not match. Ask the other person to show their private code.");
  }
  booking[`${phase}Exchange`][role] = true;
  if (phase === "return" && booking.returnExchange.owner && booking.returnExchange.borrower && booking.status !== "disputed") {
    booking.status = "returning";
  }
  return { role, bothConfirmed: booking[`${phase}Exchange`].owner && booking[`${phase}Exchange`].borrower };
}

export function completeChecklist(booking, phase, userId, checks, evidence = [], options = {}) {
  const exchange = booking[`${phase}Exchange`];
  if (!exchange.owner || !exchange.borrower) throw new Error("Both exchange codes must be confirmed first.");
  const allChecked = CHECKLIST_LABELS.every((_, index) => checks[index]);
  if (!allChecked) throw new Error("Complete every checklist item before confirming.");

  const role = getRole(booking, userId);
  booking[`${phase}Checks`][role] = checks;
  booking[`${phase}Evidence`] = [...new Set([...(booking[`${phase}Evidence`] || []), ...evidence])];
  booking[`${phase}Confirmed`][role] = true;
  if (phase === "pickup") {
    booking.pickupNotes = options.pickupNotes || booking.pickupNotes || "";
  } else if (phase === "return") {
    booking.returnNotes = options.returnNotes || "";
    if (role === "owner" && ["damage", "missing-accessories"].includes(options.condition)) {
      booking.condition = options.condition;
    }
  }

  const bothConfirmed = booking[`${phase}Confirmed`].owner && booking[`${phase}Confirmed`].borrower;
  if (phase === "pickup" && bothConfirmed) {
    booking.status = "active";
    booking.pickupAt = new Date().toISOString();
    booking.returnDeadline = `${booking.returnDate}T23:59:59`;
    booking.pickupPayment = {
      rentalChargeStatus: "Not processed",
      depositHoldStatus: booking.depositAmount ? "Not processed" : "No deposit",
      rentalAmount: booking.rentalFee,
      serviceFeeAmount: booking.serviceFee,
      depositAmount: booking.depositAmount,
      confirmedAt: new Date().toISOString()
    };
  }
  return { role, bothConfirmed, damageReported: phase === "return" && booking.condition !== "acceptable" };
}

export function startReturn(booking) {
  if (!["active", "returning", "disputed"].includes(booking.status)) {
    throw new Error("The return workflow is not available for this booking.");
  }
  startExchange(booking, "return");
  if (booking.status !== "disputed") booking.status = "returning";
}

