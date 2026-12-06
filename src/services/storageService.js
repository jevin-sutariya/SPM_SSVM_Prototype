import { createDemoData } from "../data/demoData.js";
import { SESSION_KEY, STORE_KEY } from "../utils/constants.js";
import { hashPassword } from "./authService.js";
import { DEPOSIT_VALUE_THRESHOLD, DEFAULT_DEPOSIT_RATIO } from "../utils/constants.js";

function isValidState(state) {
  return state && ["users", "listings", "requests", "bookings", "transactions", "disputes"]
    .every((key) => Array.isArray(state[key]));
}

export async function loadState() {
  let state;
  let warning = "";
  try {
    const response = await fetch("/api/state", { credentials: "same-origin", cache: "no-store" });
    if (response.ok) {
      state = await response.json();
      if (!isValidState(state)) throw new Error("The shared BorrowIT database returned incomplete data.");
      state.schemaVersion = 2;
      return { state, warning: "" };
    }
  } catch (error) {
    warning = `Shared server unavailable; using local device fallback. ${error.message}`;
  }
  const stored = localStorage.getItem(STORE_KEY);

  if (!stored) {
    state = createDemoData();
  } else {
    try {
      state = JSON.parse(stored);
      if (!isValidState(state)) throw new Error("Saved BorrowIT data is incomplete.");
    } catch (error) {
      state = createDemoData();
      warning = `Saved BorrowIT data could not be read. Fresh local data was created. ${error.message}`;
    }
  }

  state.schemaVersion = 2;
  state.requests ||= [];
  state.bookings ||= [];
  state.transactions ||= [];
  state.disputes ||= [];

  const tabUserId = sessionStorage.getItem(SESSION_KEY);
  const legacyUserId = state.currentUserId;
  state.currentUserId = state.users.some((user) => user.id === tabUserId)
    ? tabUserId
    : state.users.some((user) => user.id === legacyUserId) ? legacyUserId : null;
  if (state.currentUserId) sessionStorage.setItem(SESSION_KEY, state.currentUserId);
  else sessionStorage.removeItem(SESSION_KEY);

  const manush = state.users.find((user) => user.email?.toLowerCase() === "manush@borrowit.demo");
  let migratedAssignments = false;
  let migratedModes = false;
  let migratedDeposits = false;
  state.listings.forEach((listing) => {
    if (listing.mode === "both") {
      listing.mode = "rent";
      migratedModes = true;
    }
    if (Number(listing.value || 0) > DEPOSIT_VALUE_THRESHOLD && Number(listing.deposit || 0) <= 0) {
      listing.deposit = Math.round(Number(listing.value) * DEFAULT_DEPOSIT_RATIO * 100) / 100;
      migratedDeposits = true;
    }
  });
  if (manush) {
    const manushListings = new Set(
      state.listings.filter((listing) => ["graphing calculator", "4k projector"].includes(listing.name?.trim().toLowerCase()))
        .map((listing) => listing.id)
    );
    state.listings.forEach((listing) => {
      if (manushListings.has(listing.id) && listing.ownerId !== manush.id) {
        listing.ownerId = manush.id;
        migratedAssignments = true;
      }
    });
    state.requests.forEach((request) => {
      if (manushListings.has(request.listingId) && request.status === "pending" && request.ownerId !== manush.id) {
        request.ownerId = manush.id;
        migratedAssignments = true;
      }
    });
  }

  let migratedCredentials = false;
  for (const user of state.users) {
    if (typeof user.password === "string") {
      const password = user.password;
      const credentials = await hashPassword(password);
      Object.assign(user, credentials);
      if (password !== "BorrowIT1") user.passwordChanged = true;
      delete user.password;
      migratedCredentials = true;
    }
  }
  if (migratedCredentials || migratedAssignments || migratedModes || migratedDeposits || !stored || state.currentUserId !== legacyUserId) saveState(state);

  return { state, warning };
}

export function saveState(state) {
  if (state.currentUserId) sessionStorage.setItem(SESSION_KEY, state.currentUserId);
  else sessionStorage.removeItem(SESSION_KEY);
  const sharedState = { ...state };
  delete sharedState.currentUserId;
  sharedState.users = state.users.map(({ password, ...user }) => user);
  sharedState.identitySubmissions = (state.identitySubmissions || []).map((row) => ({
    ...row,
    documentFront: "",
    documentBack: "",
    facePhoto: ""
  }));
  sharedState.paymentMethods = (state.paymentMethods || []).map((row) => {
    const { providerToken, cardNumber, cvv, ...safe } = row;
    return safe;
  });
  localStorage.setItem(STORE_KEY, JSON.stringify(sharedState));
  if (!navigator.onLine || sessionStorage.getItem("borrowit-v11:offline-checklists") === "true") return;
  fetch("/api/state", {
    method: "PUT",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(sharedState)
  }).catch(() => {});
}

export function setTabUser(userId) {
  if (userId) sessionStorage.setItem(SESSION_KEY, userId);
  else sessionStorage.removeItem(SESSION_KEY);
}

export function parseExternalState(serialized) {
  const state = JSON.parse(serialized);
  if (!isValidState(state)) throw new Error("Updated BorrowIT data is incomplete.");
  return state;
}
