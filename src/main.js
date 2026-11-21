import { Navbar } from "./components/Navbar.js";
import { showToast } from "./components/Toast.js";
import { Home } from "./pages/Home.js";
import { Login } from "./pages/Login.js";
import { Register } from "./pages/Register.js";
import { PasswordReset } from "./pages/PasswordReset.js";
import { Verification } from "./pages/Verification.js";
import { BrowseItems } from "./pages/BrowseItems.js";
import { ItemDetails } from "./pages/ItemDetails.js";
import { CreateListing } from "./pages/CreateListing.js";
import { MyListings } from "./pages/MyListings.js";
import { MyBookings } from "./pages/MyBookings.js";
import { OwnerDashboard } from "./pages/OwnerDashboard.js";
import { OwnerRequests } from "./pages/OwnerRequests.js";
import { BookingDetails } from "./pages/BookingDetails.js";
import { Pickup } from "./pages/Pickup.js";
import { ActiveRental } from "./pages/ActiveRental.js";
import { Return } from "./pages/Return.js";
import { TransactionHistory } from "./pages/TransactionHistory.js";
import { Receipt } from "./pages/Receipt.js";
import { Profile } from "./pages/Profile.js";
import { DisputeForm, Disputes, Support } from "./pages/Disputes.js";
import { authenticate, logout, register, resetPassword } from "./services/authService.js";
import { loadState, parseExternalState, saveState } from "./services/storageService.js";
import {
  approveRequest,
  completeChecklist,
  confirmExchange,
  createRequest,
  declineRequest,
  getBooking,
  startExchange,
  startReturn
} from "./services/bookingService.js";
import { deleteListing, saveListing, searchListings, toggleListing } from "./services/listingService.js";
import { serviceFee, settleCleanReturn } from "./services/paymentService.js";
import { openDispute, resolveDispute, reviewDispute } from "./services/disputeService.js";
import {
  setAutomaticVerification,
  startManualVerification,
  completeManualVerification,
  sendEmailVerification,
  completeEmailVerification,
  completeGovernmentIdStep,
  completeSelfieStep,
  resetVerificationDemo
} from "./services/verificationService.js";
import { collectImages, readImage } from "./utils/validation.js";
import { getOfflineQueue, queueOfflineChecklist, syncOfflineQueue } from "./services/offlineSyncService.js";
import { applyPickupPayment } from "./services/transactionService.js";
import {
  CHECKLIST_LABELS,
  DEPOSIT_VALUE_THRESHOLD,
  DEFAULT_DEPOSIT_RATIO,
  SESSION_KEY,
  STORE_KEY
} from "./utils/constants.js";
import { dayCount } from "./utils/dateUtils.js";
import { escapeHtml, money } from "./utils/html.js";
import { ItemCard } from "./components/ItemCard.js";

const app = document.getElementById("app");
const ui = {
  query: "",
  category: "All categories",
  mode: "all",
  sort: "newest",
  showDeleted: false
};
let state;
const PROTOTYPE_OFFLINE_KEY = "borrowit-v11:prototype-offline";

function isPrototypeOffline() {
  return sessionStorage.getItem(PROTOTYPE_OFFLINE_KEY) === "true";
}

function routeFromHash() {
  const parts = decodeURIComponent(location.hash.replace(/^#\/?/, "")).split("/").filter(Boolean);
  if (!parts.length) return { name: state.currentUserId ? "browse" : "home" };
  if (parts[0] === "item") return { name: "detail", id: parts[1] };
  if (parts[0] === "listing" && parts[1] === "new") return { name: "create-listing" };
  if (parts[0] === "listing" && parts[1] === "edit") return { name: "create-listing", id: parts[2] };
  if (parts[0] === "booking") return { name: "booking", id: parts[1] };
  if (parts[0] === "pickup") return { name: "pickup", id: parts[1] };
  if (parts[0] === "active") return { name: "active", id: parts[1] };
  if (parts[0] === "return") return { name: "return", id: parts[1] };
  if (parts[0] === "receipt") return { name: "receipt", id: parts[1] };
  if (parts[0] === "disputes" && parts[1] === "new") return { name: "dispute-form", id: parts[2] };
  return { name: parts[0] };
}

function renderPage(route) {
  const user = state.users.find((item) => item.id === state.currentUserId);
  const protectedRoutes = new Set([
    "browse", "detail", "verify", "create-listing", "listings", "bookings", "owner",
    "requests", "booking", "pickup", "active", "return", "transactions", "receipt",
    "profile", "disputes", "dispute-form", "support"
  ]);
  if (protectedRoutes.has(route.name) && !user) return Login({ state });
  switch (route.name) {
    case "home": return Home({ state });
    case "login": return Login({ state });
    case "register": return Register();
    case "reset": return PasswordReset();
    case "browse": return BrowseItems({ state, ui });
    case "detail": return ItemDetails({ state, listingId: route.id });
    case "verify": return Verification({ user });
    case "listing":
    case "create-listing": return CreateListing({ state, listingId: route.id });
    case "listings": return MyListings({ state, ui });
    case "bookings": return MyBookings({ state });
    case "owner": return OwnerDashboard({ state });
    case "requests": return OwnerRequests({ state });
    case "booking": return BookingDetails({ state, bookingId: route.id });
    case "pickup": return Pickup({ state, bookingId: route.id });
    case "active": return ActiveRental({ state, bookingId: route.id });
    case "return": return Return({ state, bookingId: route.id });
    case "transactions": return TransactionHistory({ state });
    case "receipt": return Receipt({ state, transactionId: route.id });
    case "profile": return Profile({ user, prototypeOffline: isPrototypeOffline() });
    case "disputes": return Disputes({ state });
    case "dispute-form": return DisputeForm({ state, bookingId: route.id });
    case "support": return Support({ state });
    default: return user ? BrowseItems({ state, ui }) : Home({ state });
  }
}

function render() {
  const route = routeFromHash();
  const user = state.users.find((item) => item.id === state.currentUserId);
  const content = renderPage(route);
  app.innerHTML = `${Navbar({ state, route: route.name })}
    <main class="main" id="main-content">${content}</main>
    <footer class="footer-note">BorrowIT is a campus prototype. Identity, payment, and deposit workflows are simulations only.</footer>`;
  updateConnectivityStatus();
  document.title = `${route.name === "detail" ? "Item details" : route.name.replaceAll("-", " ")} · BorrowIT`;
  updateCountdown();
  updateRequestEstimate();
  if (!user && !["home", "login", "register", "reset"].includes(route.name)) {
    showToast("Please log in to continue.");
  }
}

function navigate(route) {
  location.hash = `#/${route}`;
}

function saveAndRender(message) {
  try {
    saveState(state);
    render();
    if (message) showToast(message);
  } catch (error) {
    showToast(`Could not save changes: ${error.message}`);
  }
}

function setFormError(form, message) {
  const target = form.querySelector("[data-error]");
  if (target) target.textContent = message;
  else showToast(message);
}

function fieldValue(data, key) {
  return String(data.get(key) || "").trim();
}

function updateRequestEstimate() {
  const form = app.querySelector('form[data-form="request-booking"]');
  const target = document.getElementById("request-estimate");
  if (!form || !target) return;
  const listing = state.listings.find((item) => item.id === form.dataset.id);
  if (!listing) return;
  const pickupDate = form.elements.pickupDate.value;
  const returnDate = form.elements.returnDate.value;
  const mode = form.elements.requestMode.value;
  if (!pickupDate || !returnDate || returnDate <= pickupDate) {
    target.innerHTML = '<div class="summary-row"><span>Choose a return date after pickup to see your total.</span></div>';
    return;
  }
  const days = dayCount(pickupDate, returnDate);
  const rental = mode === "rent" ? Number(listing.price) * days : 0;
  const fee = serviceFee(rental);
  target.innerHTML = `<div class="summary-row"><span>Rental (${days} day${days === 1 ? "" : "s"})</span><strong>${money(rental)}</strong></div>
    <div class="summary-row"><span>Service fee (simulated)</span><strong>${money(fee)}</strong></div>
    <div class="summary-row"><span>Refundable deposit (held on approval)</span><strong class="held">${listing.deposit ? money(listing.deposit) : "None"}</strong></div>
    <div class="summary-row total"><span>Simulated charge total</span><strong>${money(rental + fee)}</strong></div>`;
}

async function submitForm(form) {
  if (form.dataset.submitting === "true") return;
  form.dataset.submitting = "true";
  const submitButton = form.querySelector('button[type="submit"], button:not([type])');
  if (submitButton) submitButton.disabled = true;
  try {
    const data = new FormData(form);
    const value = (key) => fieldValue(data, key);
    const formType = form.dataset.form;

    if (formType === "login") {
      const account = await authenticate(state, value("email"), value("password"));
      if (!account) throw new Error("Email or password is incorrect.");
      state.currentUserId = account.id;
      saveState(state);
      navigate("browse");
      showToast(`Welcome, ${account.name}`);
      return;
    }

    if (formType === "register") {
      const user = await register(state, {
        name: value("name"),
        email: value("email"),
        password: value("password")
      });
      saveState(state);
      navigate("verify");
      showToast(`Account created for ${user.name}. Complete simulated verification.`);
      return;
    }

    if (formType === "reset-password") {
      await resetPassword(state, value("email"), value("password"));
      saveState(state);
      navigate("login");
      showToast("Demo password updated. Sign in with the new password you just chose.");
      return;
    }

    if (formType === "request-booking") {
      const request = createRequest(state, state.currentUserId, {
        listingId: form.dataset.id,
        pickupDate: value("pickupDate"),
        returnDate: value("returnDate"),
        requestMode: value("requestMode")
      });
      saveState(state);
      navigate("bookings");
      showToast(`Request sent · ${request.days} day${request.days === 1 ? "" : "s"} · ${money(request.rentalFee + request.serviceFee)} simulated charge`);
      return;
    }

    if (formType === "save-listing") {
      const existing = state.listings.find((item) => item.id === form.dataset.id);
      if (!value("name") || !value("description") || !value("value") || !value("deposit") ||
          !value("availability") || !value("pickup") ||
          (value("mode") !== "borrow" && !value("price"))) {
        throw new Error("Complete all required listing fields before publishing.");
      }
      const files = form.elements.image?.files;
      const image = files?.length ? (await collectImages(form.elements.image))[0] : existing?.image || "";
      const result = saveListing(state, state.currentUserId, {
        name: value("name"),
        description: value("description"),
        category: value("category"),
        value: Number(value("value")),
        mode: value("mode"),
        price: Number(value("price")),
        deposit: Number(value("deposit")),
        availability: value("availability"),
        pickup: value("pickup"),
        image
      }, form.dataset.id);
      saveState(state);
      navigate("listings");
      showToast(result.updated ? "Listing updated" : "Listing published");
      return;
    }

    if (formType === "exchange-code") {
      const booking = getBooking(state, form.dataset.id);
      if (!booking || ![booking.borrowerId, booking.ownerId].includes(state.currentUserId)) {
        throw new Error("Booking not found or you do not have access.");
      }
      const exchangeResult = confirmExchange(booking, form.dataset.phase, state.currentUserId, value("code"));
      if (!navigator.onLine || isPrototypeOffline()) {
        queueOfflineChecklist({
          bookingId: booking.id,
          phase: form.dataset.phase,
          role: exchangeResult.role,
          type: "code-exchange",
          evidenceCount: 0
        });
      }
      saveState(state);
      render();
      showToast("Code confirmed. The other party must also verify their code.");
      return;
    }

    if (formType === "complete-checklist") {
      const booking = getBooking(state, form.dataset.id);
      if (!booking || ![booking.borrowerId, booking.ownerId].includes(state.currentUserId)) {
        throw new Error("Booking not found or you do not have access.");
      }
      const phase = form.dataset.phase;
      const checks = {};
      CHECKLIST_LABELS.forEach((_, index) => {
        checks[index] = data.get(`check-${index}`) === "on";
      });
      const evidence = await collectImages(form.elements.evidence);
      const result = completeChecklist(booking, phase, state.currentUserId, checks, evidence, {
        condition: value("condition"),
        pickupNotes: value("pickupNotes"),
        returnNotes: value("returnNotes")
      });
      if (!navigator.onLine || isPrototypeOffline()) {
        queueOfflineChecklist({
          bookingId: booking.id,
          phase,
          role: result.role,
          checks,
          pickupNotes: phase === "pickup" ? value("pickupNotes") : "",
          returnNotes: phase === "return" ? value("returnNotes") : "",
          evidenceCount: evidence.length
        });
      }
      if (result.damageReported) {
        const category = booking.condition === "missing-accessories" ? "Missing accessories" : "Item damaged";
        openDispute(state, booking, category, value("returnNotes") || "Owner reported a condition issue at return.", evidence);
        saveState(state);
        navigate(`booking/${encodeURIComponent(booking.id)}`);
        showToast("Dispute opened. Deposit remains held pending review.");
        return;
      }
      if (phase === "return" && result.bothConfirmed) {
        const openDispute = state.disputes.find((item) =>
          item.bookingId === booking.id && item.status !== "Resolved"
        );
        if (openDispute) {
          saveState(state);
          navigate(`booking/${encodeURIComponent(booking.id)}`);
          showToast("Return checklist confirmed. The dispute remains open and the deposit stays held.");
          return;
        }
        const settlement = settleCleanReturn(state, booking);
        saveState(state);
        navigate(`booking/${encodeURIComponent(booking.id)}`);
        const outcomes = [];
        if (settlement.daysRefunded) outcomes.push(`${settlement.daysRefunded} unused rental day${settlement.daysRefunded === 1 ? "" : "s"} refunded`);
        if (settlement.lateFee) outcomes.push(`${money(settlement.lateFee)} late fee`);
        outcomes.push(`deposit ${booking.depositAmount ? "released" : "not required"}`);
        showToast(`Return complete: ${outcomes.join(" · ")} (simulated only).`);
        return;
      }
      saveState(state);
      if (phase === "pickup" && result.bothConfirmed) {
        applyPickupPayment(state, booking);
        saveState(state);
      }
      render();
      showToast(phase === "pickup" && result.bothConfirmed ? "Pickup confirmed. Rental is now active." : "Checklist confirmed. Waiting for the other party.");
      return;
    }

    if (formType === "create-dispute") {
      const booking = getBooking(state, form.dataset.id);
      if (!booking || ![booking.borrowerId, booking.ownerId].includes(state.currentUserId)) {
        throw new Error("Booking not found or you do not have access.");
      }
      if (!value("description")) throw new Error("Describe the issue before submitting.");
      const evidence = await collectImages(form.elements.evidence);
      const dispute = openDispute(state, booking, value("category"), value("description"), evidence);
      saveState(state);
      navigate(`booking/${encodeURIComponent(booking.id)}`);
      showToast(`Dispute ${dispute.id} opened. Deposit held pending review.`);
    }

    if (formType === "verify-government-id") {
      if (!data.get("governmentId") || !form.elements.governmentId.files.length) throw new Error("Choose a demo government-ID preview.");
      if (!data.get("simulationConsent")) throw new Error("Confirm that this is a prototype submission.");
      completeGovernmentIdStep(state.users.find((user) => user.id === state.currentUserId));
      saveState(state);
      render();
      showToast("Demo ID preview submitted. Continue to the selfie step.");
      return;
    }

    if (formType === "verify-selfie") {
      if (!form.elements.selfie.files.length) throw new Error("Choose a demo selfie preview.");
      if (!data.get("simulationConsent")) throw new Error("Confirm that this is a prototype submission.");
      completeSelfieStep(state.users.find((user) => user.id === state.currentUserId));
      saveState(state);
      render();
      showToast("Demo selfie submitted. Final manual review is ready.");
    }
  } catch (error) {
    setFormError(form, error.message);
  } finally {
    delete form.dataset.submitting;
    if (submitButton?.isConnected) submitButton.disabled = false;
  }
}

function updateCountdown() {
  document.querySelectorAll("[data-countdown]").forEach((target) => {
    const remaining = Date.parse(target.dataset.countdown) - Date.now();
    if (remaining <= 0) {
      const overdue = Math.abs(remaining);
      const days = Math.floor(overdue / 86400000);
      const hours = Math.floor((overdue % 86400000) / 3600000);
      const minutes = Math.floor((overdue % 3600000) / 60000);
      target.textContent = `Overdue by ${days}d ${hours}h ${minutes}m`;
      return;
    }
    const days = Math.floor(remaining / 86400000);
    const hours = Math.floor((remaining % 86400000) / 3600000);
    const minutes = Math.floor((remaining % 3600000) / 60000);
    target.textContent = `${days}d ${hours}h ${minutes}m`;
  });
}

function renderSearchResults(input) {
  const results = document.getElementById("listing-results");
  if (!results) return;
  const rows = searchListings(state, state.currentUserId, ui);
  results.innerHTML = rows.length
    ? rows.map((listing) => ItemCard(state, listing)).join("")
    : '<div class="empty" style="grid-column:1/-1">No listings match those filters yet. Try another category or search term.</div>';
  input?.focus();
}

function handleClick(event) {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const { action, id } = button.dataset;

  if (action === "logout") {
    logout(state);
    try { saveState(state); }
    catch (error) { showToast(`Could not save sign-out: ${error.message}`); }
    navigate("login");
    showToast("You have been logged out.");
  } else if (action === "mode-filter") {
    ui.mode = button.dataset.mode;
    render();
  } else if (action === "listing-filter") {
    ui.mode = button.dataset.mode;
    render();
  } else if (action === "toggle-listing") {
    try {
      const listing = toggleListing(state, state.currentUserId, id);
      saveAndRender(`Listing ${listing.status}.`);
    } catch (error) { showToast(error.message); }
  } else if (action === "delete-listing") {
    const listing = state.listings.find((item) => item.id === id);
    if (!listing) return showToast("Listing not found.");
    if (!window.confirm(`Delete "${listing.name}"? Existing booking history will be retained.`)) return;
    try {
      deleteListing(state, state.currentUserId, id);
      saveAndRender("Listing deleted.");
    } catch (error) { showToast(error.message); }
  } else if (action === "approve-request") {
    try {
      const result = approveRequest(state, state.currentUserId, id);
      saveState(state);
      render();
      showToast(result.conflict
        ? `Request declined: ${result.request.declineReason}`
        : "Request approved. Overlapping requests declined; payment remains simulated.");
    } catch (error) { showToast(error.message); }
  } else if (action === "decline-request") {
    const reason = window.prompt("Optional reason for declining this request:", "");
    if (reason === null) return;
    try {
      declineRequest(state, state.currentUserId, id, reason);
      saveAndRender("Request declined.");
    } catch (error) { showToast(error.message); }
  } else if (action === "start-pickup") {
    const booking = getBooking(state, id);
    if (!booking || ![booking.borrowerId, booking.ownerId].includes(state.currentUserId)) return showToast("Booking not found.");
    if (!booking.pickupCodes) startExchange(booking, "pickup");
    try {
      saveState(state);
      render();
    } catch (error) { showToast(`Could not save pickup codes: ${error.message}`); }
  } else if (action === "start-return") {
    try {
      const booking = getBooking(state, id);
      if (!booking || ![booking.borrowerId, booking.ownerId].includes(state.currentUserId)) throw new Error("Booking not found.");
      startReturn(booking);
      saveState(state);
      navigate(`return/${encodeURIComponent(id)}`);
    } catch (error) { showToast(error.message); }
  } else if (action === "verify-auto") {
    setAutomaticVerification(state.users.find((user) => user.id === state.currentUserId));
    saveAndRender("Demo verification complete.");
  } else if (action === "verify-email-send") {
    const user = state.users.find((item) => item.id === state.currentUserId);
    sendEmailVerification(user);
    saveState(state);
    render();
    let remaining = 5;
    const countdown = window.setInterval(() => {
      const target = document.querySelector("[data-email-countdown]");
      if (!target) {
        window.clearInterval(countdown);
        return;
      }
      remaining -= 1;
      target.textContent = String(Math.max(0, remaining));
    }, 1000);
    window.setTimeout(() => {
      window.clearInterval(countdown);
      const currentUser = state.users.find((item) => item.id === state.currentUserId);
      if (currentUser && currentUser.verificationSteps?.emailSent) {
        completeEmailVerification(currentUser);
        saveState(state);
        if (location.hash === "#/verify") render();
        showToast("Demo email automatically verified.");
      }
    }, 5000);
  } else if (action === "verify-email") {
    const user = state.users.find((item) => item.id === state.currentUserId);
    completeEmailVerification(user);
    saveAndRender("Demo email verified.");
  } else if (action === "verify-manual") {
    startManualVerification(state.users.find((user) => user.id === state.currentUserId));
    saveAndRender("Manual demo verification is pending.");
  } else if (action === "verify-approve") {
    try {
      completeManualVerification(state.users.find((user) => user.id === state.currentUserId));
      saveAndRender("Manual demo verification completed.");
    } catch (error) { showToast(error.message); }
  } else if (action === "verify-reset") {
    resetVerificationDemo(state.users.find((user) => user.id === state.currentUserId));
    saveAndRender("Verification demo reset.");
  } else if (action === "toggle-prototype-offline") {
    const nextOffline = !isPrototypeOffline();
    if (nextOffline) sessionStorage.setItem(PROTOTYPE_OFFLINE_KEY, "true");
    else sessionStorage.removeItem(PROTOTYPE_OFFLINE_KEY);
    if (!nextOffline) {
      const result = syncOfflineQueue(false);
      if (result.synced) showToast(`${result.synced} offline checklist change${result.synced === 1 ? "" : "s"} synchronized.`);
    }
    saveAndRender(nextOffline ? "Prototype offline mode enabled." : "Prototype is back online.");
  } else if (action === "dispute-review") {
    try {
      const dispute = state.disputes.find((item) => item.id === id);
      reviewDispute(dispute);
      saveAndRender("Dispute marked under review.");
    } catch (error) { showToast(error.message); }
  } else if (action === "resolve-dispute") {
    const outcome = button.dataset.outcome;
    if (!window.confirm(`Resolve this dispute and ${outcome === "release" ? "release" : "mark as withheld"} the deposit?`)) return;
    try {
      resolveDispute(state, id, outcome);
      saveAndRender("Dispute resolved in the demo. No payment or refund occurred.");
    } catch (error) { showToast(error.message); }
  }
}

async function previewImages(input) {
  const form = input.closest("form");
  const preview = form?.querySelector("[data-evidence-preview], [data-phase-image-preview], [data-image-preview], [data-verification-preview]");
  if (!preview) return;
  preview.replaceChildren();
  const files = [...input.files].slice(0, 5);
  try {
    for (const file of files) {
      const image = document.createElement("img");
      image.className = "evidence";
      image.alt = "Selected image preview";
      image.src = await readImage(file);
      preview.appendChild(image);
    }
  } catch (error) {
    setFormError(form, error.message);
  }
}

function handleChange(event) {
  const target = event.target;
  if (target.matches("#listing-value")) {
    const itemValue = Number(target.value || 0);
    const deposit = app.querySelector("#listing-deposit");
    if (deposit && deposit.dataset.autoDeposit === "true") {
      deposit.value = itemValue > DEPOSIT_VALUE_THRESHOLD
        ? (Math.round(itemValue * DEFAULT_DEPOSIT_RATIO * 100) / 100).toFixed(2)
        : "0";
    }
  } else if (target.matches("#listing-deposit")) {
    target.dataset.autoDeposit = "false";
  } else
  if (target.matches('[type="file"]')) {
    previewImages(target);
    const form = target.closest("form");
    if (form?.dataset.form?.startsWith("verify-")) {
      const button = form.querySelector("button");
      button.disabled = !(target.files.length && form.elements.simulationConsent?.checked);
    }
    return;
  }
  if (target.matches('input[name="simulationConsent"]')) {
    const form = target.closest("form");
    if (form?.dataset.form?.startsWith("verify-")) {
      const fileInput = form.querySelector('input[type="file"]');
      const button = form.querySelector("button");
      button.disabled = !(fileInput?.files.length && target.checked);
    }
  }
  if (target.matches('[data-filter="category"]')) {
    ui.category = target.value;
    render();
  } else if (target.matches('[data-filter="sort"]')) {
    ui.sort = target.value;
    render();
  } else if (target.matches("[data-show-deleted]")) {
    ui.showDeleted = target.checked;
    render();
  } else if (target.matches("[data-listing-mode]")) {
    const price = app.querySelector("[data-rental-price]");
    const help = app.querySelector("[data-price-help]");
    const borrowingOnly = target.value === "borrow";
    if (price) {
      price.disabled = borrowingOnly;
      if (borrowingOnly) price.value = "0";
    }
    if (help) help.textContent = borrowingOnly ? "Free borrowing has no rental charge." : "Required for rental listings.";
  } else if (target.matches('input[type="checkbox"][name^="check-"]')) {
    const form = target.closest('form[data-form="complete-checklist"]');
    const submit = form?.querySelector('button[type="submit"], button:not([type])');
    if (form && submit && !submit.textContent.includes("confirmed")) {
      submit.disabled = ![...form.querySelectorAll('input[type="checkbox"][name^="check-"]')].every((item) => item.checked);
    }
  }
}

function handleInput(event) {
  const target = event.target;
  if (target.matches("#listing-value")) {
    const itemValue = Number(target.value || 0);
    const deposit = app.querySelector("#listing-deposit");
    if (deposit && deposit.dataset.autoDeposit === "true") {
      deposit.value = itemValue > DEPOSIT_VALUE_THRESHOLD
        ? (Math.round(itemValue * DEFAULT_DEPOSIT_RATIO * 100) / 100).toFixed(2)
        : "0";
    }
  } else if (target.matches("#listing-deposit")) {
    target.dataset.autoDeposit = "false";
  } else if (target.matches("[data-search]")) {
    ui.query = target.value;
    renderSearchResults(target);
  } else if (target.closest('form[data-form="request-booking"]')) {
    updateRequestEstimate();
  }
}

function updateConnectivityStatus() {
  const pending = getOfflineQueue().filter((entry) => !entry.synced).length;
  const offline = !navigator.onLine || isPrototypeOffline();
  let indicator = document.getElementById("offline-status");
  if (!offline) {
    if (pending) syncOfflineQueue(false);
    indicator?.remove();
    return;
  }
  if (!indicator) {
    indicator = document.createElement("div");
    indicator.id = "offline-status";
    indicator.className = "offline-status";
    app.prepend(indicator);
  }
  indicator.className = "offline-status offline";
  indicator.textContent = pending
    ? `Offline · ${pending} checklist change${pending === 1 ? "" : "s"} queued`
    : "Offline · checklist changes will be queued";
}

async function initialize() {
  try {
    const loaded = await loadState();
    state = loaded.state;
    if (loaded.warning) showToast(loaded.warning);
    if (!location.hash) location.hash = `#/${state.currentUserId ? "browse" : "home"}`;
    app.addEventListener("click", handleClick);
    app.addEventListener("submit", (event) => {
      const form = event.target.closest("form[data-form]");
      if (!form) return;
      event.preventDefault();
      submitForm(form);
    });
    app.addEventListener("change", handleChange);
    app.addEventListener("input", handleInput);
    window.addEventListener("offline", () => {
      updateConnectivityStatus();
      showToast("You are offline. Checklist changes will be saved locally.");
    });
    window.addEventListener("online", () => {
      updateConnectivityStatus();
      showToast("Back online. Offline checklist changes synchronized.");
    });
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./service-worker.js").catch((error) => {
        console.error("BorrowIT service worker registration failed:", error);
      });
    }
    window.addEventListener("hashchange", render);
    window.addEventListener("storage", (event) => {
      if (event.key !== STORE_KEY) return;
      if (!event.newValue) {
        showToast("Shared demo data was removed in another tab. Reload to start a fresh demo.");
        return;
      }
      try {
        const latest = parseExternalState(event.newValue);
        const tabUserId = state.currentUserId;
        Object.assign(state, latest);
        state.currentUserId = state.users.some((user) => user.id === tabUserId) ? tabUserId : null;
        if (!state.currentUserId) sessionStorage.removeItem(SESSION_KEY);
        render();
        showToast("Listings and requests updated from another tab.");
      } catch (error) {
        showToast(`Could not load updates from another tab: ${error.message}`);
      }
    });
    render();
    updateConnectivityStatus();
    window.setInterval(updateCountdown, 1000);
  } catch (error) {
    app.innerHTML = `<main class="main"><div class="notice warn"><b>BorrowIT could not start.</b><br>${escapeHtml(error.message)}<br>Try running a local HTTP server and reload.</div></main>`;
    console.error("BorrowIT initialization failed:", error);
  }
}

initialize();
