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
import { Messages } from "./pages/Messages.js";
import { authenticate, logout, register } from "./services/authService.js";
import { loadState, parseExternalState, saveState } from "./services/storageService.js";
import {
  approveRequest,
  completeChecklist,
  confirmExchange,
  createRequest,
  declineRequest,
  agreeToEarlyExchange,
  getBooking,
  reportItemUnavailable,
  startExchange,
  startReturn
} from "./services/bookingService.js";
import { deleteListing, saveListing, searchListings, toggleListing } from "./services/listingService.js";
import { serviceFee, settleCleanReturn } from "./services/paymentService.js";
import { openDispute } from "./services/disputeService.js";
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
  date: "",
  pickupDate: "",
  returnDate: "",
  distanceKm: "",
  location: "",
  minPrice: "",
  maxPrice: "",
  condition: "",
  advancedSearch: false,
  showDeleted: false
};
let state;
const OFFLINE_CHECKLIST_KEY = "borrowit-v11:offline-checklists";

function isOfflineChecklistEnabled() {
  return sessionStorage.getItem(OFFLINE_CHECKLIST_KEY) === "true";
}

function routeFromHash() {
  const parts = decodeURIComponent(location.hash.replace(/^#\/?/, "")).split("/").filter(Boolean);
  if (location.hash.startsWith("#profile-")) return { name: "profile", section: location.hash.slice(1) };
  if (!parts.length) return { name: state.currentUserId ? "browse" : "home" };
  if (parts[0] === "profile" && parts[1]) return { name: "profile", section: parts[1] };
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
  if (user && !user.onboardingCompleted) {
    if (route.name === "verify") return Verification({ user, onboarding: true, draft: state.identitySubmissions?.find((item) => item.userId === user.id && item.status === "Draft") });
    if (route.name === "login" || route.name === "reset") return route.name === "login" ? Login({ state }) : PasswordReset();
  }
  const protectedRoutes = new Set([
    "browse", "detail", "verify", "create-listing", "listings", "bookings", "owner",
    "requests", "booking", "pickup", "active", "return", "transactions", "receipt",
    "profile", "disputes", "dispute-form", "support"
    ,"messages"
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
    case "profile": return Profile({
      user,
      section: route.section || "profile-personal",
      offlineChecklistEnabled: isOfflineChecklistEnabled(),
      reviews: (state.reviews || []).filter((review) => review.revieweeId === state.currentUserId),
      notifications: (state.notifications || []).filter((notification) => notification.userId === state.currentUserId),
      paymentMethods: (state.paymentMethods || []).filter((method) => method.userId === state.currentUserId)
    });
    case "disputes": return Disputes({ state });
    case "dispute-form": return DisputeForm({ state, bookingId: route.id });
    case "support": return Support({ state });
    case "messages": return Messages({ state });
    default: return user ? BrowseItems({ state, ui }) : Home({ state });
  }
}

function render() {
  const route = routeFromHash();
  const user = state.users.find((item) => item.id === state.currentUserId);
  if (user && !user.onboardingCompleted && route.name !== "verify" && route.name !== "login" && route.name !== "reset") {
    location.replace("#/verify");
    return;
  }
  const content = renderPage(route);
  app.innerHTML = `${Navbar({ state, route: route.name, onboarding: Boolean(user && !user.onboardingCompleted) })}
    <main class="main" id="main-content">${content}</main>
    <footer class="footer-note">BorrowIT · Campus sharing community</footer>`;
  updateConnectivityStatus();
  document.title = `${route.name === "detail" ? "Item details" : route.name.replaceAll("-", " ")} · BorrowIT`;
  updateCountdown();
  updateRequestEstimate();
  if (route.name === "profile") {
    const sectionId = route.section || "profile-personal";
    window.requestAnimationFrame(() => {
      const section = document.getElementById(sectionId);
      if (section) section.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  }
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
  target.innerHTML = `<div class="summary-row"><span>Rental fee · ${days} day${days === 1 ? "" : "s"}</span><strong>${money(rental)}</strong></div>
    <div class="summary-row"><span>Service fee</span><strong>${money(fee)}</strong></div>
    <div class="summary-row"><span>Security deposit · not processed</span><strong class="held">${listing.deposit ? money(listing.deposit) : "None"}</strong></div>
  <div class="summary-row total"><span>Estimated total amount</span><strong>${money(rental + fee + Number(listing.deposit || 0))}</strong></div>
    <p class="small muted">Payment processing is unavailable. These amounts are estimates only.</p>`;
}

async function submitForm(form, submitter) {
  if (form.dataset.submitting === "true") return;
  form.dataset.submitting = "true";
  const submitButton = submitter || form.querySelector('button[type="submit"], button:not([type])');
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
      showToast(`Welcome to BorrowIT, ${user.name}.`);
      return;
    }

    if (formType === "reset-request") {
      const response = await fetch("/api/auth/reset-request", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: value("email") })
      });
      let result = {};
      try { result = await response.json(); } catch (_) {}
      throw new Error(result.error || "Password recovery is unavailable.");
    }

    if (formType === "identity-draft") {
      const facePhoto = form.elements.facePhoto?.files?.length ? (await collectImages(form.elements.facePhoto))[0] : value("draftFacePhoto");
      const documentFront = form.elements.documentFront?.files?.length ? (await collectImages(form.elements.documentFront))[0] : value("draftDocumentFront");
      const documentBack = form.elements.documentBack?.files?.length ? (await collectImages(form.elements.documentBack))[0] : "";
      const response = await fetch("/api/identity/draft", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: value("fullName"),
          documentType: value("documentType"),
          documentNumberLast4: value("documentNumberLast4"),
          documentFront,
          documentBack,
          facePhoto
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save identity draft.");
      showToast("Identity draft saved.");
      return;
    }

    if (formType === "identity-submit") {
      const documentFront = form.elements.documentFront?.files?.length
        ? (await collectImages(form.elements.documentFront))[0] : value("draftDocumentFront");
      const documentBack = form.elements.documentBack?.files?.length
        ? (await collectImages(form.elements.documentBack))[0] : "";
      const facePhoto = form.elements.facePhoto?.files?.length
        ? (await collectImages(form.elements.facePhoto))[0] : value("draftFacePhoto");
      const response = await fetch("/api/identity/submit", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: value("fullName"),
          documentType: value("documentType"),
          documentNumberLast4: value("documentNumberLast4"),
          mockIdentity: data.get("mockIdentity") === "on",
          documentFront,
          documentBack,
          facePhoto
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not submit identity review.");
      const submittedUser = state.users.find((item) => item.id === state.currentUserId);
      if (submittedUser) {
        submittedUser.initialIdentitySubmitted = true;
        submittedUser.onboardingCompleted = true;
        submittedUser.profilePhoto = facePhoto;
        submittedUser.verification = "pending";
        submittedUser.verificationMethod = "";
      }
      saveState(state);
      navigate("browse");
      showToast("Identity submitted for review.");
      return;
    }

    if (formType === "update-profile") {
      const name = value("name");
      if (!name || name.length > 80) throw new Error("Enter a valid display name.");
      const user = state.users.find((item) => item.id === state.currentUserId);
      if (!user) throw new Error("Sign in again before updating your profile.");
      user.name = name;
      saveState(state);
      render();
      showToast("Profile updated.");
      return;
    }

    if (formType === "update-profile-picture") {
      const files = form.elements.profilePhoto?.files;
      if (!files?.length) throw new Error("Choose an image first.");
      const [photo] = await collectImages(form.elements.profilePhoto);
      const user = state.users.find((item) => item.id === state.currentUserId);
      if (!user) throw new Error("Sign in again.");
      user.profilePhoto = photo;
      saveState(state);
      render();
      showToast("Profile picture updated.");
      return;
    }

    if (formType === "change-password") {
      const response = await fetch("/api/auth/password/change", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: value("currentPassword"),
          newPassword: value("newPassword")
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not change password.");
      saveState(state);
      render();
      showToast("Password changed.");
      return;
    }

    if (formType === "add-test-card") {
      const response = await fetch("/api/payments/method", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "card",
          cardholderName: value("cardholderName"),
          cardNumber: value("cardNumber"),
          cvv: value("cvv"),
          expiryMonth: value("expiryMonth"),
          expiryYear: value("expiryYear"),
          billingAddress: value("billingAddress"),
          city: value("city"),
          province: value("province"),
          postalCode: value("postalCode"),
          country: value("country"),
          isDefault: data.get("isDefault") === "on",
          paymentPassword: value("paymentPassword"),
          testOnly: data.get("testOnly") === "on"
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not add test card.");
      showToast("Payment method saved using the demo/sandbox workflow.");
      render();
      return;
    }

    if (formType === "send-message") {
      const recipientId = value("recipientId");
      const listingName = value("listingName");
      const selectedListing = state.listings.find((listing) =>
        listing.id === value("listingId") || listing.name === listingName
      );
      const listingId = selectedListing?.id || value("listingId");
      if (!recipientId) throw new Error("Select a recipient from the search suggestions.");
      if (!listingId) throw new Error("Select an eligible listing from the listing suggestions.");
      const response = await fetch("/api/messages", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listingId, recipientId, body: value("body")
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not send message.");
      state.messages ||= [];
      state.messages.unshift(result.message);
      saveState(state);
      render();
      showToast("Message sent.");
      return;
    }

    if (formType === "submit-review") {
      const response = await fetch("/api/reviews", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: form.dataset.id,
          rating: Number(value("rating")),
          text: value("text")
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not submit review.");
      state.reviews ||= [];
      state.reviews.unshift(result.review);
      saveState(state);
      render();
      showToast("Review submitted.");
      return;
    }

    if (formType === "request-extension") {
      const response = await fetch("/api/extensions/request", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: form.dataset.id, newReturnDate: value("newReturnDate") })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not request extension.");
      const booking = getBooking(state, form.dataset.id);
      booking.extensions ||= [];
      booking.extensions.push(result.extension);
      saveState(state);
      render();
      showToast("Extension requested.");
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
      showToast("Request submitted. Awaiting owner approval.");
      return;
    }

    if (formType === "save-listing") {
      const existing = state.listings.find((item) => item.id === form.dataset.id);
      if (!value("name") || !value("description") || !value("value") || !value("deposit") ||
          !value("availability") || !value("pickup") ||
          (value("mode") !== "borrow" && !value("price"))) {
        throw new Error("Complete all required listing fields before publishing.");
      }
      const files = form.elements.images?.files;
      const images = files?.length ? await collectImages(form.elements.images) : existing?.images?.length ? existing.images : existing?.image ? [existing.image] : [];
      const image = images[0] || "";
      const result = saveListing(state, state.currentUserId, {
        name: value("name"),
        description: value("description"),
        category: value("category"),
        condition: value("condition"),
        value: Number(value("value")),
        mode: value("mode"),
        price: Number(value("price")),
        deposit: Number(value("deposit")),
        availability: value("availability"),
        pickup: value("pickup"),
        image,
        images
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
      if (!navigator.onLine || isOfflineChecklistEnabled()) {
        queueOfflineChecklist({
          bookingId: booking.id,
          phase: form.dataset.phase,
          role: exchangeResult.role,
          type: "code-exchange",
          enteredCode: value("code"),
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
      const offlineHandover = !navigator.onLine || isOfflineChecklistEnabled();
      const checks = {};
      CHECKLIST_LABELS.forEach((_, index) => {
        checks[index] = data.get(`check-${index}`) === "on";
      });
      const evidence = await collectImages(form.elements.evidence);
      const result = completeChecklist(booking, phase, state.currentUserId, checks, evidence, {
        condition: value("condition"),
        pickupNotes: value("pickupNotes"),
        returnNotes: value("returnNotes"),
        requireEvidence: true
      });
      if (offlineHandover) {
        queueOfflineChecklist({
          bookingId: booking.id,
          phase,
          role: result.role,
          checks,
          pickupNotes: phase === "pickup" ? value("pickupNotes") : "",
          returnNotes: phase === "return" ? value("returnNotes") : "",
          evidence,
          evidenceCount: evidence.length
        });
        if (phase === "pickup" && result.bothConfirmed) booking.status = "approved";
      }
      if (result.damageReported) {
        const category = booking.condition === "missing-accessories" ? "Missing accessories" : "Item damaged";
        openDispute(state, booking, category, value("returnNotes") || "Owner reported a condition issue at return.", evidence);
        saveState(state);
        navigate(`booking/${encodeURIComponent(booking.id)}`);
        showToast("Dispute opened and pending review. No funds are held.");
        return;
      }
      if (phase === "return" && result.bothConfirmed && !offlineHandover) {
        const openDispute = state.disputes.find((item) =>
          item.bookingId === booking.id && item.status !== "Resolved"
        );
        if (openDispute) {
          saveState(state);
          navigate(`booking/${encodeURIComponent(booking.id)}`);
          showToast("Return checklist confirmed. The dispute remains open; no funds are held.");
          return;
        }
        settleCleanReturn(state, booking);
        saveState(state);
        navigate(`booking/${encodeURIComponent(booking.id)}`);
        showToast("Return confirmed. Estimated adjustments are available in transaction details.");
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
      showToast(`Dispute ${dispute.id} opened and pending review. No funds are held.`);
    }

    if (formType === "item-unavailable") {
      const decision = submitter?.name === "decision" ? submitter.value : "";
      if (decision === "cancel" && !window.confirm(
        "Cancel this booking and upcoming pickup? BorrowIT will record the full estimated refund, but cannot process it because no payment provider is connected."
      )) return;
      const result = reportItemUnavailable(
        state,
        state.currentUserId,
        form.dataset.id,
        value("reason"),
        decision
      );
      saveState(state);
      render();
      showToast(decision === "cancel"
        ? `Booking canceled. Full estimated refund of ${money(result.refund.totalAmount)} recorded as not processed.`
        : "Item paused and borrower notification saved. Pickup is on hold.");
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
  } else if (action === "save-identity-draft") {
    const form = button.closest("form");
    if (form) {
      form.dataset.form = "identity-draft";
      submitForm(form, button).finally(() => { form.dataset.form = "identity-submit"; });
    }
  } else if (action === "choose-listing") {
    const listingInput = document.getElementById("message-listing-search");
    const listingIdInput = document.getElementById("message-listing-id");
    if (listingInput) listingInput.value = button.dataset.listingName || "";
    if (listingIdInput) listingIdInput.value = button.dataset.listingChoice || "";
  } else if (action === "open-conversation") {
    const partner = state.users.find((user) => user.id === button.dataset.partner);
    const partnerId = button.dataset.partner;
    const messages = (state.messages || []).filter((message) =>
      (message.senderId === state.currentUserId && message.recipientId === partnerId) ||
      (message.recipientId === state.currentUserId && message.senderId === partnerId)
    ).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    messages.forEach((message) => {
      if (message.recipientId === state.currentUserId) message.status = "Read";
    });
    const panel = document.querySelector("[data-conversation-panel]");
    if (panel) panel.innerHTML = `
      <header class="conversation-header"><strong>${escapeHtml(partner?.name || "Campus member")}</strong><small>${escapeHtml(partner?.email || "")}</small></header>
      <div class="message-history">${messages.length ? messages.map((message) => `
        <div class="message-bubble ${message.senderId === state.currentUserId ? "sent" : "received"}">
          <p>${escapeHtml(message.body)}</p><time>${escapeHtml(message.createdAt)}</time>
        </div>`).join("") : '<div class="empty">No messages in this conversation.</div>'}</div>
      <form class="message-composer" data-form="send-message" novalidate>
        <input type="hidden" name="recipientId" value="${escapeHtml(partnerId)}">
        <input type="hidden" name="listingId" value="${escapeHtml(messages[0]?.listingId || "")}">
        <input name="body" maxlength="2000" placeholder="Write a message" aria-label="Message">
        <button class="btn teal" type="submit">Send</button>
      </form>`;
    saveState(state);
  } else if (action === "resend-email-verification") {
    fetch("/api/auth/email/resend", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json" }, body: "{}"
    }).then(async (response) => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not send verification email.");
      showToast("Development verification email captured.");
    }).catch((error) => showToast(error.message));
  } else if (action === "toggle-mobile-menu") {
    const panel = document.querySelector("[data-mobile-menu]");
    if (!panel) return;
    const open = panel.hidden;
    panel.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  } else if (action === "toggle-notifications") {
    const panel = document.querySelector("[data-notification-panel]");
    if (!panel) return;
    panel.hidden = !panel.hidden;
    button.setAttribute("aria-expanded", String(!panel.hidden));
  } else if (action === "mark-notification") {
    const item = state.notifications?.find((entry) => entry.id === id);
    if (item) item.status = "Read";
    fetch("/api/notifications/read", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notificationId: id })
    }).catch(() => {});
    saveAndRender("Notification marked as read.");
  } else if (action === "mark-all-notifications") {
    (state.notifications || []).filter((item) => item.userId === state.currentUserId)
      .forEach((item) => { item.status = "Read"; });
    fetch("/api/notifications/read-all", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json" }, body: "{}"
    }).catch(() => {});
    saveAndRender("All notifications marked as read.");
  } else if (action === "remove-profile-picture") {
    const user = state.users.find((item) => item.id === state.currentUserId);
    if (user) {
      delete user.profilePhoto;
      saveAndRender("Profile picture removed.");
    }
  } else if (action === "set-default-card" || action === "remove-card") {
    const password = window.prompt("Enter your account password to continue:");
    if (!password) return;
    const endpoint = action === "remove-card" ? "/api/payments/method/delete" : "/api/payments/method/update";
    fetch(endpoint, {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(action === "remove-card"
        ? { methodId: id, paymentPassword: password }
        : { methodId: id, paymentPassword: password, isDefault: true })
    }).then(async (response) => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update card.");
      if (action === "remove-card") {
        state.paymentMethods = (state.paymentMethods || []).filter((method) => method.id !== id);
      } else {
        (state.paymentMethods || []).forEach((method) => { method.isDefault = method.id === id; });
      }
      saveAndRender(action === "remove-card" ? "Card removed." : "Default card updated.");
    }).catch((error) => showToast(error.message));
  } else if (action === "edit-card") {
    const password = window.prompt("Enter your account password to edit billing address:");
    if (!password) return;
    const billingAddress = window.prompt("Billing address:");
    if (billingAddress === null) return;
    const city = window.prompt("City:", "") || "";
    const province = window.prompt("Province/state:", "") || "";
    const postalCode = window.prompt("Postal/ZIP code:", "") || "";
    const country = window.prompt("Country:", "") || "";
    fetch("/api/payments/method/update", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ methodId: id, paymentPassword: password, billingAddress, city, province, postalCode, country })
    }).then(async (response) => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update billing address.");
      const method = (state.paymentMethods || []).find((item) => item.id === id);
      if (method) Object.assign(method, result.method);
      saveAndRender("Billing address updated.");
    }).catch((error) => showToast(error.message));
  } else if (action === "delete-account") {
    if (!window.confirm("Request account deletion? Outstanding obligations must be settled and records may be retained for one month.")) return;
    fetch("/api/account/deletion-request", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json" }, body: "{}"
    }).then(async (response) => {
      const result = await response.json();
      if (!response.ok) throw new Error(`${result.error || "Deletion blocked."}${result.reasons ? `: ${result.reasons.join("; ")}` : ""}`);
      showToast("Deletion request scheduled with a one-month server retention period.");
    }).catch((error) => showToast(error.message));
  } else if (action === "mode-filter") {
    ui.mode = button.dataset.mode;
    render();
  } else if (action === "listing-filter") {
    ui.mode = button.dataset.mode;
    render();
  } else if (action === "toggle-advanced-search") {
    ui.advancedSearch = !ui.advancedSearch;
    render();
  } else if (action === "clear-browse-filters") {
    ui.query = "";
    ui.category = "All categories";
    ui.mode = "all";
    ui.pickupDate = "";
    ui.returnDate = "";
    ui.location = "";
    ui.minPrice = "";
    ui.maxPrice = "";
    ui.condition = "";
    ui.sort = "newest";
    render();
  } else if (action === "toggle-listing") {
    try {
      const current = state.listings.find((item) => item.id === id);
      const resolvingIssue = current?.status === "paused" &&
        current.unavailabilityReport && !current.unavailabilityReport.resolvedAt;
      const listing = toggleListing(state, state.currentUserId, id);
      saveAndRender(resolvingIssue
        ? "Issue marked resolved. Listing reactivated and eligible bookings resumed."
        : `Listing ${listing.status}.`);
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
        : "Request approved. Booking confirmed; payment status remains not processed.");
    } catch (error) { showToast(error.message); }
  } else if (action === "decline-request") {
    const reason = window.prompt("Optional reason for declining this request:", "");
    if (reason === null) return;
    try {
      declineRequest(state, state.currentUserId, id, reason);
      saveAndRender("Request declined.");
    } catch (error) { showToast(error.message); }
  } else if (action === "agree-early-return") {
    try {
      const booking = getBooking(state, id);
      if (!booking || ![booking.borrowerId, booking.ownerId].includes(state.currentUserId)) {
        throw new Error("Booking not found.");
      }
      const phase = "return";
      const result = agreeToEarlyExchange(booking, phase, state.currentUserId);
      saveAndRender(result.bothAgreed
        ? `Both participants agreed to the early ${phase}.`
        : `Your early ${phase} agreement was saved.`);
    } catch (error) { showToast(error.message); }
  } else if (action === "start-pickup") {
    try {
      const booking = getBooking(state, id);
      if (!booking || ![booking.borrowerId, booking.ownerId].includes(state.currentUserId)) {
        throw new Error("Booking not found.");
      }
      if (!booking.pickupCodes) startExchange(booking, "pickup");
      saveState(state);
      render();
    } catch (error) { showToast(`Could not save pickup codes: ${error.message}`); }
  } else if (action === "start-return") {
    try {
      const booking = getBooking(state, id);
      if (!booking || ![booking.borrowerId, booking.ownerId].includes(state.currentUserId)) throw new Error("Booking not found.");
      startReturn(booking);
      saveState(state);
      const returnRoute = `#/return/${encodeURIComponent(id)}`;
      if (location.hash === returnRoute) render();
      else navigate(`return/${encodeURIComponent(id)}`);
    } catch (error) { showToast(error.message); }
  } else if (action === "respond-extension") {
    fetch("/api/extensions/respond", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookingId: id, extensionId: button.dataset.extension, decision: button.dataset.decision })
    }).then(async (response) => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not respond.");
      const booking = getBooking(state, id);
      const extension = (booking.extensions || []).find((item) => item.id === button.dataset.extension);
      if (extension) {
        extension.status = result.extension.status;
        if (result.extension.status === "Approved") {
          booking.returnDate = result.extension.newReturnDate;
          booking.returnDeadline = `${result.extension.newReturnDate}T23:59:59`;
        }
      }
      saveAndRender(`Extension ${result.extension.status.toLowerCase()}.`);
    }).catch((error) => showToast(error.message));
  } else if (action === "toggle-offline-checklist") {
    const nextOffline = !isOfflineChecklistEnabled();
    if (nextOffline) sessionStorage.setItem(OFFLINE_CHECKLIST_KEY, "true");
    else sessionStorage.removeItem(OFFLINE_CHECKLIST_KEY);
    if (!nextOffline) {
      syncOfflineQueue(false).then((result) => {
        if (result.synced) showToast(`${result.synced} offline change${result.synced === 1 ? "" : "s"} synchronized.`);
        if (result.failed) showToast(`${result.failed} offline change${result.failed === 1 ? "" : "s"} still need attention.`);
        render();
      });
    }
    saveAndRender(nextOffline ? "Offline checklist support enabled." : "Online mode resumed. Changes remain saved in this browser.");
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

function updateChecklistState(form) {
  const allowIncomplete = form.dataset.incompleteAllowed === "true";
  const checkboxes = [...form.querySelectorAll('input[type="checkbox"][name^="check-"]')];
  for (const checkbox of checkboxes) {
    const checkline = checkbox.closest("[data-checkline]");
    const warning = checkline?.querySelector(".check-warning");
    const showWarning = allowIncomplete && !checkbox.checked;
    checkline?.classList.toggle("warning", showWarning);
    if (warning) warning.hidden = !showWarning;
  }
  const notice = form.querySelector("[data-incomplete-notice]");
  if (notice) notice.hidden = !allowIncomplete;
  const submit = form.querySelector('button[type="submit"], button:not([type])');
  if (submit && !submit.textContent.includes("confirmed")) {
    submit.disabled = !allowIncomplete && !checkboxes.every((item) => item.checked);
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
    return;
  }
  if (target.matches('[data-filter="category"]')) {
    ui.category = target.value;
    render();
  } else if (target.matches('[data-filter="sort"]')) {
    ui.sort = target.value;
    render();
  } else if (target.matches('[data-filter="date"]')) {
    ui.date = target.value;
    render();
  } else if (target.matches('[data-filter="pickup-date"]')) {
    ui.pickupDate = target.value;
    renderSearchResults(target);
  } else if (target.matches('[data-filter="return-date"]')) {
    ui.returnDate = target.value;
    renderSearchResults(target);
  } else if (target.matches('[data-filter="location"]')) {
    ui.location = target.value;
    renderSearchResults(target);
  } else if (target.matches('[data-filter="min-price"]')) {
    ui.minPrice = target.value;
    renderSearchResults(target);
  } else if (target.matches('[data-filter="max-price"]')) {
    ui.maxPrice = target.value;
    renderSearchResults(target);
  } else if (target.matches('[data-filter="condition"]')) {
    ui.condition = target.value;
    renderSearchResults(target);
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
  } else if (target.matches("#return-condition")) {
    const form = target.closest('form[data-form="complete-checklist"]');
    if (form) {
      form.dataset.incompleteAllowed = String(target.value !== "acceptable");
      updateChecklistState(form);
    }
  } else if (target.matches('input[type="checkbox"][name^="check-"]')) {
    const form = target.closest('form[data-form="complete-checklist"]');
    if (form) updateChecklistState(form);
  }
}

function handleInput(event) {
  const target = event.target;
  if (target.matches("[data-message-search]")) {
    const query = target.value.trim().toLowerCase();
    document.querySelectorAll(".conversation-row").forEach((row) => {
      row.hidden = Boolean(query) && !row.textContent.toLowerCase().includes(query);
    });
  } else if (target.matches("#message-recipient-search")) {
    const query = target.value.trim().toLowerCase();
    const matches = state.users.filter((item) =>
      item.id !== state.currentUserId &&
      [item.name, item.username, item.email]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    );
    const exact = state.users.find((item) =>
      item.id !== state.currentUserId &&
      [item.name, item.username, item.email].filter(Boolean).some((value) =>
        String(value).toLowerCase() === query
      )
    );
    const recipientId = document.getElementById("message-recipient-id");
    const selected = exact || (matches.length === 1 ? matches[0] : null);
    if (recipientId) recipientId.value = selected?.id || "";
    fetch("/api/message-candidates", { credentials: "same-origin", cache: "no-store" })
      .then((response) => response.ok ? response.json() : { recipients: [] })
      .then((payload) => {
        const candidate = (payload.recipients || []).find((item) =>
          [item.name, item.username, item.email].filter(Boolean).some((value) =>
            String(value).toLowerCase() === query ||
            String(value).toLowerCase().includes(query)
          )
        );
        if (!candidate) return;
        const recipientIdInput = document.getElementById("message-recipient-id");
        if (recipientIdInput) recipientIdInput.value = candidate.id;
        const listingInput = document.getElementById("message-listing-search");
        const listingIdInput = document.getElementById("message-listing-id");
        const listingOptions = document.getElementById("listing-options");
        const preview = document.querySelector("[data-listing-choice-preview]");
        if (listingInput) listingInput.value = "";
        if (listingIdInput) listingIdInput.value = "";
        if (listingOptions) {
          listingOptions.innerHTML = (candidate.listings || []).map((listing) =>
            `<option value="${escapeHtml(listing.name)}" data-listing-id="${escapeHtml(listing.id)}">${escapeHtml(listing.name)}</option>`
          ).join("");
        }
        if (preview) {
          preview.innerHTML = (candidate.listings || []).length
            ? candidate.listings.map((listing) => `
              <button type="button" class="listing-choice" data-action="choose-listing" data-listing-choice="${escapeHtml(listing.id)}" data-listing-name="${escapeHtml(listing.name)}">
                ${listing.image ? `<img src="${escapeHtml(listing.image)}" alt="">` : '<span class="listing-choice-placeholder" aria-hidden="true">⌂</span>'}
                <span>${escapeHtml(listing.name)}</span>
              </button>`).join("")
            : '<div class="small muted">No eligible listings for this recipient.</div>';
        }
      })
      .catch(() => {});

    const listingInput = document.getElementById("message-listing-search");
    const listingIdInput = document.getElementById("message-listing-id");
    const listingOptions = document.getElementById("listing-options");
    const preview = document.querySelector("[data-listing-choice-preview]");
    if (listingInput) listingInput.value = "";
    if (listingIdInput) listingIdInput.value = "";
    if (!selected) {
      if (listingOptions) listingOptions.replaceChildren();
      if (preview) preview.innerHTML = "";
    } else {
      const eligible = state.listings.filter((listing) => {
        if (listing.status !== "active") return false;
        if (listing.ownerId === selected.id) return true;
        if (listing.ownerId !== state.currentUserId) return false;
        return state.requests.some((request) =>
          request.listingId === listing.id && request.borrowerId === selected.id
        ) || state.bookings.some((booking) =>
          booking.listingId === listing.id && booking.borrowerId === selected.id
        ) || (state.messages || []).some((message) =>
          message.listingId === listing.id &&
          ((message.senderId === state.currentUserId && message.recipientId === selected.id) ||
           (message.senderId === selected.id && message.recipientId === state.currentUserId))
        );
      });
      if (listingOptions) {
        listingOptions.innerHTML = eligible.map((listing) =>
          `<option value="${escapeHtml(listing.name)}" data-listing-id="${escapeHtml(listing.id)}">${escapeHtml(listing.name)}</option>`
        ).join("");
      }
      if (preview) {
        preview.innerHTML = eligible.length
          ? eligible.map((listing) => {
              const photo = listing.coverPhoto || listing.images?.[0] || listing.image;
              return `<button type="button" class="listing-choice" data-action="choose-listing" data-listing-choice="${escapeHtml(listing.id)}" data-listing-name="${escapeHtml(listing.name)}">
                ${photo ? `<img src="${escapeHtml(photo)}" alt="">` : '<span class="listing-choice-placeholder" aria-hidden="true">⌂</span>'}
                <span>${escapeHtml(listing.name)}</span>
              </button>`;
            }).join("")
          : '<div class="small muted">No eligible listings for this recipient.</div>';
      }
    }
  } else if (target.matches("#message-listing-search")) {
    const query = target.value.trim().toLowerCase();
    const listingIdInput = document.getElementById("message-listing-id");
    const options = [...document.querySelectorAll('[data-listing-choice]')];
    const selected = options.map((button) => ({
      id: button.dataset.listingChoice,
      name: button.dataset.listingName
    })).find((listing) => listing.name.toLowerCase() === query);
    const stateListing = state.listings.find((listing) => listing.name.toLowerCase() === query &&
      options.some((option) => option.dataset.listingChoice === listing.id));
    if (listingIdInput) listingIdInput.value = selected?.id || stateListing?.id || "";
  } else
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
  const offline = !navigator.onLine || isOfflineChecklistEnabled();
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
    ? `Offline · ${pending} checklist change${pending === 1 ? "" : "s"} saved locally`
    : "Offline · checklist changes will be saved locally";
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
      submitForm(form, event.submitter);
    });
    app.addEventListener("change", handleChange);
    app.addEventListener("input", handleInput);
    window.addEventListener("offline", () => {
      updateConnectivityStatus();
      showToast("You are offline. Checklist changes will be saved locally.");
    });
    window.addEventListener("online", () => {
      updateConnectivityStatus();
      showToast("You are back online. Checklist changes remain saved in this browser.");
      syncOfflineQueue(false).then((result) => {
        if (result.synced) showToast(`${result.synced} offline change${result.synced === 1 ? "" : "s"} synchronized.`);
        if (result.failed) showToast(`${result.failed} offline change${result.failed === 1 ? "" : "s"} failed validation and remain queued.`);
        render();
      });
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
        showToast("BorrowIT data was removed in another tab. Reload to continue.");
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
    window.setInterval(async () => {
      if (!state.currentUserId) return;
      try {
        const response = await fetch("/api/state", { credentials: "same-origin", cache: "no-store" });
        if (!response.ok) return;
        const latest = await response.json();
        const localUser = state.users.find((item) => item.id === state.currentUserId);
        const latestUser = latest.users?.find((item) => item.id === state.currentUserId);
        if (localUser && latestUser) {
          const changed = localUser.verification !== latestUser.verification;
          Object.assign(localUser, latestUser);
          if (changed) {
            render();
            showToast("Identity demo review completed.");
          }
        }
      } catch (_) {}
    }, 15000);
  } catch (error) {
    app.innerHTML = `<main class="main"><div class="notice warn"><b>BorrowIT could not start.</b><br>${escapeHtml(error.message)}<br>Try running a local HTTP server and reload.</div></main>`;
    console.error("BorrowIT initialization failed:", error);
  }
}

initialize();
