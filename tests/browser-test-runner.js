import { register, authenticate } from "../src/services/authService.js";
import {
  approveRequest,
  completeChecklist,
  confirmExchange,
  createRequest,
  declineRequest,
  agreeToEarlyExchange,
  getRole,
  reportItemUnavailable,
  startExchange,
  startReturn
} from "../src/services/bookingService.js?qa=9";
import {
  deleteListing,
  findApprovedCollision,
  saveListing,
  searchListings,
  toggleListing
} from "../src/services/listingService.js?qa=2";
import {
  calculateReturnSettlement,
  createTransaction,
  calculatePaymentBreakdown,
  serviceFee,
  settleCleanReturn
} from "../src/services/paymentService.js?qa=3";
import { getTransactionsForUser } from "../src/services/transactionService.js";
import { TransactionHistory } from "../src/pages/TransactionHistory.js?qa=1";
import { openDispute, resolveDispute } from "../src/services/disputeService.js?qa=2";
import { MyBookings } from "../src/pages/MyBookings.js";
import { Receipt } from "../src/pages/Receipt.js";
import { BookingDetails } from "../src/pages/BookingDetails.js";
import { ItemDetails } from "../src/pages/ItemDetails.js?qa=1";
import { MyListings } from "../src/pages/MyListings.js?qa=1";
import { PasswordReset } from "../src/pages/PasswordReset.js?qa=2";
import { Messages } from "../src/pages/Messages.js";
import { Support } from "../src/pages/Disputes.js?qa=2";
import { ConditionChecklist } from "../src/components/Checklist.js?qa=2";
import { CHECKLIST_LABELS } from "../src/utils/constants.js";
import { futureDate } from "../src/utils/dateUtils.js";
import { Navbar } from "../src/components/Navbar.js";

const results = [];
const resultList = document.querySelector("[data-test-results]");
const summary = document.querySelector("[data-test-summary]");

function assert(condition, message = "Assertion failed") {
  if (!condition) throw new Error(message);
}

function assertThrows(action, pattern) {
  let thrown;
  try {
    action();
  } catch (error) {
    thrown = error;
  }
  assert(thrown, "Expected the operation to throw.");
  if (pattern) assert(pattern.test(thrown.message), `Unexpected error: ${thrown.message}`);
}

async function assertRejects(action, pattern) {
  let thrown;
  try {
    await action();
  } catch (error) {
    thrown = error;
  }
  assert(thrown, "Expected the operation to reject.");
  if (pattern) assert(pattern.test(thrown.message), `Unexpected error: ${thrown.message}`);
}

function makeState() {
  const users = [
    { id: "owner", name: "Owner Member", email: "owner@example.edu", verification: "verified" },
    { id: "borrower", name: "Borrower Member", email: "borrower@example.edu", verification: "verified" },
    { id: "borrower-two", name: "Second Borrower", email: "second@example.edu", verification: "verified" },
    { id: "unverified", name: "New Member", email: "new@example.edu", verification: "unverified" }
  ];
  const listing = {
    id: "rental-camera",
    ownerId: "owner",
    name: "Camera",
    description: "Camera with lens and case",
    keywords: "camera photo",
    category: "Electronics",
    value: 500,
    mode: "rent",
    price: 10,
    deposit: 100,
    availability: "By arrangement",
    pickup: "Campus library",
    status: "active",
    createdAt: new Date().toISOString()
  };
  return {
    currentUserId: null,
    users,
    listings: [
      listing,
      { ...listing, id: "owner-free-item", name: "Drill", mode: "borrow", price: 0, deposit: 0 },
      { ...listing, id: "paused-item", name: "Paused item", status: "paused" },
      { ...listing, id: "deleted-item", name: "Deleted item", status: "deleted" }
    ],
    requests: [],
    bookings: [],
    transactions: [],
    disputes: []
  };
}

function dates(start = 4, duration = 2) {
  return { pickupDate: futureDate(start), returnDate: futureDate(start + duration) };
}

function createApprovedBooking(state, borrowerId = "borrower", requestedDates = dates(0, 2)) {
  const request = createRequest(state, borrowerId, {
    listingId: "rental-camera",
    ...requestedDates,
    requestMode: "rent"
  });
  return approveRequest(state, "owner", request.id).booking;
}

function completeCodes(booking, phase) {
  const codes = startExchange(booking, phase);
  confirmExchange(booking, phase, "owner", codes.borrower);
  confirmExchange(booking, phase, "borrower", codes.owner);
}

function allChecks() {
  return CHECKLIST_LABELS.map(() => true);
}

async function test(id, name, action) {
  try {
    await action();
    results.push({ id, name, status: "Pass" });
  } catch (error) {
    results.push({ id, name, status: "Fail", detail: error.message });
  }
}

await test("NOTIFY-SVG", "Render notification SVG and unread badge without text or emoji", () => {
  const state = makeState();
  state.currentUserId = "borrower";
  state.notifications = [{ id: "n1", userId: "borrower", title: "Update", message: "Status changed", status: "Unread", createdAt: "2026-12-05" }];
  const html = Navbar({ state, route: "browse" });
  assert(html.includes('class="notification-button"'));
  assert(html.includes('href="#svgrepo-133673"'));
  assert(html.includes('class="notification-count">1</span>'));
  assert(!html.includes(">Bell<"));
  assert(!html.includes("🔔"));
});

await test("AUTH-001", "Register a valid account with normalized email and a password hash", async () => {
  const state = makeState();
  const user = await register(state, {
    name: "New Borrower",
    email: "New.Member@Example.edu",
    password: "CampusPass8"
  });
  assert(user.email === "new.member@example.edu");
  assert(user.verification === "unverified");
  assert(!("password" in user) && Boolean(user.salt && user.hash));
  assert(state.currentUserId === user.id);
});

await test("AUTH-002", "Reject malformed email and weak password", async () => {
  const state = makeState();
  await assertRejects(() => register(state, { name: "New Member", email: "bad", password: "weak" }));
  await assertRejects(() => register(state, { name: "New Member", email: "valid@example.edu", password: "lettersOnly" }));
});

await test("AUTH-003", "Reject duplicate email addresses case-insensitively", async () => {
  const state = makeState();
  await assertRejects(
    () => register(state, { name: "Duplicate", email: "OWNER@EXAMPLE.EDU", password: "CampusPass8" }),
    /already exists/i
  );
});

await test("AUTH-004", "Authenticate valid credentials and reject an incorrect password", async () => {
  const state = makeState();
  const user = await register(state, {
    name: "New Borrower",
    email: "created@example.edu",
    password: "CampusPass8"
  });
  assert(await authenticate(state, user.email, "CampusPass8"));
  assert(!(await authenticate(state, user.email, "WrongPass9")));
});

await test("AUTH-006", "Do not expose password changes without verified account recovery", () => {
  const html = PasswordReset();
  assert(html.includes("Email recovery is currently unavailable"));
  assert(html.includes('data-form="reset-request"'));
  assert(!html.includes('type="password"'));
});

await test("AUTH-005", "Require verified account status before listing or booking actions", () => {
  const state = makeState();
  const values = {
    name: "New listing", description: "Description", availability: "By arrangement",
    pickup: "Campus", value: 10, mode: "rent", price: 1, deposit: 1
  };
  assertThrows(() => saveListing(state, "unverified", values), /verification is required/i);
  assertThrows(() => createRequest(state, "unverified", {
    listingId: "rental-camera", ...dates(), requestMode: "rent"
  }), /verification is required/i);
});

await test("LIST-001", "Create a valid rental listing and compute a required deposit", () => {
  const state = makeState();
  const result = saveListing(state, "owner", {
    name: "Projector", description: "Portable projector", category: "Electronics",
    value: 600, mode: "rent", price: 12, deposit: 80,
    availability: "Evenings", pickup: "Library"
  });
  assert(result.listing.ownerId === "owner");
  assert(result.listing.status === "active");
  assert(result.listing.deposit === 80);
});

await test("LIST-BOTH", "Allow both borrowing modes and category-specific listing data", () => {
  const state = makeState();
  const result = saveListing(state, "owner", {
    name: "Science book", description: "Textbook", category: "Books",
    condition: "Good", value: 80, mode: "both", price: 4, deposit: 20,
    availability: "Weekends", pickup: "Library", images: ["photo-1", "photo-2"]
  });
  assert(result.listing.mode === "both");
  assert(result.listing.images.length === 2);
  const borrowRequest = createRequest(state, "borrower", {
    listingId: result.listing.id, ...dates(), requestMode: "borrow"
  });
  assert(borrowRequest.rentalFee === 0);
});

await test("LIST-002", "Reject invalid amounts and missing required listing values", () => {
  const state = makeState();
  const base = {
    name: "Item", description: "Description", category: "Other", value: 100,
    mode: "rent", price: 10, deposit: 20, availability: "By arrangement", pickup: "Campus"
  };
  assertThrows(() => saveListing(state, "owner", { ...base, price: -1 }), /non-negative/i);
  assertThrows(() => saveListing(state, "owner", { ...base, price: 0 }), /greater than/i);
  assertThrows(() => saveListing(state, "owner", { ...base, deposit: 0 }), /require a refundable deposit/i);
  assertThrows(() => saveListing(state, "owner", { ...base, name: "" }), /required/i);
});

await test("LIST-003", "Prevent editing, pausing, or deleting another member's listing", () => {
  const state = makeState();
  const values = { name: "Changed", description: "Description", value: 500, mode: "rent", price: 1, deposit: 1, availability: "Anytime", pickup: "Campus" };
  assertThrows(() => saveListing(state, "borrower", values, "rental-camera"), /only edit your own/i);
  assertThrows(() => toggleListing(state, "borrower", "rental-camera"), /only pause or activate your own/i);
  assertThrows(() => deleteListing(state, "borrower", "rental-camera"), /only delete your own/i);
});

await test("LIST-004", "Pause, reactivate, and delete an owner's listing", () => {
  const state = makeState();
  assert(toggleListing(state, "owner", "rental-camera").status === "paused");
  assert(toggleListing(state, "owner", "rental-camera").status === "active");
  assert(deleteListing(state, "owner", "rental-camera").status === "deleted");
});

await test("DEFECT-001", "Allow weekend pickup for listings explicitly available on weekdays and weekends", () => {
  const state = makeState();
  state.listings[0].availability = "Weekdays and weekends";
  const saturday = new Date();
  saturday.setDate(saturday.getDate() + ((6 - saturday.getDay() + 7) % 7 || 7));
  const saturdayText = `${saturday.getFullYear()}-${String(saturday.getMonth() + 1).padStart(2, "0")}-${String(saturday.getDate()).padStart(2, "0")}`;
  const sunday = new Date(saturday);
  sunday.setDate(sunday.getDate() + 1);
  const sundayText = `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, "0")}-${String(sunday.getDate()).padStart(2, "0")}`;
  assert(createRequest(state, "borrower", {
    listingId: "rental-camera",
    pickupDate: saturdayText,
    returnDate: sundayText,
    requestMode: "rent"
  }).status === "pending");
});

await test("PAYMENT-BREAKDOWN", "Centralize rental, fee, deposit, payout, and dispute states", () => {
  const listing = { price: 10, deposit: 20, mode: "rent" };
  const booking = { rentalFee: 20, serviceFee: 2, depositAmount: 20, days: 2, status: "approved" };
  const transaction = { rentalFee: 20, finalRentalFee: 20, serviceFee: 2, finalServiceFee: 2, depositAmount: 20, lateFee: 0, paymentStatus: "Not processed", ownerPayoutStatus: "Pending settlement" };
  const breakdown = calculatePaymentBreakdown({ listing, booking, transaction });
  assert(breakdown.rentalFee === 20);
  assert(breakdown.serviceFee === 2);
  assert(breakdown.depositAmount === 20);
  assert(breakdown.checkoutTotal === 42);
  assert(breakdown.ownerPayout === 18);

  const disputed = calculatePaymentBreakdown({ listing, booking, transaction, dispute: { id: "dispute" } });
  assert(disputed.depositStatus === "Held - dispute under review");
});

await test("ESTIMATE-DEPOSIT", "Include a security deposit in the estimated borrow/rent total", () => {
  const state = makeState();
  const request = createRequest(state, "borrower", {
    listingId: "owner-free-item",
    ...dates(4, 2),
    requestMode: "borrow"
  });
  assert(request.rentalFee === 0);
  assert(request.serviceFee === 0);
  assert(request.depositAmount === 0);

  const rentalRequest = createRequest(state, "borrower", {
    listingId: "rental-camera",
    ...dates(8, 2),
    requestMode: "rent"
  });
  assert(rentalRequest.rentalFee + rentalRequest.serviceFee + rentalRequest.depositAmount === 122);

  state.requests = [];
  state.listings[1].deposit = 20;
  const borrowingRequest = createRequest(state, "borrower", {
    listingId: "owner-free-item",
    ...dates(12, 2),
    requestMode: "borrow"
  });
  assert(borrowingRequest.rentalFee + borrowingRequest.serviceFee + borrowingRequest.depositAmount === 20);
});

await test("DEFECT-002", "Charge one service fee to the borrower and deduct it once from the owner payout", () => {
  const state = makeState();
  const request = createRequest(state, "borrower", {
    listingId: "rental-camera",
    ...dates(4, 3),
    requestMode: "rent"
  });
  assert(request.rentalFee === 30);
  assert(request.serviceFee === 3);
  assert(request.rentalFee + request.serviceFee === 33);
});

await test("DEFECT-003", "Include late fees in the owner settlement payout", () => {
  const booking = {
    pickupAt: "2030-01-01T10:00:00.000Z",
    returnDeadline: "2030-01-05T10:00:00.000Z",
    pickupDate: "2030-01-01",
    returnDate: "2030-01-05",
    days: 4,
    rentalFee: 40,
    serviceFee: 4,
    depositAmount: 0
  };
  const state = { ...makeState(), bookings: [booking], transactions: [] };
  booking.status = "returning";
  booking.returnConfirmed = { owner: true, borrower: true };
  createTransaction(state, booking, state.listings[0]);
  settleCleanReturn(state, booking, new Date("2030-01-06T10:00:00.000Z"));
  assert(state.transactions[0].lateFee === 15);
  assert(state.transactions[0].ownerPayoutAmount === 51);
});

await test("DEFECT-005", "Restrict dispute administration and deposit release to authorized support staff", () => {
  const state = makeState();
  state.users.push({ id: "support", name: "Support", email: "support@example.edu", verification: "verified", role: "support" });
  const booking = createApprovedBooking(state);
  const dispute = openDispute(state, booking, "Item damaged", "Damage.");
  state.currentUserId = "borrower";
  assert(Support({ state }).includes("Restricted"));
  state.currentUserId = "owner";
  assert(Support({ state }).includes("Restricted"));
  assertThrows(() => resolveDispute(state, "borrower", dispute.id, "Approved refund"), /authorized support/i);
  assert(resolveDispute(state, "support", dispute.id, "Approved refund").status === "Resolved");
});

await test("SEARCH-ADVANCED", "Search without dates and reject invalid date ranges", () => {
  const state = makeState();
  const defaults = { query: "", category: "All categories", mode: "all", sort: "newest" };
  assert(searchListings(state, "borrower", defaults).length >= 1);
  const invalid = {
    ...defaults,
    pickupDate: futureDate(5),
    returnDate: futureDate(3)
  };
  assert(searchListings(state, "borrower", invalid).length === 0);
  assert(searchListings(state, "borrower", { ...defaults, pickupDate: futureDate(1) }).length >= 1);
});

await test("SEARCH-001", "Filter search by keyword, category, and lending mode while excluding own listings", () => {
  const state = makeState();
  const rows = searchListings(state, "owner", {
    query: "camera", category: "Electronics", mode: "rent"
  });
  assert(rows.length === 0, "A member must not see their own listing in Browse.");
  const otherState = makeState();
  otherState.listings[0].ownerId = "borrower";
  const matches = searchListings(otherState, "owner", {
    query: "camera", category: "Electronics", mode: "rent"
  });
  assert(matches.length === 1 && matches[0].id === "rental-camera");
  assert(searchListings(otherState, "owner", {
    query: "no-such-item", category: "All categories", mode: "all"
  }).length === 0);
});

await test("BOOK-001", "Reject own, paused, deleted, past-date, and invalid-date booking requests", () => {
  const state = makeState();
  assertThrows(() => createRequest(state, "owner", {
    listingId: "rental-camera", ...dates(), requestMode: "rent"
  }), /unavailable/i);
  assertThrows(() => createRequest(state, "borrower", {
    listingId: "paused-item", ...dates(), requestMode: "rent"
  }), /unavailable/i);
  assertThrows(() => createRequest(state, "borrower", {
    listingId: "deleted-item", ...dates(), requestMode: "rent"
  }), /unavailable/i);
  assertThrows(() => createRequest(state, "borrower", {
    listingId: "rental-camera", pickupDate: futureDate(-1), returnDate: futureDate(1), requestMode: "rent"
  }), /pickup date/i);
  assertThrows(() => createRequest(state, "borrower", {
    listingId: "rental-camera", pickupDate: futureDate(4), returnDate: futureDate(4), requestMode: "rent"
  }), /pickup date/i);
});

await test("BOOK-002", "Prevent duplicate open requests but allow another borrower to request the same dates", () => {
  const state = makeState();
  const bookingDates = dates();
  createRequest(state, "borrower", {
    listingId: "rental-camera", ...bookingDates, requestMode: "rent"
  });
  assertThrows(() => createRequest(state, "borrower", {
    listingId: "rental-camera", ...dates(8), requestMode: "rent"
  }), /open request/i);
  assert(createRequest(state, "borrower-two", {
    listingId: "rental-camera", ...bookingDates, requestMode: "rent"
  }).status === "pending");
});

await test("BOOK-003", "Calculate rental duration, service fee, deposit, and total consistently", () => {
  const state = makeState();
  const request = createRequest(state, "borrower", {
    listingId: "rental-camera", ...dates(4, 3), requestMode: "rent"
  });
  assert(request.days === 3);
  assert(request.rentalFee === 30);
  assert(request.serviceFee === 3);
  assert(request.depositAmount === 100);
  assert(serviceFee(0) === 0 && serviceFee(1) === 1);
});

await test("BOOK-004", "Only the listing owner can approve or decline a request", () => {
  const state = makeState();
  const request = createRequest(state, "borrower", {
    listingId: "rental-camera", ...dates(), requestMode: "rent"
  });
  assertThrows(() => approveRequest(state, "borrower", request.id), /not available to approve/i);
  assertThrows(() => declineRequest(state, "borrower", request.id), /not available to decline/i);
  assert(approveRequest(state, "owner", request.id).booking.status === "approved");
});

await test("BOOK-005", "Reject overlapping approved bookings and allow adjacent date ranges", () => {
  const state = makeState();
  const firstDates = dates(4, 2);
  createApprovedBooking(state, "borrower", firstDates);
  assert(findApprovedCollision(state, "rental-camera", futureDate(5), futureDate(7)));
  assert(!findApprovedCollision(state, "rental-camera", firstDates.returnDate, futureDate(8)));
  assertThrows(() => createRequest(state, "borrower-two", {
    listingId: "rental-camera", pickupDate: futureDate(5), returnDate: futureDate(7), requestMode: "rent"
  }), /overlap/i);
});

await test("BOOK-006", "Decline another pending request when an overlapping request is approved", () => {
  const state = makeState();
  const bookingDates = dates();
  const one = createRequest(state, "borrower", {
    listingId: "rental-camera", ...bookingDates, requestMode: "rent"
  });
  const two = createRequest(state, "borrower-two", {
    listingId: "rental-camera", ...bookingDates, requestMode: "rent"
  });
  approveRequest(state, "owner", one.id);
  assert(two.status === "declined");
  assert(/overlapping request was approved/i.test(two.declineReason));
});

await test("PICKUP-001", "Generate six-digit participant codes and reject an incorrect code", () => {
  const state = makeState();
  const booking = createApprovedBooking(state);
  const codes = startExchange(booking, "pickup");
  assert(/^\d{6}$/.test(codes.owner) && /^\d{6}$/.test(codes.borrower));
  assert(codes.owner !== codes.borrower);
  assertThrows(() => confirmExchange(booking, "pickup", "owner", "000000"), /does not match/i);
  assert(!booking.pickupExchange.owner);
  confirmExchange(booking, "pickup", "owner", codes.borrower);
  assertThrows(
    () => confirmExchange(booking, "pickup", "owner", codes.borrower),
    /already been confirmed/i
  );
});

await test("PICKUP-002", "Reject pickup exchange attempts from a nonparticipant", () => {
  const state = makeState();
  const booking = createApprovedBooking(state);
  const codes = startExchange(booking, "pickup");
  assertThrows(() => confirmExchange(booking, "pickup", "borrower-two", codes.owner), /not a participant/i);
  completeCodes(booking, "pickup");
  assertThrows(
    () => completeChecklist(booking, "pickup", "borrower-two", allChecks()),
    /not a participant/i
  );
});

await test("PICKUP-003", "Do not start a pickup exchange before owner approval", () => {
  const state = makeState();
  const request = createRequest(state, "borrower", {
    listingId: "rental-camera", ...dates(), requestMode: "rent"
  });
  assertThrows(() => startExchange({
    status: request.status, pickupCodes: null
  }, "pickup"), /not available/i);
  assertThrows(() => getRole({ ownerId: "owner", borrowerId: "borrower" }, "borrower-two"), /not a participant/i);
});

await test("PICKUP-005", "Start pickup early without a separate agreement", () => {
  const state = makeState();
  const booking = createApprovedBooking(state, "borrower", dates(1, 2));
  assert(startExchange(booking, "pickup").owner && startExchange(booking, "pickup").borrower);
});

await test("PICKUP-004", "Require both exchange confirmations and complete checklists before rental activation", () => {
  const state = makeState();
  const booking = createApprovedBooking(state);
  const codes = startExchange(booking, "pickup");
  assertThrows(() => completeChecklist(booking, "pickup", "owner", allChecks()), /both exchange codes/i);
  confirmExchange(booking, "pickup", "owner", codes.borrower);
  assert(booking.status === "approved");
  confirmExchange(booking, "pickup", "borrower", codes.owner);
  assertThrows(() => completeChecklist(booking, "pickup", "owner", [true, false, true, true]), /every checklist/i);
  completeChecklist(booking, "pickup", "owner", allChecks());
  assert(booking.status === "approved");
  completeChecklist(booking, "pickup", "borrower", allChecks());
  assert(booking.status === "active");
  assert(booking.pickupPayment.rentalChargeStatus === "Not yet paid");
  assert(booking.pickupPayment.depositHoldStatus === "Not collected");
});

await test("RENTAL-001", "Show authenticated bookings only to their borrower or owner", () => {
  const state = makeState();
  const booking = createApprovedBooking(state);
  const transaction = createTransaction(state, booking, state.listings[0]);
  state.currentUserId = "borrower-two";
  assert(BookingDetails({ state, bookingId: booking.id }).includes("do not have access"));
  assert(Receipt({ state, transactionId: transaction.id }).includes("Receipt not found"));
  assert(!MyBookings({ state }).includes("Camera"));
  assert(getTransactionsForUser(state, "borrower-two").length === 0);
});

await test("RETURN-001", "Complete pickup, return, and record a return settlement without processing funds", () => {
  const state = makeState();
  const booking = createApprovedBooking(state);
  completeCodes(booking, "pickup");
  completeChecklist(booking, "pickup", "owner", allChecks());
  completeChecklist(booking, "pickup", "borrower", allChecks());
  agreeToEarlyExchange(booking, "return", "owner");
  agreeToEarlyExchange(booking, "return", "borrower");
  startReturn(booking);
  completeCodes(booking, "return");
  completeChecklist(booking, "return", "owner", allChecks());
  const result = completeChecklist(booking, "return", "borrower", allChecks());
  assert(result.bothConfirmed);
  settleCleanReturn(state, booking);
  assert(booking.status === "done");
  assert(booking.depositStatus === "Pending settlement");
  assert(state.transactions[0].paymentStatus === "Not yet paid");
  assert(state.transactions[0].depositReleaseStatus === "Pending settlement");
});

await test("EARLY-RETURN", "Allow early return only after owner and borrower agree", () => {
  const state = makeState();
  const booking = createApprovedBooking(state);
  completeCodes(booking, "pickup");
  completeChecklist(booking, "pickup", "owner", allChecks());
  completeChecklist(booking, "pickup", "borrower", allChecks());
  assertThrows(() => startReturn(booking), /Early return requires agreement/i);
  agreeToEarlyExchange(booking, "return", "owner");
  assertThrows(() => startReturn(booking), /Early return requires agreement/i);
  agreeToEarlyExchange(booking, "return", "borrower");
  startReturn(booking);
  assert(booking.status === "returning");
});

await test("RETURN-002", "Calculate early and late return fees at day boundaries", () => {
  const booking = {
    pickupAt: "2030-01-01T10:00:00.000Z",
    returnDeadline: "2030-01-05T10:00:00.000Z",
    pickupDate: "2030-01-01",
    returnDate: "2030-01-05",
    days: 4,
    rentalFee: 40
  };
  const early = calculateReturnSettlement(booking, new Date("2030-01-02T09:00:00.000Z"));
  assert(early.early && early.daysCharged === 1 && early.rentalRefund === 30);
  const late = calculateReturnSettlement(booking, new Date("2030-01-06T10:00:00.000Z"));
  assert(late.lateDays === 1 && late.lateFee === 15);
});

await test("RETURN-003", "Do not initiate return handover for a booking that never reached active rental", () => {
  const state = makeState();
  const booking = createApprovedBooking(state);
  booking.status = "disputed";
  booking.disputedFromStatus = "approved";
  assertThrows(() => startReturn(booking), /not available/i);
  assertThrows(() => startExchange(booking, "return"), /not available/i);
});

await test("RETURN-004", "Require both return checklist confirmations before settlement", () => {
  const state = makeState();
  const booking = createApprovedBooking(state);
  completeCodes(booking, "pickup");
  completeChecklist(booking, "pickup", "owner", allChecks());
  completeChecklist(booking, "pickup", "borrower", allChecks());
  agreeToEarlyExchange(booking, "return", "owner");
  agreeToEarlyExchange(booking, "return", "borrower");
  startReturn(booking);
  completeCodes(booking, "return");
  completeChecklist(booking, "return", "owner", allChecks());
  assertThrows(() => settleCleanReturn(state, booking), /both participants must confirm/i);
  completeChecklist(booking, "return", "borrower", allChecks());
  settleCleanReturn(state, booking);
  assert(booking.status === "done");
});

await test("RETURN-005", "Allow both participants to submit incomplete checklists after a damage report", () => {
  const state = makeState();
  const booking = createApprovedBooking(state);
  completeCodes(booking, "pickup");
  completeChecklist(booking, "pickup", "owner", allChecks());
  completeChecklist(booking, "pickup", "borrower", allChecks());
  agreeToEarlyExchange(booking, "return", "owner");
  agreeToEarlyExchange(booking, "return", "borrower");
  startReturn(booking);
  completeCodes(booking, "return");
  const partialChecks = [false, true, false, true];
  const ownerResult = completeChecklist(booking, "return", "owner", partialChecks, [], {
    condition: "damage",
    returnNotes: "Damage observed."
  });
  assert(ownerResult.damageReported && booking.returnConfirmed.owner);
  openDispute(state, booking, "Item damaged", "Damage observed.");

  const borrowerForm = ConditionChecklist(booking, "return", "borrower");
  assert(borrowerForm.includes('data-incomplete-allowed="true"'));
  assert(borrowerForm.includes("Unchecked items will be marked as needing review."));
  assert((borrowerForm.match(/Needs review/g) || []).length === 4);
  assert(/<button class="btn teal"[^>]*>Save checklist and confirm<\/button>/.test(borrowerForm));

  const borrowerResult = completeChecklist(booking, "return", "borrower", [false, false, false, false]);
  assert(borrowerResult.bothConfirmed && !borrowerResult.damageReported);
});

await test("DISPUTE-001", "Open a dispute with evidence and mark its deposit pending review", () => {
  const state = makeState();
  const booking = createApprovedBooking(state);
  const dispute = openDispute(state, booking, "Item damaged", "Visible damage on return.", ["image-data"]);
  assert(dispute.status === "Open" && dispute.evidence.includes("image-data"));
  assert(booking.status === "disputed" && booking.depositStatus === "Pending review");
  assert(state.transactions[0].paymentStatus === "Not yet paid");
});

await test("DISPUTE-002", "Keep case decisions unavailable until support access is authorized", () => {
  const state = makeState();
  const booking = createApprovedBooking(state);
  openDispute(state, booking, "Item damaged", "Condition disagreement.");
  state.currentUserId = "borrower";
  const html = Support({ state });
  assert(html.includes("Restricted"));
  assert(!html.includes("data-action"));
  assert(!html.includes("Condition disagreement"));
});

await test("HISTORY-005", "Render payment and deposit statuses as separate transaction rows", () => {
  const state = makeState();
  const booking = createApprovedBooking(state);
  createTransaction(state, booking, state.listings[0]);
  const html = TransactionHistory({ state: { ...state, currentUserId: "borrower" } });
  assert(html.includes('<div class="summary-row"><span>Payment status</span><strong>Not yet paid</strong></div>'));
  assert(html.includes('<div class="summary-row"><span>Deposit status</span><strong>Not collected</strong></div>'));
  assert(!html.includes("Payment status: Not processed"));
});

await test("UNAVAIL-001", "Pause an unavailable item, notify borrowers, and block pickup and new requests", () => {
  const state = makeState();
  const booking = createApprovedBooking(state, "borrower", dates(0, 2));
  state.currentUserId = "owner";
  const ownerHtml = BookingDetails({ state, bookingId: booking.id });
  assert(ownerHtml.includes("Pause Item and Notify Borrower"));
  assert(ownerHtml.includes("Cancel Booking"));
  assertThrows(
    () => reportItemUnavailable(state, "borrower", booking.id, "Damaged.", "pause"),
    /own booking/i
  );
  assertThrows(() => reportItemUnavailable(state, "owner", booking.id, " ", "pause"), /reason/i);

  reportItemUnavailable(state, "owner", booking.id, "The item needs a damage inspection.", "pause");
  assert(state.listings[0].status === "paused");
  assert(booking.status === "unavailable");
  assert(booking.borrowerNotice.reason === "The item needs a damage inspection.");
  assert(state.requests.find((item) => item.id === booking.requestId).status === "unavailable");
  assert(state.requests.find((item) => item.id === booking.requestId).unavailabilityReason === "The item needs a damage inspection.");
  state.currentUserId = "owner";
  const unavailableOwnerHtml = BookingDetails({ state, bookingId: booking.id });
  assert(unavailableOwnerHtml.includes("Cancel Booking"));
  assert(!unavailableOwnerHtml.includes("Pause Item and Notify Borrower"));
  state.currentUserId = "borrower";
  const borrowerHtml = BookingDetails({ state, bookingId: booking.id });
  assert(borrowerHtml.includes("Item unavailable — pickup is on hold."));
  assert(borrowerHtml.includes("The item needs a damage inspection."));
  assert(!borrowerHtml.includes("#/pickup/"));
  assert(MyBookings({ state }).includes("Item unavailable — pickup is on hold."));
  assertThrows(() => startExchange(booking, "pickup"), /not available/i);
  assertThrows(() => createRequest(state, "borrower-two", {
    listingId: "rental-camera", ...dates(8, 2), requestMode: "rent"
  }), /unavailable/i);
});

await test("UNAVAIL-002", "Cancel an approved booking and record a full, unprocessed refund", () => {
  const state = makeState();
  const booking = createApprovedBooking(state, "borrower", dates(0, 2));
  startExchange(booking, "pickup");
  const request = state.requests.find((item) => item.id === booking.requestId);
  const result = reportItemUnavailable(state, "owner", booking.id, "The item is damaged.", "cancel");
  const transaction = state.transactions.find((item) => item.bookingId === booking.id);
  assert(booking.status === "cancelled" && booking.pickupCodes === null);
  assert(booking.pickupCancelledAt && request.status === "cancelled");
  assert(state.listings[0].status === "paused");
  assert(result.refund.totalAmount === 122);
  assert(transaction.refundRecords.length === 1);
  assert(transaction.refundRecords[0].amounts.rentalFee === 20);
  assert(transaction.refundRecords[0].amounts.serviceFee === 2);
  assert(transaction.refundRecords[0].amounts.securityDeposit === 100);
  assert(transaction.refundStatus === "Not processed");
  assert(transaction.paymentStatus === "Not yet paid");
  assert(transaction.depositStatus === "Not collected");
  state.currentUserId = "borrower";
  assert(MyBookings({ state }).includes("Booking cancelled by the owner."));
  assert(MyBookings({ state }).includes("Full refund estimate: $122.00 · Not processed."));
  assert(Receipt({ state, transactionId: transaction.id }).includes("$122.00"));
});

await test("UNAVAIL-003", "Keep a prior disputed booking separate from a new booking cancellation", () => {
  const state = makeState();
  const previousBooking = createApprovedBooking(state, "borrower", dates(0, 2));
  const newBooking = createApprovedBooking(state, "borrower-two", dates(4, 2));
  state.users.push({ id: "borrower-three", name: "Third Borrower", email: "third@example.edu", verification: "verified" });
  const pendingRequest = createRequest(state, "borrower-three", {
    listingId: "rental-camera", ...dates(8, 2), requestMode: "rent"
  });
  const previousDispute = openDispute(state, previousBooking, "Item damaged", "Damage from the previous rental.");
  const previousTransaction = state.transactions.find((item) => item.bookingId === previousBooking.id);
  const disputeBefore = JSON.stringify(previousDispute);
  const transactionBefore = JSON.stringify(previousTransaction);
  state.currentUserId = "borrower-three";
  const itemPage = ItemDetails({ state, listingId: "rental-camera" });
  assert(itemPage.includes("Booking requests are paused while a dispute involving this item is under review."), "Direct item page must explain the dispute-related booking restriction.");
  assert(!itemPage.includes('data-form="request-booking"'), "Direct item page must not render a request form during dispute review.");
  state.currentUserId = "owner";
  const ownerPage = MyListings({ state, ui: { sort: "newest", showDeleted: false, mode: "all" } });
  assert(ownerPage.includes("Dispute Under Review") && ownerPage.includes("disabled>Dispute under review</button>"), "Owner listing controls must show the dispute hold and prevent premature reactivation.");
  assert(searchListings(state, "borrower-three", {
    query: "", category: "All categories", mode: "all"
  }).every((item) => item.id !== "rental-camera"));
  assertThrows(() => createRequest(state, "borrower-three", {
    listingId: "rental-camera", ...dates(10, 2), requestMode: "rent"
  }), /dispute is under review/i);
  const pendingApproval = approveRequest(state, "owner", pendingRequest.id);
  assert(pendingApproval.conflict && pendingRequest.status === "declined", "A pending request must be declined if a dispute is opened before owner approval.");

  state.currentUserId = "owner";
  reportItemUnavailable(state, "owner", newBooking.id, "The item remains under dispute review.", "cancel");

  assert(previousBooking.status === "disputed");
  assert(previousBooking.depositStatus === "Pending review");
  assert(JSON.stringify(previousDispute) === disputeBefore);
  assert(JSON.stringify(previousTransaction) === transactionBefore);
  assert(!previousTransaction.refundRecords);
  assert(state.transactions.find((item) => item.bookingId === newBooking.id).refundRecords.length === 1);
  assertThrows(() => toggleListing(state, "owner", "rental-camera"), /dispute is under review/i);
});

await test("UNAVAIL-004", "Resolve the item issue and resume other paused approved bookings", () => {
  const state = makeState();
  const first = createApprovedBooking(state, "borrower", dates(3, 2));
  const second = createApprovedBooking(state, "borrower-two", dates(6, 2));
  const request = state.requests.find((item) => item.id === second.requestId);
  const firstRequest = state.requests.find((item) => item.id === first.requestId);
  reportItemUnavailable(state, "owner", first.id, "The item requires repair.", "pause");
  assert(first.status === "unavailable" && second.status === "unavailable");
  assert(request.status === "unavailable");
  reportItemUnavailable(state, "owner", first.id, "The item requires repair.", "cancel");

  toggleListing(state, "owner", "rental-camera");

  assert(state.listings[0].status === "active");
  assert(state.listings[0].unavailabilityReport.resolvedAt);
  assert(first.status === "cancelled" && second.status === "approved");
  assert(firstRequest.status === "cancelled");
  assert(request.status === "approved");
  assert(second.unavailabilityReport.resolvedAt);
  assert(second.borrowerNotice.type === "item-availability-resolved");
  assert(request.unavailabilityResolvedAt);
  state.currentUserId = "borrower-two";
  assert(MyBookings({ state }).includes("The owner resolved the item issue."));
  assert(startExchange(second, "pickup").owner && startExchange(second, "pickup").borrower);
});

for (const result of results) {
  const row = document.createElement("li");
  row.dataset.status = result.status.toLowerCase();
  row.textContent = `${result.status} ${result.id} — ${result.name}${result.detail ? `: ${result.detail}` : ""}`;
  resultList.append(row);
}

const passed = results.filter((result) => result.status === "Pass").length;
const failed = results.length - passed;
summary.dataset.passed = String(passed);
summary.dataset.failed = String(failed);
summary.textContent = `${passed} passed, ${failed} failed, ${results.length} total`;
