import { CHECKLIST_LABELS } from "../utils/constants.js";
import { dayCount, datesOverlap, dateString } from "../utils/dateUtils.js";
import { isVerified, makeId } from "../utils/html.js";
import { getListing, getUnresolvedDisputeForListing, findApprovedCollision } from "./listingService.js?disputes=1";
import { createTransaction, recordUnavailabilityRefund, serviceFee } from "./paymentService.js";

const BOOKED_STATUSES = ["approved", "unavailable", "active", "returning", "disputed"];

function randomCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function rentalPrice(listing, requestedMode) {
  return requestedMode === "rent" && ["rent", "both"].includes(listing.mode) ? Number(listing.price) : 0;
}

function assertExchangeAvailable(booking, phase, allowActivePickup = false) {
  if (!["pickup", "return"].includes(phase)) throw new Error("Choose a valid exchange phase.");
  const allowedStatuses = phase === "pickup"
    ? allowActivePickup ? ["approved", "active"] : ["approved"]
    : ["active", "returning"];
  const disputedReturn = phase === "return" && booking.status === "disputed" &&
    ["active", "returning"].includes(booking.disputedFromStatus);
  if (!allowedStatuses.includes(booking.status) && !disputedReturn) {
    throw new Error(`The ${phase} exchange is not available for this booking.`);
  }
  if (phase === "return") {
    const dueDate = booking.returnDate;
    if (dueDate > dateString()) {
      const agreements = booking.earlyReturnAgreement || { owner: false, borrower: false };
      if (!agreements.owner || !agreements.borrower) {
        throw new Error("Early return requires agreement from both the owner and borrower.");
      }
    }
  }
}

export function getBooking(state, id) {
  return state.bookings.find((booking) => booking.id === id);
}

export function getListingForBooking(state, booking) {
  return getListing(state, booking.listingId) || booking.listingSnapshot;
}

export function getRole(booking, userId) {
  if (booking.ownerId === userId) return "owner";
  if (booking.borrowerId === userId) return "borrower";
  throw new Error("You are not a participant in this booking.");
}

export function agreeToEarlyExchange(booking, phase, userId) {
  getRole(booking, userId);
  if (phase !== "return") {
    throw new Error("Choose a valid exchange phase.");
  }
  const key = "earlyReturnAgreement";
  const role = getRole(booking, userId);
  const current = booking[key] || { owner: false, borrower: false };
  current[role] = true;
  booking[key] = current;
  return {
    role,
    bothAgreed: Boolean(current.owner && current.borrower)
  };
}

export function createRequest(state, borrowerId, input) {
  const borrower = state.users.find((user) => user.id === borrowerId);
  const listing = getListing(state, input.listingId);
  if (!isVerified(borrower)) throw new Error("Identity verification is required before requesting a booking, but verification is not currently available.");
  if (listing && getUnresolvedDisputeForListing(state, listing.id)) {
    throw new Error("This item is unavailable while a related dispute is under review.");
  }
  if (!listing || listing.status !== "active" || listing.ownerId === borrowerId) {
    throw new Error("This listing is unavailable for your account.");
  }

  const { pickupDate, returnDate, requestMode } = input;
  if (!pickupDate || !returnDate || pickupDate < dateString() || returnDate <= pickupDate) {
    throw new Error("Choose a pickup date today or later and a return date after pickup.");
  }
  const availabilityText = listing.availability?.toLowerCase() || "";
  const weekdaysOnly = availabilityText.includes("weekday") &&
    !availabilityText.includes("weekend") &&
    !availabilityText.includes("anytime");
  if (weekdaysOnly) {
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
      (requestMode === "rent" && !["rent", "both"].includes(listing.mode)) ||
      (requestMode === "borrow" && !["borrow", "both"].includes(listing.mode))) {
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
  if (getUnresolvedDisputeForListing(state, listing.id)) {
    request.status = "declined";
    request.declineReason = "A related item dispute is under review and this listing cannot be booked.";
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
    depositStatus: request.depositAmount ? "Not collected" : "No deposit",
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

export function reportItemUnavailable(state, ownerId, bookingId, reason, decision) {
  const booking = getBooking(state, bookingId);
  if (!booking || booking.ownerId !== ownerId) {
    throw new Error("You can only report an item unavailable for your own booking.");
  }
  if (!["approved", "unavailable"].includes(booking.status)) {
    throw new Error("Only an upcoming approved booking can be marked unavailable.");
  }
  if (!["pause", "cancel"].includes(decision)) {
    throw new Error("Choose whether to pause the item or cancel the booking.");
  }

  const listing = getListing(state, booking.listingId);
  if (!listing || listing.ownerId !== ownerId || listing.status === "deleted") {
    throw new Error("The item listing is no longer available to update.");
  }
  const reportReason = String(reason || booking.unavailabilityReport?.reason || "").trim();
  if (!reportReason || reportReason.length > 500) {
    throw new Error("Enter a reason of 1 to 500 characters.");
  }

  let report = booking.unavailabilityReport;
  if (booking.status === "approved") {
    if (listing.unavailabilityReport && !listing.unavailabilityReport.resolvedAt) {
      throw new Error("This item already has an unresolved availability report.");
    }
    const reportedAt = new Date().toISOString();
    report = {
      id: makeId("unavailable"),
      listingId: listing.id,
      reason: reportReason,
      reportedBy: ownerId,
      reportedAt
    };
    listing.status = "paused";
    listing.unavailabilityReport = report;

    state.bookings
      .filter((item) => item.listingId === listing.id && item.status === "approved")
      .forEach((item) => {
        item.status = "unavailable";
        item.unavailabilityReport = { ...report };
        item.pickupCodes = null;
        item.pickupExchange = { owner: false, borrower: false };
        item.borrowerNotice = {
          type: "item-unavailable",
          reason: report.reason,
          createdAt: reportedAt
        };
        const request = state.requests.find((row) => row.id === item.requestId);
        if (request) {
          request.status = "unavailable";
          request.unavailabilityReason = report.reason;
        }
      });
  } else if (!report || report.resolvedAt) {
    throw new Error("This booking no longer has an unresolved availability report.");
  }

  if (decision === "pause") {
    if (booking.status !== "unavailable") throw new Error("The item is already unavailable.");
    return { booking, listing, refund: null };
  }

  const cancelledAt = new Date().toISOString();
  const cancellationReason = reportReason;
  booking.status = "cancelled";
  booking.cancelledAt = cancelledAt;
  booking.cancelledBy = ownerId;
  booking.cancellationReason = cancellationReason;
  booking.pickupCancelledAt = cancelledAt;
  booking.pickupCodes = null;
  booking.borrowerNotice = {
    type: "booking-cancelled",
    reason: cancellationReason,
    createdAt: cancelledAt
  };
  const request = state.requests.find((row) => row.id === booking.requestId);
  if (request) {
    request.status = "cancelled";
    request.cancellationReason = cancellationReason;
  }

  let transaction = state.transactions.find((item) => item.bookingId === booking.id);
  if (!transaction) transaction = createTransaction(state, booking, listing);
  transaction.depositReleaseStatus = booking.depositAmount ? "Not collected" : "No deposit";
  const refund = recordUnavailabilityRefund(transaction, booking, cancellationReason);
  return { booking, listing, refund };
}

export function startExchange(booking, phase) {
  assertExchangeAvailable(booking, phase);
  const codesKey = `${phase}Codes`;
  if (!booking[codesKey]) {
    booking[codesKey] = { borrower: randomCode(), owner: randomCode() };
  }
  return booking[codesKey];
}

export function confirmExchange(booking, phase, userId, enteredCode) {
  getRole(booking, userId);
  assertExchangeAvailable(booking, phase, true);
  const codes = booking[`${phase}Codes`];
  if (!codes) throw new Error("The code exchange has not started.");
  const role = getRole(booking, userId);
  const otherRole = role === "owner" ? "borrower" : "owner";
  if (enteredCode !== codes[otherRole]) {
    throw new Error("That code does not match. Ask the other person to show their private code.");
  }
  if (booking[`${phase}Exchange`][role]) {
    throw new Error("This code has already been confirmed.");
  }
  booking[`${phase}Exchange`][role] = true;
  if (phase === "return" && booking.returnExchange.owner && booking.returnExchange.borrower && booking.status !== "disputed") {
    booking.status = "returning";
  }
  return { role, bothConfirmed: booking[`${phase}Exchange`].owner && booking[`${phase}Exchange`].borrower };
}

export function completeChecklist(booking, phase, userId, checks, evidence = [], options = {}) {
  const role = getRole(booking, userId);
  assertExchangeAvailable(booking, phase, true);
  const exchange = booking[`${phase}Exchange`];
  if (!exchange.owner || !exchange.borrower) throw new Error("Both exchange codes must be confirmed first.");
  const allChecked = CHECKLIST_LABELS.every((_, index) => checks[index]);
  if (options.requireEvidence && (!evidence || evidence.length === 0)) {
    throw new Error("Add at least one clear photo as checklist evidence.");
  }
  const ownerCondition = phase === "return" && role === "owner" &&
    ["acceptable", "damage", "missing-accessories"].includes(options.condition)
    ? options.condition
    : booking.condition || "acceptable";
  const incompleteReturnAllowed = phase === "return" &&
    ["damage", "missing-accessories"].includes(ownerCondition);
  if (!allChecked && !incompleteReturnAllowed) {
    throw new Error("Complete every checklist item before confirming.");
  }

  booking[`${phase}Checks`][role] = checks;
  booking[`${phase}Evidence`] = [...new Set([...(booking[`${phase}Evidence`] || []), ...evidence])];
  booking[`${phase}Confirmed`][role] = true;
  if (phase === "pickup") {
    booking.pickupNotes = options.pickupNotes || booking.pickupNotes || "";
  } else if (phase === "return") {
    booking.returnNotes = options.returnNotes || "";
    if (role === "owner") booking.condition = ownerCondition;
  }

  const bothConfirmed = booking[`${phase}Confirmed`].owner && booking[`${phase}Confirmed`].borrower;
  if (phase === "pickup" && bothConfirmed) {
    booking.status = "active";
    booking.pickupAt = new Date().toISOString();
    booking.returnDeadline = `${booking.returnDate}T23:59:59`;
    booking.pickupPayment = {
      rentalChargeStatus: "Not yet paid",
      depositHoldStatus: booking.depositAmount ? "Not collected" : "No deposit",
      rentalAmount: booking.rentalFee,
      serviceFeeAmount: booking.serviceFee,
      depositAmount: booking.depositAmount,
      confirmedAt: new Date().toISOString()
    };
  }
  return {
    role,
    bothConfirmed,
    damageReported: phase === "return" && role === "owner" && booking.condition !== "acceptable"
  };
}

export function startReturn(booking) {
  const disputedReturn = booking.status === "disputed" &&
    ["active", "returning"].includes(booking.disputedFromStatus);
  if (!["active", "returning"].includes(booking.status) && !disputedReturn) {
    throw new Error("The return workflow is not available for this booking.");
  }
  startExchange(booking, "return");
  if (booking.status !== "disputed") booking.status = "returning";
}

