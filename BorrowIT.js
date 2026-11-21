(() => {
  "use strict";

  const STORE_KEY = "borrowit-v11";
  const SESSION_KEY = `${STORE_KEY}:user`;
  const DAY_MS = 24 * 60 * 60 * 1000;
  const LATE_FEE_PER_24_HOURS = 5;
  const categories = ["Electronics", "Tools", "Student essentials", "Other"];
  const disputeKinds = ["Item damaged", "Missing accessories", "Item condition disagreement at pickup", "Item not returned", "Other"];
  const checklistLabels = ["Item and accessories are present", "No new visible damage", "All listed accessories are included", "Photos accurately show the item's condition"];
  const today = new Date();
  const dateString = (date) => {
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  };
  const futureDate = (days) => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return dateString(date);
  };
  const makeId = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const money = (amount) => `$${Number(amount || 0).toFixed(2)}`;
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const isVerified = (user) => Boolean(user && user.verification === "verified");
  const dayCount = (start, end) => Math.max(1, Math.ceil((Date.parse(`${end}T00:00:00`) - Date.parse(`${start}T00:00:00`)) / 86400000));
  const overlaps = (aStart, aEnd, bStart, bEnd) => aStart < bEnd && bStart < aEnd;
  const randomCode = () => String(Math.floor(100000 + Math.random() * 900000));

  function seedData() {
    const ownerId = "user-maya";
    const ownerTwoId = "user-david";
    const borrowerId = "user-sam";
    return {
      users: [
        { id: ownerId, name: "Maya Chen", email: "owner@borrowit.demo", password: "BorrowIT1", verification: "verified", verificationMethod: "automatic", createdAt: new Date().toISOString() },
        { id: ownerTwoId, name: "David Roy", email: "david@borrowit.demo", password: "BorrowIT1", verification: "verified", verificationMethod: "automatic", createdAt: new Date().toISOString() },
        { id: borrowerId, name: "Sam Lee", email: "borrower@borrowit.demo", password: "BorrowIT1", verification: "verified", verificationMethod: "automatic", createdAt: new Date().toISOString() }
      ],
      listings: [
        { id: "listing-camera", ownerId, name: "DSLR Camera", description: "Canon EOS 250D with a lens, battery and carrying case. Great for student projects and weekend photography.", keywords: "camera canon photography", category: "Electronics", value: 900, mode: "rent", price: 14, deposit: 100, availability: "Weekdays and weekends", pickup: "Hall Building, campus", image: "", status: "active", createdAt: new Date(Date.now() - 86400000 * 4).toISOString() },
        { id: "listing-drill", ownerId, name: "Cordless Drill", description: "DeWalt 20V drill with battery and charger. Please return with all included accessories.", keywords: "drill tool repair", category: "Tools", value: 120, mode: "borrow", price: 0, deposit: 20, availability: "By arrangement", pickup: "SGW campus", image: "", status: "active", createdAt: new Date(Date.now() - 86400000 * 2).toISOString() },
        { id: "listing-projector", ownerTwoId, name: "4K Projector", description: "Portable Epson projector with remote, power cable and HDMI cable.", keywords: "projector video presentation", category: "Electronics", value: 600, mode: "both", price: 12, deposit: 80, availability: "Evenings after 5pm", pickup: "Library entrance", image: "", status: "active", createdAt: new Date().toISOString() },
        { id: "listing-calculator", ownerTwoId, name: "Graphing Calculator", description: "TI-84 Plus in good condition. Useful for exams and coursework.", keywords: "calculator math study", category: "Student essentials", value: 150, mode: "rent", price: 3, deposit: 0, availability: "By arrangement", pickup: "EV Building", image: "", status: "active", createdAt: new Date(Date.now() - 86400000).toISOString() }
      ],
      requests: [],
      bookings: [],
      transactions: [],
      disputes: []
    };
  }

  let state;
  let storageWarning = "";
  try {
    const stored = localStorage.getItem(STORE_KEY);
    state = stored ? JSON.parse(stored) : seedData();
    if (!state || !Array.isArray(state.users) || !Array.isArray(state.listings) || !Array.isArray(state.requests) || !Array.isArray(state.bookings) || !Array.isArray(state.transactions) || !Array.isArray(state.disputes)) {
      throw new Error("The saved demo data is incomplete.");
    }
  } catch (error) {
    state = seedData();
    storageWarning = `Saved demo data could not be read and was reset: ${error.message}`;
  }

  let tabUserId = null;
  try {
    tabUserId = sessionStorage.getItem(SESSION_KEY);
  } catch (error) {
    storageWarning = `${storageWarning ? `${storageWarning} ` : ""}Session state could not be read: ${error.message}`;
  }
  const legacyUserId = state.currentUserId;
  state.currentUserId = state.users.some((user) => user.id === tabUserId)
    ? tabUserId
    : state.users.some((user) => user.id === legacyUserId) ? legacyUserId : null;
  if (tabUserId && !state.currentUserId) {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch (error) {
      storageWarning = `${storageWarning ? `${storageWarning} ` : ""}Invalid session state could not be cleared: ${error.message}`;
    }
  }
  if (state.currentUserId && !tabUserId) {
    try {
      sessionStorage.setItem(SESSION_KEY, state.currentUserId);
    } catch (error) {
      storageWarning = `${storageWarning ? `${storageWarning} ` : ""}Session state could not be saved: ${error.message}`;
    }
  }
  let sampleAssignmentsUpdated = false;
  const secondOwner = state.users.find((user) => user.email.toLowerCase() === "david@borrowit.demo");
  if (secondOwner) {
    const secondOwnerListingIds = new Set(
      state.listings.filter((listing) => ["graphing calculator", "4k projector"].includes(listing.name.trim().toLowerCase())).map((listing) => listing.id)
    );
    state.listings.forEach((listing) => {
      if (secondOwnerListingIds.has(listing.id) && listing.ownerId !== secondOwner.id) {
        listing.ownerId = secondOwner.id;
        sampleAssignmentsUpdated = true;
      }
    });
    state.requests.forEach((request) => {
      if (secondOwnerListingIds.has(request.listingId) && request.status === "pending" && request.ownerId !== secondOwner.id) {
        request.ownerId = secondOwner.id;
        sampleAssignmentsUpdated = true;
      }
    });
  }

  const ui = { route: state.currentUserId ? "browse" : "auth", authMode: "login", query: "", category: "All categories", mode: "all", selectedListingId: null, editListingId: null, selectedBookingId: null, selectedReceiptId: null, sort: "newest" };
  const app = document.getElementById("app");
  let toastTimer;

  function save() {
    try {
      if (state.currentUserId) sessionStorage.setItem(SESSION_KEY, state.currentUserId);
      else sessionStorage.removeItem(SESSION_KEY);
    } catch (error) {
      showToast(`Could not save this tab's sign-in state: ${error.message}`);
    }
    try {
      const sharedData = { ...state };
      delete sharedData.currentUserId;
      localStorage.setItem(STORE_KEY, JSON.stringify(sharedData));
    } catch (error) {
      showToast(`Could not save shared demo data: ${error.message}`);
    }
  }
  if (sampleAssignmentsUpdated) save();
  function userById(id) { return state.users.find((user) => user.id === id); }
  function currentUser() { return userById(state.currentUserId); }
  function listingById(id) { return state.listings.find((listing) => listing.id === id); }
  function bookingById(id) { return state.bookings.find((booking) => booking.id === id); }
  function transactionById(id) { return state.transactions.find((transaction) => transaction.id === id); }
  function currentRole(booking) { return booking.ownerId === state.currentUserId ? "owner" : "borrower"; }
  function modeLabel(mode) { return mode === "borrow" ? "Free lending" : mode === "rent" ? "For rent" : "Borrow or rent"; }
  function listingPrice(listing, requestedMode) {
    const rent = listing.mode === "rent" || listing.mode === "both";
    return requestedMode === "rent" && rent ? Number(listing.price) : 0;
  }
  function serviceFee(fee) { return fee > 0 ? Math.max(1, Math.round(fee * 0.1 * 100) / 100) : 0; }
  function currentListingForBooking(booking) {
    return listingById(booking.listingId) || booking.listingSnapshot;
  }
  function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
  }
  function navigate(route, options = {}) {
    if (!currentUser() && route !== "auth" && route !== "forgot") {
      ui.route = "auth";
    } else {
      ui.route = route;
    }
    if (options.listingId) ui.selectedListingId = options.listingId;
    if (options.bookingId) ui.selectedBookingId = options.bookingId;
    if (options.receiptId) ui.selectedReceiptId = options.receiptId;
    render();
    window.scrollTo(0, 0);
  }
  function navButton(route, label, extraClass = "") {
    const active = ui.route === route || (route === "listings" && ui.route === "add-listing") ||
      (route === "owner" && ["listings", "add-listing", "requests", "transactions"].includes(ui.route));
    return `<button type="button" class="${active ? "active" : ""} ${extraClass}" data-action="navigate" data-route="${route}">${label}</button>`;
  }
  function shell(content) {
    const user = currentUser();
    const name = user ? escapeHtml(user.name) : "Guest";
    const verify = user && isVerified(user) ? '<span class="badge">✓ Verified</span>' : "";
    return `<header class="topbar"><div class="topbar-inner">
      <div><div class="brand">BorrowIT</div><div class="tagline">Trusted sharing on campus · Montréal</div></div>
      <div class="topbar-actions"><span class="account-label">${name} ${verify}</span>${user ? '<button class="btn ghost" type="button" data-action="logout">Log out</button>' : ""}</div>
    </div></header>
    ${user ? `<nav class="nav" aria-label="Main navigation">
      ${navButton("browse", "Browse")}${navButton("bookings", "Bookings")}${navButton("listings", "My Listings", "nav-owner-link")}
      ${navButton("requests", "Requests", "nav-owner-link")}${navButton("transactions", "Transactions", "nav-owner-link")}${navButton("owner", "Owner", "nav-owner-hub")}${navButton("profile", "Profile")}
    </nav>` : ""}
    <main class="main">${storageWarning ? `<div class="notice warn">${escapeHtml(storageWarning)}</div>` : ""}${content}</main>
    <div class="footer-note">BorrowIT demo only. Identity checks and payments are simulated; no government ID or real money is processed.</div>`;
  }
  function demoAccountDetails() {
    return [
      { label: "Owner", email: "owner@borrowit.demo" },
      { label: "Borrower", email: "borrower@borrowit.demo" },
      { label: "Second owner", email: "david@borrowit.demo" }
    ].map(({ label, email }) => {
      const account = state.users.find((user) => user.email.toLowerCase() === email);
      return account ? `${label}: ${escapeHtml(account.email)} / ${escapeHtml(account.password)}` : "";
    }).filter(Boolean).join("<br>");
  }
  function render() {
    const routes = {
      auth: renderAuth,
      forgot: renderForgot,
      browse: renderBrowse,
      detail: renderDetail,
      bookings: renderBookings,
      booking: renderBooking,
      listings: renderListings,
      "add-listing": renderListingForm,
      requests: renderRequests,
      transactions: renderTransactions,
      receipt: renderReceipt,
      profile: renderProfile,
      owner: renderOwnerHub,
      verify: renderVerify,
      disputes: renderDisputes,
      support: renderSupport
    };
    const renderer = routes[ui.route] || renderBrowse;
    app.innerHTML = shell(renderer());
    if (ui.route === "detail") updateRequestEstimate();
    if (ui.route === "booking") updateCountdown();
  }

  function renderAuth() {
    if (ui.authMode === "register") return `<section class="card" style="max-width:520px;margin:20px auto">
      <h1>Create your BorrowIT account</h1><p class="muted">Join the campus borrowing community. Verification can be completed in your profile.</p>
      <form data-form="register">
        <div class="field"><label for="reg-name">Full name</label><input id="reg-name" name="name" autocomplete="name" required maxlength="80"></div>
        <div class="field"><label for="reg-email">University or personal email</label><input id="reg-email" name="email" type="email" autocomplete="email" required></div>
        <div class="field"><label for="reg-password">Password</label><input id="reg-password" name="password" type="password" autocomplete="new-password" minlength="8" required><small>At least 8 characters, including a letter and a number.</small></div>
        <div class="error-text" data-error></div><div class="actions"><button class="btn teal">Create account</button><button type="button" class="btn ghost" data-action="auth-mode" data-mode="login">I already have an account</button></div>
      </form><div class="notice">New accounts start unverified. Complete simulated verification before listing, requesting or messaging.</div>
    </section>`;
    return `<section class="card" style="max-width:620px;margin:20px auto">
      <h1>Welcome to BorrowIT</h1><p class="muted">Borrow what you need, lend what you don't. Sign in or use a demo account below.</p>
      <form data-form="login">
        <div class="field"><label for="login-email">Email</label><input id="login-email" name="email" type="email" autocomplete="username" required></div>
        <div class="field"><label for="login-password">Password</label><input id="login-password" name="password" type="password" autocomplete="current-password" required></div>
        <div class="error-text" data-error></div><div class="actions"><button class="btn teal">Log in</button><button type="button" class="btn ghost" data-action="forgot">Forgot password?</button></div>
      </form>
      <div class="notice" id="demo-account-info"><b>Demo accounts</b><br>${demoAccountDetails()}</div>
      <div class="actions"><button type="button" class="btn primary" data-action="demo-login" data-email="owner@borrowit.demo">Continue as owner</button><button type="button" class="btn ghost" data-action="auth-mode" data-mode="register">Create account</button></div>
    </section>`;
  }
  function renderForgot() {
    return `<section class="card" style="max-width:520px;margin:20px auto"><h1>Reset your password</h1>
      <p class="muted">Enter the email for your demo account and choose a new password. No email will be sent.</p>
      <form data-form="reset-password"><div class="field"><label>Email</label><input name="email" type="email" required></div>
      <div class="field"><label>New password</label><input name="password" type="password" minlength="8" required></div>
      <div class="error-text" data-error></div><div class="actions"><button class="btn teal">Reset password</button><button type="button" class="btn ghost" data-action="navigate" data-route="auth">Back to login</button></div></form></section>`;
  }
  function activeListings() { return state.listings.filter((listing) => listing.status === "active" && listing.ownerId !== state.currentUserId); }
  function listingAvailability(listing) {
    const today = dateString(new Date());
    const reservations = state.bookings
      .filter((booking) => booking.listingId === listing.id && ["approved", "active", "returning", "disputed"].includes(booking.status) && booking.returnDate >= today)
      .sort((a, b) => a.pickupDate.localeCompare(b.pickupDate));
    if (!reservations.length) return null;
    const first = reservations[0];
    let availableDate = first.returnDate;
    for (const next of reservations.slice(1)) {
      if (next.pickupDate > availableDate) break;
      if (next.returnDate > availableDate) availableDate = next.returnDate;
    }
    return {
      status: first.status === "active" || first.status === "returning" ? "On loan" : "Reserved",
      pickupDate: first.pickupDate,
      availableDate
    };
  }
  function displayDate(date) {
    return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }
  function listingCard(listing) {
    const owner = userById(listing.ownerId);
    const availability = listingAvailability(listing);
    const price = listing.mode === "borrow" ? "Free to borrow" : `${money(listing.price)} / day`;
    return `<article class="card item-card">
      ${listing.image ? `<img class="item-image" src="${escapeHtml(listing.image)}" alt="${escapeHtml(listing.name)}">` : `<div class="item-image" aria-hidden="true">⌂</div>`}
      <div class="item-content"><div class="item-title-row"><div class="item-title">${escapeHtml(listing.name)}</div><div class="price">${price}</div></div>
      <div class="meta-row"><span>${escapeHtml(listing.category)}</span><span>${escapeHtml(listing.pickup || "Campus pickup")}</span></div>
      <div class="small">${escapeHtml(listing.description)}</div>
      <div class="meta-row"><span>${modeLabel(listing.mode)}</span><span>${listing.deposit ? `Refundable deposit: ${money(listing.deposit)}` : "No deposit"}</span></div>
      <div class="meta-row">${owner && isVerified(owner) ? '<span class="badge">✓ Verified owner</span>' : ""}<span>Value: ${money(listing.value)}</span></div>
      ${availability ? `<div class="notice warn">${availability.status} ${displayDate(availability.pickupDate)}–${displayDate(availability.availableDate)} · Available from ${displayDate(availability.availableDate)}</div>` : `<div class="notice good">Available now · ${escapeHtml(listing.availability || "By arrangement")}</div>`}
      <div class="actions"><button class="btn teal" type="button" data-action="open-listing" data-id="${escapeHtml(listing.id)}">View details</button></div></div></article>`;
  }
  function renderBrowse() {
    const options = ["All categories", ...categories].map((category) => `<option ${ui.category === category ? "selected" : ""}>${escapeHtml(category)}</option>`).join("");
    return `<h1>Browse campus listings</h1><p class="muted">Search by item, description, owner or keyword. Choose borrow, rent, or both.</p>
      <div class="toolbar"><input class="search-input" type="search" data-search placeholder="Search items…" value="${escapeHtml(ui.query)}" aria-label="Search listings">
      <select class="search-input" data-filter="category" aria-label="Filter by category">${options}</select>
      <div class="filters"><button class="chip ${ui.mode === "all" ? "active" : ""}" data-action="mode-filter" data-mode="all">All</button><button class="chip ${ui.mode === "borrow" ? "active" : ""}" data-action="mode-filter" data-mode="borrow">Free Lending</button><button class="chip ${ui.mode === "rent" ? "active" : ""}" data-action="mode-filter" data-mode="rent">For Rent</button></div></div>
      <div id="listing-results" class="grid">${renderListingCards()}</div>`;
  }
  function renderListingCards() {
    const query = ui.query.trim().toLowerCase();
    const rows = activeListings().filter((listing) => {
      const owner = userById(listing.ownerId);
      const haystack = [listing.name, listing.description, listing.keywords, listing.category, owner && owner.name].join(" ").toLowerCase();
      const matchesMode = ui.mode === "all" || (ui.mode === "borrow" ? listing.mode === "borrow" || listing.mode === "both" : listing.mode === "rent" || listing.mode === "both");
      return matchesMode && (ui.category === "All categories" || listing.category === ui.category) && (!query || haystack.includes(query));
    });
    return rows.length ? rows.map(listingCard).join("") : '<div class="empty" style="grid-column:1/-1">No listings match those filters yet. Try another category or search term.</div>';
  }
  function renderDetail() {
    const listing = listingById(ui.selectedListingId);
    if (!listing || listing.status !== "active") return '<div class="empty">This listing is no longer available.</div>';
    const owner = userById(listing.ownerId);
    const canRent = listing.mode === "rent" || listing.mode === "both";
    return `<button class="btn ghost" type="button" data-action="navigate" data-route="browse">← Back to browse</button>
      <section class="card" style="margin-top:12px">${listing.image ? `<img class="item-image" src="${escapeHtml(listing.image)}" alt="${escapeHtml(listing.name)}">` : ""}
      <h1 style="margin-top:15px">${escapeHtml(listing.name)}</h1><div class="meta-row"><span>${escapeHtml(listing.category)}</span><span>${owner && isVerified(owner) ? '<span class="badge">✓ Verified owner</span>' : "Owner not verified"}</span><span>Declared value: ${money(listing.value)}</span></div>
      <p style="white-space:pre-line">${escapeHtml(listing.description)}</p><p><b>Availability:</b> ${escapeHtml(listing.availability)}<br><b>Pickup:</b> ${escapeHtml(listing.pickup)}</p>
      <div class="summary"><div class="summary-row"><span>Borrowing mode</span><strong>${modeLabel(listing.mode)}</strong></div><div class="summary-row"><span>Daily rental charge</span><strong>${canRent ? `${money(listing.price)} / day` : "Free"}</strong></div><div class="summary-row"><span>Refundable deposit</span><strong class="held">${listing.deposit ? money(listing.deposit) + " (held)" : "None"}</strong></div></div>
      ${availability ? `<div class="notice warn">${availability.status} ${displayDate(availability.pickupDate)}–${displayDate(availability.availableDate)} · Available from ${displayDate(availability.availableDate)}</div>` : `<div class="notice good">Available now · ${escapeHtml(listing.availability || "By arrangement")}</div>`}
      ${owner ? `<p class="small muted">Listed by ${escapeHtml(owner.name)}${isVerified(owner) ? " · identity verified" : ""}</p>` : ""}
      ${listing.ownerId === state.currentUserId ? '<div class="notice">This is your listing. Manage it in My Listings.</div>' : `<form data-form="request-booking" data-id="${escapeHtml(listing.id)}">
      <div class="two-col"><div class="field"><label for="pickup-date">Pickup date</label><input id="pickup-date" type="date" name="pickupDate" min="${futureDate(0)}" value="${futureDate(1)}" required></div>
      <div class="field"><label for="return-date">Return date</label><input id="return-date" type="date" name="returnDate" min="${futureDate(1)}" value="${futureDate(3)}" required></div></div>
      ${canRent ? `<div class="field"><label for="request-mode">Request type</label><select name="requestMode" id="request-mode"><option value="rent">Rent · ${money(listing.price)} per day</option>${listing.mode === "both" ? '<option value="borrow">Free borrowing</option>' : ""}</select></div>` : `<input type="hidden" name="requestMode" value="borrow">`}
      <div id="request-estimate" class="summary" aria-live="polite"></div>
      <div class="error-text" data-error></div><button class="btn primary">Send booking request</button></form>
      <div class="notice">Verified users only may request, list, or message. This prototype does not provide real-time messaging. Deposits are simulated holds; no real payment is made.</div>`}
      </section>`;
  }
  function renderBookings() {
    const rows = state.bookings.filter((booking) => booking.borrowerId === state.currentUserId || booking.ownerId === state.currentUserId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const requests = state.requests.filter((request) => request.borrowerId === state.currentUserId && !request.bookingId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (!rows.length && !requests.length) return `<h1>My bookings</h1><div class="empty">No bookings or open requests yet. Browse a listing and send a request to begin.</div>`;
    return `<h1>My bookings</h1><p class="muted">Your borrower and owner reservations in one place.</p>
      ${requests.length ? `<h2 style="margin-top:20px">Booking requests</h2><div class="grid">${requests.map((request) => {
        const listing = listingById(request.listingId) || request.listingSnapshot;
        return `<article class="card"><div class="item-title-row"><h3>${escapeHtml(listing.name)}</h3><span class="status ${request.status}">${escapeHtml(request.status)}</span></div>
          <p class="small muted">${escapeHtml(request.pickupDate)} → ${escapeHtml(request.returnDate)} · ${request.days} day${request.days === 1 ? "" : "s"}</p>
          <p class="small">Rental ${money(request.rentalFee)} · service ${money(request.serviceFee)} · deposit ${money(request.depositAmount)} (simulated hold on approval)</p>
          ${request.declineReason ? `<p class="small muted">${escapeHtml(request.declineReason)}</p>` : ""}</article>`;
      }).join("")}</div>` : ""}
      ${rows.length ? `<h2 style="margin-top:20px">Bookings</h2><div class="grid">${rows.map((booking) => {
      const listing = currentListingForBooking(booking);
      const role = currentRole(booking);
      const bookingAvailability = listingAvailability(listing);
      const actionLabel = booking.status === "active" ? "Return item" : booking.status === "returning" ? "Continue return" : booking.status === "approved" ? "Continue pickup" : "View booking";
      const action = booking.status === "active" ? "start-return" : "open-booking";
      return `<article class="card"><div class="item-title-row"><h3>${escapeHtml(listing.name)}</h3><span class="status ${booking.status}">${escapeHtml(booking.status)}</span></div>
        <p class="small muted">${role === "owner" ? `Borrower: ${escapeHtml(userById(booking.borrowerId)?.name || "Campus member")}` : `Owner: ${escapeHtml(userById(booking.ownerId)?.name || "Campus member")}`} · ${escapeHtml(booking.pickupDate)} → ${escapeHtml(booking.returnDate)}</p>
        <p class="small">Item status: ${booking.status === "approved" ? "Reserved" : booking.status === "active" || booking.status === "returning" ? "On loan" : booking.status === "done" ? "Returned" : escapeHtml(booking.status)}</p>
        ${bookingAvailability ? `<p class="small">Next available: ${displayDate(bookingAvailability.availableDate)}</p>` : ""}
        <p class="small">Rental ${money(booking.rentalFee)} · deposit ${money(booking.depositAmount)} (${escapeHtml(booking.depositStatus)})</p>
        <button class="btn teal" data-action="${action}" data-id="${escapeHtml(booking.id)}">${actionLabel}</button></article>`;
    }).join("")}</div>` : ""}`;
  }
  function updateRequestEstimate() {
    const form = app.querySelector('form[data-form="request-booking"]');
    const target = document.getElementById("request-estimate");
    const listing = form && listingById(form.dataset.id);
    if (!form || !target || !listing) return;
    const pickup = form.elements.pickupDate.value;
    const returned = form.elements.returnDate.value;
    const requestedMode = form.elements.requestMode.value;
    if (!pickup || !returned || returned <= pickup) {
      target.innerHTML = '<div class="summary-row"><span>Choose a return date after pickup to see your total.</span></div>';
      return;
    }
    const days = dayCount(pickup, returned);
    const rental = listingPrice(listing, requestedMode) * days;
    const fee = serviceFee(rental);
    target.innerHTML = `<div class="summary-row"><span>Rental (${days} day${days === 1 ? "" : "s"})</span><strong>${money(rental)}</strong></div>
      <div class="summary-row"><span>Service fee (simulated)</span><strong>${money(fee)}</strong></div>
      <div class="summary-row"><span>Refundable deposit (held on approval)</span><strong class="held">${listing.deposit ? money(listing.deposit) : "None"}</strong></div>
      <div class="summary-row total"><span>Simulated charge total</span><strong>${money(rental + fee)}</strong></div>`;
  }
  function phaseCodes(booking, phase, role) {
    const phaseName = phase === "pickup" ? "Pickup" : "Return";
    const exchange = booking[`${phase}Exchange`];
    if (!booking[`${phase}Codes`]) return `<div class="notice">The ${phaseName.toLowerCase()} code exchange has not started yet.</div>`;
    const ownCode = booking[`${phase}Codes`][role];
    const otherRole = role === "owner" ? "borrower" : "owner";
    const done = exchange[role];
    const both = exchange.owner && exchange.borrower;
    return `<div class="card"><h3>${phaseName} code exchange</h3><div class="notice">Show only your private code to the other person. Do not send it to the other party in advance.</div>
      <div class="codes"><div class="code-box"><div class="small">${role === "owner" ? "Your owner code" : "Your borrower code"}</div><div class="code">${escapeHtml(ownCode)}</div><div class="small">Share this code in person only.</div></div>
      <div class="code-box"><form data-form="exchange-code" data-id="${escapeHtml(booking.id)}" data-phase="${phase}"><label class="small" for="code-${phase}">Enter the ${otherRole}'s code</label>
      <input id="code-${phase}" class="code-input" name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="6-digit code" required ${done ? "disabled" : ""}>
      <button class="btn teal" style="margin-top:8px" ${done ? "disabled" : ""}>${done ? "Code confirmed ✓" : "Confirm code"}</button></form></div></div>
      <p class="small">${both ? "Both codes verified. The checklist is unlocked." : `Your confirmation: ${done ? "complete" : "waiting"} · Other party: ${exchange[otherRole] ? "complete" : "waiting"}`}</p></div>`;
  }
  function renderChecklist(booking, phase, role) {
    const unlocked = booking[`${phase}Exchange`].owner && booking[`${phase}Exchange`].borrower;
    if (!unlocked) return `<div class="notice">Complete the two-person code exchange to unlock the ${phase} checklist.</div>`;
    const rows = booking[`${phase}Checks`] || { owner: {}, borrower: {} };
    const mine = rows[role] || {};
    const allChecked = checklistLabels.every((_, index) => mine[index]);
    const confirmed = booking[`${phase}Confirmed`][role];
    const evidence = booking[`${phase}Evidence`] || [];
    return `<form class="card" data-form="complete-checklist" data-id="${escapeHtml(booking.id)}" data-phase="${phase}">
      <h3>${phase === "pickup" ? "Pickup condition checklist" : "Return condition checklist"}</h3>
      <p class="small muted">Check each statement and confirm for yourself. Both parties must complete their own checklist. Add photos of the item's condition as evidence.</p>
      ${checklistLabels.map((label, index) => `<label class="checkline"><input type="checkbox" name="check-${index}" ${mine[index] ? "checked" : ""} ${confirmed ? "disabled" : ""}><span>${escapeHtml(label)}</span></label>`).join("")}
      <div class="field"><label>${phase === "pickup" ? "Pickup condition photos" : "Return condition photos"}</label><input type="file" name="evidence" accept="image/*" multiple ${confirmed ? "disabled" : ""}><small>Photo evidence is optional; images are resized and stored on this device.</small>
      <div class="evidence-preview" data-evidence-preview>${evidence.map((photo) => `<img class="evidence" src="${escapeHtml(photo)}" alt="${phase === "pickup" ? "Pickup" : "Return"} condition evidence">`).join("")}</div></div>
      ${(phase === "return" && role === "owner") ? `<div class="field"><label>Owner's condition decision</label><select name="condition" ${confirmed ? "disabled" : ""}><option value="acceptable" ${booking.condition !== "damage" ? "selected" : ""}>Returned in acceptable condition</option><option value="damage" ${booking.condition === "damage" ? "selected" : ""}>Report damage or missing accessories</option></select></div>` : ""}
      ${phase === "return" ? `<div class="field"><label>Return notes (optional)</label><textarea name="returnNotes" maxlength="500" ${confirmed ? "disabled" : ""}>${escapeHtml(booking.returnNotes || "")}</textarea></div>` : ""}
      <div class="actions"><button class="btn teal" ${confirmed || !allChecked ? "disabled" : ""}>${confirmed ? "Checklist confirmed ✓" : "Save checklist and confirm"}</button></div>
      <div class="small muted">${booking[`${phase}Confirmed`].owner ? "Owner confirmed" : "Owner not confirmed"} · ${booking[`${phase}Confirmed`].borrower ? "Borrower confirmed" : "Borrower not confirmed"}</div>
      </form>`;
  }
  function renderBooking() {
    const booking = bookingById(ui.selectedBookingId);
    if (!booking || (booking.borrowerId !== state.currentUserId && booking.ownerId !== state.currentUserId)) return '<div class="empty">Booking not found or you do not have access.</div>';
    const listing = currentListingForBooking(booking);
    const role = currentRole(booking);
    const borrower = userById(booking.borrowerId);
    const owner = userById(booking.ownerId);
    const transaction = state.transactions.find((entry) => entry.bookingId === booking.id);
    const dispute = state.disputes.find((entry) => entry.bookingId === booking.id);
    const phase = ["active", "returning", "return-pending", "disputed", "done"].includes(booking.status) ? "return" : "pickup";
    const codes = booking[`${phase}Codes`];
    const returnPreview = booking.status === "active" ? calculateReturnSettlement(booking, new Date()) : null;
    return `<button class="btn ghost" data-action="navigate" data-route="bookings">← My bookings</button>
      <section class="card" style="margin-top:12px"><div class="item-title-row"><h1>${escapeHtml(listing.name)}</h1><span class="status ${booking.status}">${escapeHtml(booking.status)}</span></div>
      <div class="meta-row"><span>Booking ${escapeHtml(booking.id)}</span><span>${escapeHtml(booking.pickupDate)} → ${escapeHtml(booking.returnDate)}</span></div>
      <p class="small">Borrower: ${escapeHtml(borrower?.name || "Campus member")} ${isVerified(borrower) ? '<span class="badge">✓ Verified</span>' : ""}<br>Owner: ${escapeHtml(owner?.name || "Campus member")} ${isVerified(owner) ? '<span class="badge">✓ Verified</span>' : ""}</p>
      ${booking.status === "active" ? `<div class="notice good">Rental active · remaining time <span class="countdown" data-countdown="${escapeHtml(booking.returnDeadline || `${booking.returnDate}T23:59:59`)}"></span><br>Pickup confirmed ${booking.pickupAt ? new Date(booking.pickupAt).toLocaleString() : ""} · return deadline ${escapeHtml(booking.returnDate)}</div>` : ""}
      <div class="summary"><div class="summary-row"><span>Rental fee (${booking.days} booked day${booking.days === 1 ? "" : "s"})</span><strong>${money(booking.rentalFee)}</strong></div><div class="summary-row"><span>Service fee</span><strong>${money(booking.serviceFee)}</strong></div><div class="summary-row"><span>Refundable deposit</span><strong class="held">${money(booking.depositAmount)} · ${escapeHtml(booking.depositStatus)}</strong></div><div class="summary-row total"><span>Simulated charge</span><strong>${money(booking.rentalFee + booking.serviceFee)}</strong></div>
      ${booking.settlement ? `<div class="summary-row"><span>Rental refund (${booking.settlement.daysRefunded} unused day${booking.settlement.daysRefunded === 1 ? "" : "s"})</span><strong>${money(booking.settlement.rentalRefund)}</strong></div><div class="summary-row"><span>Service fee refund</span><strong>${money(booking.settlement.serviceFeeRefund)}</strong></div><div class="summary-row"><span>Late fee (${booking.settlement.latePeriods} × 24h)</span><strong>${money(booking.settlement.lateFee)}</strong></div><div class="summary-row"><span>Final simulated rental days</span><strong>${booking.settlement.daysCharged}</strong></div>` : ""}
      </div>
      ${booking.status === "active" ? `<div class="notice">Early return: minimum rental is 24 hours; unused booked days are refunded after both return checklists are confirmed. Late fee: ${money(LATE_FEE_PER_24_HOURS)} per started 24-hour period after the deadline.${returnPreview?.rentalRefund ? ` Estimated rental refund if returned now: ${money(returnPreview.rentalRefund)}.` : ""}${returnPreview?.lateFee ? ` Estimated late fee if returned now: ${money(returnPreview.lateFee)}.` : ""} The deposit is released after both return checklists unless a dispute is opened.</div>` : ""}
      ${transaction ? `<div class="notice">Payment status: <b>${escapeHtml(transaction.paymentStatus)}</b>. Deposit status: <b>${escapeHtml(transaction.depositStatus)}</b>. Simulated only; no money moved.</div>` : ""}
      ${booking.status === "approved" && !booking.pickupCodes ? `<div class="actions"><button class="btn primary" data-action="start-pickup" data-id="${escapeHtml(booking.id)}">Start pickup and reveal my code</button></div><div class="notice">After both people exchange their private pickup codes, the pickup checklist and photo evidence form unlock below.</div>` : ""}
      ${booking.status === "approved" || (booking.status === "returning" && phase === "pickup") ? `${phaseCodes(booking, "pickup", role)}${renderChecklist(booking, "pickup", role)}` : ""}
      ${booking.status === "active" && !booking.returnCodes ? `<div class="actions"><button class="btn primary" data-action="start-return" data-id="${escapeHtml(booking.id)}">Start return checklist and reveal my code</button></div><div class="notice">Both people must exchange return codes before the condition checklist and photo evidence form unlock.</div>` : ""}
      ${["active", "returning", "return-pending", "disputed", "done"].includes(booking.status) ? `${phaseCodes(booking, "return", role)}${renderChecklist(booking, "return", role)}` : ""}
      ${booking.status === "done" ? `<div class="notice good">Return checklists confirmed. ${booking.settlement?.rentalRefund || booking.settlement?.serviceFeeRefund ? `${money(booking.settlement.rentalRefund + booking.settlement.serviceFeeRefund)} for unused rental days and recalculated service fees is marked as a simulated refund. ` : ""}${booking.settlement?.lateFee ? `${money(booking.settlement.lateFee)} in late fees is marked as a simulated charge. ` : ""}Deposit ${escapeHtml(booking.depositStatus)}. No actual payment or refund occurred.</div>` : ""}
      ${booking.status === "disputed" ? `<div class="notice warn">Dispute ${dispute ? escapeHtml(dispute.status) : "open"} · deposit remains held pending review.</div>` : ""}
      ${dispute ? `<div class="card"><b>Dispute ${escapeHtml(dispute.status)}</b><p class="small">${escapeHtml(dispute.category)} — ${escapeHtml(dispute.description)}</p><button class="btn ghost" data-action="navigate" data-route="disputes">View dispute details</button></div>` : `<button class="btn ghost" style="margin-top:14px" data-action="dispute-form" data-id="${escapeHtml(booking.id)}">Open a dispute</button>`}
      </section>`;
  }
  function renderListings() {
    const mine = state.listings.filter((listing) => listing.ownerId === state.currentUserId);
    const rows = [...mine].sort((a, b) => ui.sort === "price-low" ? a.price - b.price : ui.sort === "price-high" ? b.price - a.price : b.createdAt.localeCompare(a.createdAt));
    return `<div class="item-title-row"><div><h1>My Listings</h1><p class="muted">Create and manage the items you share with campus.</p></div><button class="btn primary" data-action="new-listing">+ Create listing</button></div>
      ${!isVerified(currentUser()) ? '<div class="notice warn">Identity verification is required to publish listings. You can draft a listing, but publishing is restricted.</div>' : ""}
      <div class="toolbar"><label class="small">Sort by <select data-filter="sort"><option value="newest" ${ui.sort === "newest" ? "selected" : ""}>Date added</option><option value="price-low" ${ui.sort === "price-low" ? "selected" : ""}>Price: low to high</option><option value="price-high" ${ui.sort === "price-high" ? "selected" : ""}>Price: high to low</option></select></label><div class="filters"><button class="chip ${ui.mode === "all" ? "active" : ""}" data-action="listing-filter" data-mode="all">All modes</button><button class="chip ${ui.mode === "borrow" ? "active" : ""}" data-action="listing-filter" data-mode="borrow">Free lending</button><button class="chip ${ui.mode === "rent" ? "active" : ""}" data-action="listing-filter" data-mode="rent">For rent</button></div></div>
      <div class="grid">${rows.filter((listing) => ui.mode === "all" || (ui.mode === "borrow" ? listing.mode === "borrow" || listing.mode === "both" : listing.mode === "rent" || listing.mode === "both")).map((listing) => {
      const availability = listingAvailability(listing);
      return `<article class="card">
      <div class="item-title-row"><h3>${escapeHtml(listing.name)}</h3><span class="status ${listing.status}">${escapeHtml(listing.status)}</span></div>
      ${availability ? `<p class="small">${availability.status} ${displayDate(availability.pickupDate)}–${displayDate(availability.availableDate)} · Next available ${displayDate(availability.availableDate)}</p>` : '<p class="small muted">No active bookings · Available now</p>'}
      <div class="meta-row"><span>${modeLabel(listing.mode)}</span><span>${listing.mode === "borrow" ? "Free" : `${money(listing.price)}/day`}</span><span>Deposit ${money(listing.deposit)}</span></div>
      <p class="small muted">${escapeHtml(listing.availability)} · ${escapeHtml(listing.pickup)}</p>
      <div class="actions"><button class="btn ghost" data-action="edit-listing" data-id="${escapeHtml(listing.id)}">Edit</button><button class="btn ghost" data-action="toggle-listing" data-id="${escapeHtml(listing.id)}">${listing.status === "paused" ? "Unpause" : "Pause"}</button><button class="btn danger" data-action="delete-listing" data-id="${escapeHtml(listing.id)}">Delete</button></div></article>`;
    }).join("") || '<div class="empty" style="grid-column:1/-1">No listings in this filter. Create your first campus listing.</div>'}</div>`;
  }
  function renderListingForm() {
    const listing = ui.editListingId ? listingById(ui.editListingId) : null;
    if (listing && listing.ownerId !== state.currentUserId) return '<div class="empty">You can only edit your own listing.</div>';
    const value = (key, fallback = "") => escapeHtml(listing ? listing[key] : fallback);
    return `<button class="btn ghost" data-action="navigate" data-route="listings">← My listings</button><section class="card" style="max-width:760px;margin:12px auto">
      <h1>${listing ? "Edit listing" : "Create a listing"}</h1><p class="muted">Add accurate details so borrowers know what to expect.</p>
      <form data-form="save-listing" data-id="${listing ? escapeHtml(listing.id) : ""}">
      <div class="field"><label>Item name</label><input name="name" required maxlength="100" value="${value("name")}"></div>
      <div class="field"><label>Description</label><textarea name="description" required maxlength="1200">${value("description")}</textarea></div>
      <div class="field"><label>Photo or image upload</label><input type="file" name="image" accept="image/*"><small>Optional image preview; image is stored locally in this browser.</small>${listing?.image ? `<img class="evidence" src="${escapeHtml(listing.image)}" alt="Current listing photo">` : ""}</div>
      <div class="two-col"><div class="field"><label>Category</label><select name="category" required>${categories.map((category) => `<option ${listing?.category === category ? "selected" : ""}>${escapeHtml(category)}</option>`).join("")}</select></div>
      <div class="field"><label>Declared item value ($)</label><input type="number" name="value" min="0" step="1" required value="${value("value", "50")}"></div></div>
      <div class="two-col"><div class="field"><label>Lending mode</label><select name="mode" data-listing-mode required><option value="borrow" ${listing?.mode === "borrow" ? "selected" : ""}>Borrow (free)</option><option value="rent" ${listing?.mode === "rent" ? "selected" : ""}>Rent</option><option value="both" ${listing?.mode === "both" ? "selected" : ""}>Both borrow and rent</option></select></div>
      <div class="field"><label>Daily rental price ($)</label><input type="number" name="price" data-rental-price min="0" step="0.01" value="${value("price", "0")}" ${listing?.mode === "borrow" || !listing ? "disabled" : ""}><small data-price-help>${listing?.mode === "borrow" || !listing ? "Free borrowing has no rental charge." : "Required for rent and both modes."}</small></div></div>
      <div class="two-col"><div class="field"><label>Refundable deposit ($)</label><input type="number" name="deposit" min="0" step="0.01" required value="${value("deposit", "0")}"><small>Deposit can be required for borrowing and/or renting.</small></div>
      <div class="field"><label>Availability</label><input name="availability" required maxlength="120" value="${value("availability", "By arrangement")}"></div></div>
      <div class="field"><label>Pickup location</label><input name="pickup" required maxlength="160" value="${value("pickup", "Concordia campus")}"></div>
      <div class="error-text" data-error></div><div class="actions"><button class="btn teal">${listing ? "Save changes" : "Publish listing"}</button><button type="button" class="btn ghost" data-action="navigate" data-route="listings">Cancel</button></div>
      </form>${!isVerified(currentUser()) ? '<div class="notice warn">Your account must be verified to publish. Verify first, then return to publish this listing.</div>' : ""}</section>`;
  }
  function renderRequests() {
    const ownListings = new Set(state.listings.filter((listing) => listing.ownerId === state.currentUserId).map((listing) => listing.id));
    const rows = state.requests.filter((request) => ownListings.has(request.listingId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (!rows.length) return `<h1>Incoming Requests</h1><div class="empty">No borrowing or rental requests for your listings yet.</div>`;
    return `<h1>Incoming Requests</h1><p class="muted">Review dates, borrower verification, rental costs and deposit before deciding.</p><div class="grid">${rows.map((request) => {
      const listing = listingById(request.listingId) || request.listingSnapshot;
      const borrower = userById(request.borrowerId);
      return `<article class="card"><div class="item-title-row"><h3>${escapeHtml(listing.name)}</h3><span class="status ${request.status}">${escapeHtml(request.status)}</span></div>
        <p class="small">Borrower: ${escapeHtml(borrower?.name || "Campus member")} ${isVerified(borrower) ? '<span class="badge">✓ Verified</span>' : '<span class="badge amber">Unverified</span>'}</p>
        <div class="meta-row"><span>${escapeHtml(request.pickupDate)} → ${escapeHtml(request.returnDate)}</span><span>${request.days} day${request.days === 1 ? "" : "s"}</span><span>${escapeHtml(request.mode)}</span></div>
        <div class="summary"><div class="summary-row"><span>Rental charge</span><strong>${money(request.rentalFee)}</strong></div><div class="summary-row"><span>Service fee</span><strong>${money(request.serviceFee)}</strong></div><div class="summary-row"><span>Refundable deposit (held)</span><strong class="held">${money(request.depositAmount)}</strong></div></div>
        ${request.declineReason ? `<p class="small muted">${escapeHtml(request.declineReason)}</p>` : ""}
        ${request.status === "pending" ? `<div class="actions"><button class="btn teal" data-action="approve-request" data-id="${escapeHtml(request.id)}">Approve</button><button class="btn danger" data-action="decline-request" data-id="${escapeHtml(request.id)}">Decline</button></div>` : request.bookingId ? `<button class="btn ghost" data-action="open-booking" data-id="${escapeHtml(request.bookingId)}">Open booking workflow</button>` : ""}</article>`;
    }).join("")}</div>`;
  }
  function renderTransactions() {
    const rows = state.transactions.filter((transaction) => transaction.borrowerId === state.currentUserId || transaction.ownerId === state.currentUserId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (!rows.length) return `<h1>Transactions</h1><div class="empty">No transactions yet. An approved request will create a simulated payment record.</div>`;
    return `<h1>Transactions</h1><p class="muted">A local simulated ledger; it never charges a card or transfers money.</p><div class="grid">${rows.map((transaction) => `<article class="card">
      <div class="item-title-row"><h3>${escapeHtml(transaction.itemName)}</h3><span class="status">${escapeHtml(transaction.paymentStatus)}</span></div>
      <p class="small muted">Booking ${escapeHtml(transaction.bookingId)} · ${new Date(transaction.createdAt).toLocaleString()}</p>
      <div class="meta-row"><span>Rental ${money(transaction.finalRentalFee ?? transaction.rentalFee)}</span><span>Platform commission ${money(transaction.finalServiceFee ?? transaction.serviceFee)}</span><span>Owner payout (simulated) ${money((transaction.finalRentalFee ?? transaction.rentalFee) - (transaction.finalServiceFee ?? transaction.serviceFee))}</span><span>Rental refund ${money(transaction.rentalRefund)}</span><span>Service refund ${money(transaction.serviceFeeRefund)}</span><span>Late fee ${money(transaction.lateFee)}</span><span>Deposit ${money(transaction.depositAmount)} · ${escapeHtml(transaction.depositStatus)}</span></div>
      <button class="btn ghost" data-action="receipt" data-id="${escapeHtml(transaction.id)}">View simulated receipt</button></article>`).join("")}</div>`;
  }
  function renderReceipt() {
    const transaction = transactionById(ui.selectedReceiptId);
    if (!transaction || (transaction.borrowerId !== state.currentUserId && transaction.ownerId !== state.currentUserId)) return '<div class="empty">Receipt not found.</div>';
    return `<button class="btn ghost" data-action="navigate" data-route="transactions">← Transactions</button><section class="receipt" style="max-width:620px;margin:16px auto">
      <h1>BorrowIT simulated receipt</h1><p class="muted">No actual charge, deposit hold, or transfer has occurred.</p>
      <div class="summary"><div class="summary-row"><span>Item</span><strong>${escapeHtml(transaction.itemName)}</strong></div><div class="summary-row"><span>Booking ID</span><strong>${escapeHtml(transaction.bookingId)}</strong></div><div class="summary-row"><span>Rental dates</span><strong>${escapeHtml(transaction.pickupDate)} → ${escapeHtml(transaction.returnDate)}</strong></div><div class="summary-row"><span>Booked rental charge (simulated)</span><strong>${money(transaction.rentalFee)}</strong></div><div class="summary-row"><span>Early-return rental refund (simulated)</span><strong>${money(transaction.rentalRefund)}</strong></div><div class="summary-row"><span>Service-fee refund (simulated)</span><strong>${money(transaction.serviceFeeRefund)}</strong></div><div class="summary-row"><span>Final rental charge</span><strong>${money(transaction.finalRentalFee ?? transaction.rentalFee)}</strong></div><div class="summary-row"><span>Platform commission (simulated)</span><strong>${money(transaction.finalServiceFee ?? transaction.serviceFee)}</strong></div><div class="summary-row"><span>Late fee (simulated)</span><strong>${money(transaction.lateFee)}</strong></div><div class="summary-row"><span>Owner payout (simulated)</span><strong>${money((transaction.finalRentalFee ?? transaction.rentalFee) - (transaction.finalServiceFee ?? transaction.serviceFee))}</strong></div><div class="summary-row"><span>Refundable deposit</span><strong>${money(transaction.depositAmount)} · ${escapeHtml(transaction.depositStatus)}</strong></div><div class="summary-row"><span>Deposit refund (simulated)</span><strong>${money(transaction.depositRefund)}</strong></div><div class="summary-row total"><span>Net simulated rental charge</span><strong>${money((transaction.finalRentalFee ?? transaction.rentalFee) + (transaction.finalServiceFee ?? transaction.serviceFee) + (transaction.lateFee || 0))}</strong></div><div class="summary-row"><span>Simulated payment status</span><strong>${escapeHtml(transaction.paymentStatus)}</strong></div></div>
      <p class="small muted">Receipt date: ${new Date(transaction.createdAt).toLocaleString()}</p></section>`;
  }
  function renderProfile() {
    const user = currentUser();
    return `<h1>Profile</h1><section class="card" style="max-width:760px"><h2>${escapeHtml(user.name)}</h2><p class="muted">${escapeHtml(user.email)}</p>
      <p>Identity status: ${isVerified(user) ? '<span class="badge">✓ Verified</span>' : `<span class="badge amber">${escapeHtml(user.verification)}</span>`}</p>
      <div class="notice">Identity verification is simulated for this prototype. No government ID, selfie, or identity document is requested or processed.</div>
      <div class="actions"><button class="btn teal" data-action="navigate" data-route="verify">Manage simulated verification</button><button class="btn ghost" data-action="navigate" data-route="disputes">My disputes</button><button class="btn ghost" data-action="navigate" data-route="support">Admin/support demo</button></div>
      <p class="small muted" style="margin-top:18px">Password reset is simulated locally. Real account deletion, data export and payment methods are outside this prototype.</p>
      <button class="btn danger" data-action="logout">Log out</button></section>`;
  }
  function renderOwnerHub() {
    const listings = state.listings.filter((listing) => listing.ownerId === state.currentUserId);
    const requests = state.requests.filter((request) => request.ownerId === state.currentUserId && request.status === "pending");
    return `<h1>Owner dashboard</h1><p class="muted">Manage your listings and incoming campus requests.</p>
      <div class="grid">
      <article class="card"><h2>My Listings</h2><p class="muted">${listings.length} listing${listings.length === 1 ? "" : "s"} · ${listings.filter((listing) => listing.status === "active").length} active</p><button class="btn teal" data-action="navigate" data-route="listings">Manage listings</button></article>
      <article class="card"><h2>Incoming Requests</h2><p class="muted">${requests.length} pending request${requests.length === 1 ? "" : "s"} to review</p><button class="btn teal" data-action="navigate" data-route="requests">Review requests</button></article>
      <article class="card"><h2>Transactions</h2><p class="muted">Review simulated charges, fees, deposits and receipts.</p><button class="btn ghost" data-action="navigate" data-route="transactions">View transactions</button></article>
      </div>`;
  }
  function renderVerify() {
    const user = currentUser();
    return `<h1>Identity verification</h1><section class="card" style="max-width:700px"><p>Verification gates listing, requesting, and messaging actions. This is a simulation only; no government ID or selfie is collected.</p>
      <div class="notice">Current status: <b>${escapeHtml(user.verification)}</b>${user.verificationMethod ? ` · ${escapeHtml(user.verificationMethod)} demo` : ""}</div>
      <div class="two-col"><button class="btn teal" data-action="verify-auto">Use automatically verified demo account</button><button class="btn primary" data-action="verify-manual">Simulate manual verification (pending)</button></div>
      ${user.verification === "pending" ? `<div class="notice warn">Your simulated manual review is pending. As this is a demo, you can finalize the test verification below.</div><button class="btn teal" data-action="verify-approve">Complete demo verification</button>` : ""}
      ${isVerified(user) ? '<div class="notice good">Your profile and eligible listings display the verified badge.</div>' : ""}</section>`;
  }
  function renderDisputeForm(bookingId) {
    const booking = bookingById(bookingId);
    if (!booking || (booking.borrowerId !== state.currentUserId && booking.ownerId !== state.currentUserId)) return '<div class="empty">Booking not found.</div>';
    return `<section class="card" style="max-width:720px;margin:12px auto"><h1>Open a dispute</h1><p class="muted">Relevant booking checklist and photo evidence will be attached automatically.</p>
      <form data-form="create-dispute" data-id="${escapeHtml(booking.id)}">
      <div class="field"><label>Dispute category</label><select name="category" required>${disputeKinds.map((kind) => `<option>${escapeHtml(kind)}</option>`).join("")}</select></div>
      <div class="field"><label>Description</label><textarea name="description" maxlength="1200" required placeholder="Describe what happened and what resolution you are requesting."></textarea></div>
      <div class="field"><label>Additional photo evidence (optional)</label><input type="file" name="evidence" accept="image/*" multiple><div class="evidence-preview" data-evidence-preview></div></div>
      <div class="error-text" data-error></div><div class="actions"><button class="btn danger">Submit dispute</button><button class="btn ghost" type="button" data-action="open-booking" data-id="${escapeHtml(booking.id)}">Cancel</button></div></form></section>`;
  }
  function renderDisputes() {
    if (ui.disputeFormBookingId) return renderDisputeForm(ui.disputeFormBookingId);
    const rows = state.disputes.filter((dispute) => dispute.borrowerId === state.currentUserId || dispute.ownerId === state.currentUserId);
    if (!rows.length) return `<h1>My disputes</h1><div class="empty">No disputes. You can open one from any of your booking details.</div>`;
    return `<h1>My disputes</h1><div class="grid">${rows.map((dispute) => `<article class="card"><div class="item-title-row"><h3>${escapeHtml(dispute.itemName)}</h3><span class="status ${dispute.status === "Open" || dispute.status === "Under Review" ? "disputed" : "active"}">${escapeHtml(dispute.status)}</span></div>
      <p><b>${escapeHtml(dispute.category)}</b></p><p class="small">${escapeHtml(dispute.description)}</p><p class="small muted">Deposit remains ${escapeHtml(dispute.depositStatus)} · ${dispute.evidence.length} evidence photo(s) · checklist evidence attached</p>
      <button class="btn ghost" data-action="open-booking" data-id="${escapeHtml(dispute.bookingId)}">View booking</button></article>`).join("")}</div>`;
  }
  function renderSupport() {
    const rows = state.disputes;
    return `<h1>Admin / support demo</h1><p class="muted">Demonstration screen only; this is not a real BorrowIT support operation.</p>
      ${!rows.length ? '<div class="empty">No disputes to review. A user can open a dispute from their booking.</div>' : `<div class="grid">${rows.map((dispute) => `<article class="card"><div class="item-title-row"><h3>${escapeHtml(dispute.itemName)}</h3><span class="status ${dispute.status === "Resolved" ? "active" : "disputed"}">${escapeHtml(dispute.status)}</span></div>
      <p class="small"><b>${escapeHtml(dispute.category)}</b><br>${escapeHtml(dispute.description)}</p><p class="small muted">Borrower: ${escapeHtml(userById(dispute.borrowerId)?.name || "")} · Owner: ${escapeHtml(userById(dispute.ownerId)?.name || "")}</p>
      <p class="small">Deposit: ${money(dispute.depositAmount)} · ${escapeHtml(dispute.depositStatus)} · photos ${dispute.evidence.length}</p>
      ${dispute.evidence.map((photo) => `<img class="evidence" src="${escapeHtml(photo)}" alt="Dispute evidence">`).join("")}
      ${dispute.status !== "Resolved" ? `<div class="actions"><button class="btn ghost" data-action="dispute-review" data-id="${escapeHtml(dispute.id)}">Mark under review</button><button class="btn teal" data-action="resolve-dispute" data-id="${escapeHtml(dispute.id)}" data-outcome="release">Resolve · release deposit</button><button class="btn danger" data-action="resolve-dispute" data-id="${escapeHtml(dispute.id)}" data-outcome="withhold">Resolve · mark deposit withheld</button></div>` : `<p class="small">Resolution: ${escapeHtml(dispute.resolution)}</p>`}</article>`).join("")}</div>`}`;
  }

  function setFormError(form, message) {
    const target = form.querySelector("[data-error]");
    if (target) target.textContent = message;
    else showToast(message);
  }
  function validPassword(password) { return password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password); }
  async function imageData(file) {
    if (!file) return "";
    if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
    if (file.size > 8 * 1024 * 1024) throw new Error("Choose an image smaller than 8 MB.");
    const source = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("The image could not be read."));
      reader.readAsDataURL(file);
    });
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("The selected image could not be decoded."));
      element.src = source;
    });
    const scale = Math.min(1, 900 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.72);
  }
  async function collectImages(input, existing = []) {
    const files = [...(input?.files || [])];
    const images = [];
    for (const file of files) images.push(await imageData(file));
    return [...existing, ...images].slice(0, 5);
  }
  async function previewEvidence(input) {
    const form = input.closest("form");
    const preview = form && form.querySelector("[data-evidence-preview]");
    if (!preview) return;
    preview.innerHTML = "";
    try {
      for (const file of [...input.files].slice(0, 5)) {
        const image = document.createElement("img");
        image.className = "evidence";
        image.alt = "Selected condition photo preview";
        image.src = await imageData(file);
        preview.appendChild(image);
      }
    } catch (error) {
      setFormError(form, error.message);
    }
  }
  function calculateReturnSettlement(booking, returnedAt) {
    const returnedTime = returnedAt.getTime();
    const pickupTime = Date.parse(booking.pickupAt || `${booking.pickupDate}T00:00:00`);
    const deadline = Date.parse(booking.returnDeadline || `${booking.returnDate}T23:59:59`);
    const early = Number.isFinite(deadline) && returnedTime < deadline;
    const overdueMs = Number.isFinite(deadline) ? Math.max(0, returnedTime - deadline) : 0;
    const latePeriods = Math.ceil(overdueMs / DAY_MS);
    const elapsedMs = Number.isFinite(pickupTime) ? Math.max(0, returnedTime - pickupTime) : booking.days * DAY_MS;
    const elapsedDays = Math.max(1, Math.ceil(elapsedMs / DAY_MS));
    const daysCharged = early ? Math.min(booking.days, elapsedDays) : booking.days;
    const dailyRate = booking.days > 0 ? booking.rentalFee / booking.days : 0;
    const finalRentalFee = Math.round(dailyRate * daysCharged * 100) / 100;
    const finalServiceFee = serviceFee(finalRentalFee);
    const rentalRefund = early ? Math.max(0, Math.round((booking.rentalFee - finalRentalFee) * 100) / 100) : 0;
    const serviceFeeRefund = early ? Math.max(0, Math.round((booking.serviceFee - finalServiceFee) * 100) / 100) : 0;
    return {
      returnedAt: returnedAt.toISOString(),
      early,
      daysCharged,
      daysRefunded: Math.max(0, booking.days - daysCharged),
      finalRentalFee,
      finalServiceFee,
      rentalRefund,
      serviceFeeRefund,
      latePeriods,
      lateFee: latePeriods * LATE_FEE_PER_24_HOURS
    };
  }
  function settleCleanReturn(booking) {
    const settlement = calculateReturnSettlement(booking, new Date());
    booking.settlement = settlement;
    booking.status = "done";
    booking.settledAt = settlement.returnedAt;
    setDepositStatus(booking, booking.depositAmount ? "Released (simulated)" : "No deposit");
    const transaction = state.transactions.find((entry) => entry.bookingId === booking.id);
    if (transaction) {
      transaction.finalRentalFee = settlement.finalRentalFee;
      transaction.finalServiceFee = settlement.finalServiceFee;
      transaction.rentalRefund = settlement.rentalRefund;
      transaction.serviceFeeRefund = settlement.serviceFeeRefund;
      transaction.lateFee = settlement.lateFee;
      transaction.latePeriods = settlement.latePeriods;
      transaction.depositRefund = booking.depositAmount;
      transaction.returnedAt = settlement.returnedAt;
      const outcomes = [];
      if (settlement.rentalRefund + settlement.serviceFeeRefund > 0) outcomes.push(`Early-return refund ${money(settlement.rentalRefund + settlement.serviceFeeRefund)} (simulated)`);
      if (settlement.lateFee > 0) outcomes.push(`Late fee ${money(settlement.lateFee)} charged (simulated)`);
      transaction.paymentStatus = outcomes.join("; ") || "Simulated charge settled";
    }
    return settlement;
  }
  function setDepositStatus(booking, status) {
    booking.depositStatus = status;
    const transaction = state.transactions.find((entry) => entry.bookingId === booking.id);
    if (transaction) transaction.depositStatus = status;
  }
  function createTransaction(booking, listing) {
    const existing = state.transactions.find((entry) => entry.bookingId === booking.id);
    if (existing) return existing;
    const transaction = {
      id: makeId("txn"), bookingId: booking.id, listingId: booking.listingId, itemName: listing.name,
      borrowerId: booking.borrowerId, ownerId: booking.ownerId, pickupDate: booking.pickupDate, returnDate: booking.returnDate,
      rentalFee: booking.rentalFee, serviceFee: booking.serviceFee, depositAmount: booking.depositAmount,
      paymentStatus: "Simulated charge recorded", depositStatus: booking.depositAmount ? "Held (simulated)" : "No deposit",
      finalRentalFee: booking.rentalFee, finalServiceFee: booking.serviceFee, rentalRefund: 0, serviceFeeRefund: 0, lateFee: 0, depositRefund: 0,
      createdAt: new Date().toISOString()
    };
    state.transactions.unshift(transaction);
    return transaction;
  }
  function startDispute(booking, category, description, evidence = []) {
    let dispute = state.disputes.find((entry) => entry.bookingId === booking.id && entry.status !== "Resolved");
    if (!dispute) {
      const listing = currentListingForBooking(booking);
      dispute = {
        id: makeId("dispute"), bookingId: booking.id, itemName: listing.name, borrowerId: booking.borrowerId, ownerId: booking.ownerId,
        category, description, evidence: [...(booking.pickupEvidence || []), ...(booking.returnEvidence || []), ...evidence],
        pickupChecklist: booking.pickupChecks || {}, returnChecklist: booking.returnChecks || {},
        depositAmount: booking.depositAmount, depositStatus: "Held pending review", status: "Open", resolution: "", createdAt: new Date().toISOString()
      };
      state.disputes.unshift(dispute);
    } else {
      dispute.evidence = [...new Set([...dispute.evidence, ...evidence])];
    }
    booking.status = "disputed";
    setDepositStatus(booking, "Held pending review");
    save();
    return dispute;
  }

  async function submitForm(form) {
    const data = new FormData(form);
    const value = (key) => String(data.get(key) || "").trim();
    if (form.dataset.form === "login") {
      const account = state.users.find((user) => user.email.toLowerCase() === value("email").toLowerCase() && user.password === value("password"));
      if (!account) return setFormError(form, "Email or password is incorrect.");
      state.currentUserId = account.id; ui.route = "browse"; save(); render(); showToast(`Welcome, ${account.name}`); return;
    }
    if (form.dataset.form === "register") {
      const email = value("email").toLowerCase();
      const password = value("password");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setFormError(form, "Enter a valid email address.");
      if (!validPassword(password)) return setFormError(form, "Use at least 8 characters with at least one letter and one number.");
      if (state.users.some((user) => user.email.toLowerCase() === email)) return setFormError(form, "An account with that email already exists.");
      const user = { id: makeId("user"), name: value("name"), email, password, verification: "unverified", verificationMethod: "", createdAt: new Date().toISOString() };
      state.users.push(user); state.currentUserId = user.id; save(); ui.route = "verify"; render(); showToast("Account created. Complete simulated verification."); return;
    }
    if (form.dataset.form === "reset-password") {
      const user = state.users.find((account) => account.email.toLowerCase() === value("email").toLowerCase());
      if (!user) return setFormError(form, "No demo account was found for that email.");
      if (!validPassword(value("password"))) return setFormError(form, "Use at least 8 characters with at least one letter and one number.");
      user.password = value("password"); save(); ui.route = "auth"; ui.authMode = "login"; render(); showToast("Demo password reset. You can now sign in."); return;
    }
    if (form.dataset.form === "request-booking") {
      const listing = listingById(form.dataset.id);
      const borrower = currentUser();
      if (!isVerified(borrower)) return setFormError(form, "Verify your account before requesting a booking.");
      if (!listing || listing.status !== "active" || listing.ownerId === borrower.id) return setFormError(form, "This listing is unavailable for your account.");
      const pickupDate = value("pickupDate");
      const returnDate = value("returnDate");
      if (!pickupDate || !returnDate || pickupDate < dateString(today) || returnDate <= pickupDate) return setFormError(form, "Choose a pickup date today or later and a return date after pickup.");
      if (listing.availability && listing.availability.toLowerCase().includes("weekdays")) {
        const day = new Date(`${pickupDate}T12:00:00`).getDay();
        if (day === 0 || day === 6) return setFormError(form, "This listing is available on weekdays only.");
      }
      const openDuplicate = state.requests.some((request) => request.listingId === listing.id && request.borrowerId === borrower.id && ["pending", "approved"].includes(request.status));
      if (openDuplicate) return setFormError(form, "You already have an open request for this item. Check My Bookings before submitting another.");
      const bookingCollision = state.bookings.some((booking) => booking.listingId === listing.id && ["approved", "active", "returning", "disputed"].includes(booking.status) && overlaps(pickupDate, returnDate, booking.pickupDate, booking.returnDate));
      if (bookingCollision) return setFormError(form, "Those dates overlap an approved booking. Choose different dates.");
      const requestedMode = value("requestMode");
      const canRent = listing.mode === "rent" || listing.mode === "both";
      if (requestedMode === "rent" && !canRent) return setFormError(form, "This listing is only available for free borrowing.");
      const days = dayCount(pickupDate, returnDate);
      const fee = listingPrice(listing, requestedMode) * days;
      const request = {
        id: makeId("request"), listingId: listing.id,
        listingSnapshot: { ...listing }, borrowerId: borrower.id, ownerId: listing.ownerId, pickupDate, returnDate, days,
        mode: requestedMode === "rent" ? "Rent" : "Free borrowing", rentalFee: fee, serviceFee: serviceFee(fee),
        depositAmount: Number(listing.deposit || 0), status: "pending", bookingId: null, createdAt: new Date().toISOString()
      };
      state.requests.unshift(request); save(); showToast(`Request sent · ${days} day${days === 1 ? "" : "s"} · ${money(fee + request.serviceFee)} simulated charge`); navigate("bookings"); return;
    }
    if (form.dataset.form === "save-listing") {
      if (!isVerified(currentUser())) return setFormError(form, "Verify your account before publishing a listing.");
      if (form.dataset.submitting === "true") return;
      const name = value("name");
      const description = value("description");
      const mode = value("mode");
      const price = Number(value("price"));
      const deposit = Number(value("deposit"));
      const itemValue = Number(value("value"));
      if (!name || !description || !value("availability") || !value("pickup") || !Number.isFinite(price) || !Number.isFinite(deposit) || !Number.isFinite(itemValue) || price < 0 || deposit < 0 || itemValue < 0) return setFormError(form, "Complete all required fields with valid non-negative amounts.");
      if (mode === "borrow" && price !== 0) return setFormError(form, "Free borrowing listings must have a daily rental price of $0.");
      if ((mode === "rent" || mode === "both") && price <= 0) return setFormError(form, "Rental and both-mode listings need a daily rental price greater than $0.");
      const id = form.dataset.id;
      const existing = id ? listingById(id) : null;
      if (existing && existing.ownerId !== state.currentUserId) return setFormError(form, "You can only edit your own listing.");
      form.dataset.submitting = "true";
      const submitButton = form.querySelector('button[type="submit"], button:not([type])');
      if (submitButton) submitButton.disabled = true;
      let image = existing?.image || "";
      try { image = (await collectImages(form.elements.image))[0] || image; }
      catch (error) {
        delete form.dataset.submitting;
        if (submitButton) submitButton.disabled = false;
        return setFormError(form, error.message);
      }
      const listing = {
        ...(existing || { id: makeId("listing"), ownerId: state.currentUserId, createdAt: new Date().toISOString(), status: "active" }),
        name, description, keywords: `${name} ${description}`.toLowerCase(), category: value("category"), value: itemValue, mode, price, deposit,
        availability: value("availability"), pickup: value("pickup"), image
      };
      if (existing) Object.assign(existing, listing);
      else state.listings.unshift(listing);
      save(); showToast(existing ? "Listing updated" : "Listing published"); navigate("listings"); return;
    }
    if (form.dataset.form === "exchange-code") {
      const booking = bookingById(form.dataset.id);
      const phase = form.dataset.phase;
      if (!booking || !booking[`${phase}Codes`]) return setFormError(form, "The code exchange has not started.");
      const role = currentRole(booking);
      const other = role === "owner" ? "borrower" : "owner";
      if (value("code") !== booking[`${phase}Codes`][other]) return setFormError(form, "That code does not match. Ask the other person to show their private code.");
      booking[`${phase}Exchange`][role] = true;
      if (phase === "return" && booking.returnExchange.owner && booking.returnExchange.borrower && booking.status !== "disputed") booking.status = "returning";
      save(); render(); showToast("Code confirmed. The other party must also verify their code."); return;
    }
    if (form.dataset.form === "complete-checklist") {
      const booking = bookingById(form.dataset.id);
      const phase = form.dataset.phase;
      const role = currentRole(booking);
      if (!booking || !booking[`${phase}Exchange`].owner || !booking[`${phase}Exchange`].borrower) return setFormError(form, "Both exchange codes must be confirmed first.");
      const checks = {};
      checklistLabels.forEach((_, index) => { checks[index] = data.get(`check-${index}`) === "on"; });
      if (!checklistLabels.every((_, index) => checks[index])) return setFormError(form, "Complete every checklist item before confirming.");
      let evidence;
      try { evidence = await collectImages(form.elements.evidence); }
      catch (error) { return setFormError(form, error.message); }
      booking[`${phase}Checks`][role] = checks;
      booking[`${phase}Evidence`] = [...new Set([...(booking[`${phase}Evidence`] || []), ...evidence])];
      booking[`${phase}Confirmed`][role] = true;
      if (phase === "return") {
        booking.returnNotes = value("returnNotes");
        if (role === "owner" && value("condition") === "damage") {
          booking.condition = "damage";
          startDispute(booking, "Item damaged", booking.returnNotes || "Owner reported damage or missing accessories at return.", evidence);
          navigate("booking", { bookingId: booking.id }); showToast("Dispute opened. Deposit remains held pending review."); return;
        }
      }
      const bothConfirmed = booking[`${phase}Confirmed`].owner && booking[`${phase}Confirmed`].borrower;
      if (phase === "pickup" && bothConfirmed) {
        booking.status = "active"; booking.pickupAt = new Date().toISOString(); booking.returnDeadline = `${booking.returnDate}T23:59:59`;
        showToast("Pickup confirmed. Rental is now active.");
      } else if (phase === "return" && bothConfirmed) {
        if (booking.condition === "damage") startDispute(booking, "Item damaged", booking.returnNotes || "Condition issue noted at return.");
        else {
          const settlement = settleCleanReturn(booking);
          const outcomes = [];
          if (settlement.daysRefunded) outcomes.push(`${settlement.daysRefunded} unused rental day${settlement.daysRefunded === 1 ? "" : "s"} refunded`);
          if (settlement.lateFee) outcomes.push(`${money(settlement.lateFee)} late fee`);
          outcomes.push(`deposit ${booking.depositAmount ? "released" : "not required"}`);
          showToast(`Return complete: ${outcomes.join(" · ")} (simulated only).`);
        }
      }
      save(); render(); return;
    }
    if (form.dataset.form === "create-dispute") {
      const booking = bookingById(form.dataset.id);
      if (!booking) return setFormError(form, "Booking not found.");
      const description = value("description");
      if (!description) return setFormError(form, "Describe the issue before submitting.");
      let evidence;
      try { evidence = await collectImages(form.elements.evidence); }
      catch (error) { return setFormError(form, error.message); }
      const dispute = startDispute(booking, value("category"), description, evidence);
      ui.disputeFormBookingId = null; navigate("booking", { bookingId: booking.id }); showToast(`Dispute ${dispute.id} opened. Deposit held pending review.`); return;
    }
  }

  function approveRequest(id) {
    const request = state.requests.find((item) => item.id === id);
    if (!request || request.ownerId !== state.currentUserId || request.status !== "pending") return showToast("This request is not available to approve.");
    const overlapsApproved = state.bookings.some((booking) => booking.listingId === request.listingId && ["approved", "active", "returning", "disputed"].includes(booking.status) && overlaps(request.pickupDate, request.returnDate, booking.pickupDate, booking.returnDate));
    if (overlapsApproved) {
      request.status = "declined"; request.declineReason = "Dates overlap a booking that has already been approved.";
      save(); render(); return showToast("Request declined because dates are no longer available.");
    }
    const listing = listingById(request.listingId) || request.listingSnapshot;
    const booking = {
      id: makeId("booking"), requestId: request.id, listingId: request.listingId, listingSnapshot: { ...listing },
      borrowerId: request.borrowerId, ownerId: request.ownerId, pickupDate: request.pickupDate, returnDate: request.returnDate, days: request.days,
      rentalFee: request.rentalFee, serviceFee: request.serviceFee, depositAmount: request.depositAmount, depositStatus: request.depositAmount ? "Held (simulated)" : "No deposit",
      status: "approved", pickupCodes: null, returnCodes: null, pickupExchange: { owner: false, borrower: false }, returnExchange: { owner: false, borrower: false },
      pickupChecks: { owner: {}, borrower: {} }, returnChecks: { owner: {}, borrower: {} }, pickupConfirmed: { owner: false, borrower: false }, returnConfirmed: { owner: false, borrower: false },
      condition: "acceptable", createdAt: new Date().toISOString()
    };
    state.bookings.unshift(booking);
    request.status = "approved"; request.bookingId = booking.id;
    state.requests.filter((other) => other.id !== request.id && other.listingId === request.listingId && other.status === "pending" && overlaps(request.pickupDate, request.returnDate, other.pickupDate, other.returnDate)).forEach((other) => {
      other.status = "declined"; other.declineReason = "Automatically declined because another overlapping request was approved.";
    });
    createTransaction(booking, listing);
    save(); render(); showToast("Request approved. Overlapping requests declined; payment remains simulated.");
  }
  function createRequestDecline(id) {
    const request = state.requests.find((item) => item.id === id);
    if (!request || request.ownerId !== state.currentUserId || request.status !== "pending") return showToast("This request is not available to decline.");
    const reason = window.prompt("Optional reason for declining this request:", "");
    if (reason === null) return;
    request.status = "declined"; request.declineReason = reason.trim() || "Declined by owner.";
    save(); render(); showToast("Request declined.");
  }
  function updateCountdown() {
    const target = document.querySelector("[data-countdown]");
    if (!target) return;
    const remaining = Date.parse(target.dataset.countdown) - Date.now();
    if (remaining <= 0) { target.textContent = "return deadline passed"; return; }
    const days = Math.floor(remaining / 86400000);
    const hours = Math.floor((remaining % 86400000) / 3600000);
    const minutes = Math.floor((remaining % 3600000) / 60000);
    target.textContent = `${days}d ${hours}h ${minutes}m`;
  }

  app.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const { action, route, id } = button.dataset;
    if (action === "navigate") { ui.disputeFormBookingId = null; navigate(route); }
    else if (action === "auth-mode") { ui.authMode = button.dataset.mode; render(); }
    else if (action === "forgot") navigate("forgot");
    else if (action === "demo-login") {
      const user = state.users.find((account) => account.email === button.dataset.email);
      if (user) { state.currentUserId = user.id; save(); navigate("browse"); }
    } else if (action === "logout") { state.currentUserId = null; ui.authMode = "login"; ui.route = "auth"; save(); render(); }
    else if (action === "mode-filter") { ui.mode = button.dataset.mode; render(); }
    else if (action === "listing-filter") { ui.mode = button.dataset.mode; render(); }
    else if (action === "open-listing") navigate("detail", { listingId: id });
    else if (action === "open-booking") navigate("booking", { bookingId: id });
    else if (action === "new-listing") { ui.editListingId = null; navigate("add-listing"); }
    else if (action === "edit-listing") { ui.editListingId = id; navigate("add-listing"); }
    else if (action === "toggle-listing") {
      const listing = listingById(id);
      if (!listing || listing.ownerId !== state.currentUserId) return showToast("You can only change your own listing.");
      listing.status = listing.status === "paused" ? "active" : "paused"; save(); render(); showToast(`Listing ${listing.status}.`);
    } else if (action === "delete-listing") {
      const listing = listingById(id);
      if (!listing || listing.ownerId !== state.currentUserId) return showToast("You can only delete your own listing.");
      if (!window.confirm(`Delete "${listing.name}"? Existing booking history will be retained.`)) return;
      listing.status = "deleted"; save(); render(); showToast("Listing deleted.");
    } else if (action === "approve-request") approveRequest(id);
    else if (action === "decline-request") createRequestDecline(id);
    else if (action === "start-pickup") {
      const booking = bookingById(id);
      if (!booking || currentRole(booking) === "owner" && !isVerified(currentUser())) return showToast("Only verified booking participants can proceed.");
      booking.pickupCodes = booking.pickupCodes || { borrower: randomCode(), owner: randomCode() }; save(); render();
    } else if (action === "start-return") {
      const booking = bookingById(id);
      if (!booking) return;
      booking.returnCodes = booking.returnCodes || { borrower: randomCode(), owner: randomCode() };
      booking.status = "returning"; save();
      navigate("booking", { bookingId: booking.id });
    } else if (action === "verify-auto") {
      currentUser().verification = "verified"; currentUser().verificationMethod = "automatic"; save(); render(); showToast("Demo verification complete.");
    } else if (action === "verify-manual") {
      currentUser().verification = "pending"; currentUser().verificationMethod = "manual"; save(); render(); showToast("Manual demo verification is pending.");
    } else if (action === "verify-approve") {
      currentUser().verification = "verified"; currentUser().verificationMethod = "manual demo"; save(); render(); showToast("Manual demo verification completed.");
    } else if (action === "dispute-form") {
      ui.disputeFormBookingId = id; ui.route = "disputes"; render();
    } else if (action === "receipt") navigate("receipt", { receiptId: id });
    else if (action === "dispute-review") {
      const dispute = state.disputes.find((item) => item.id === id);
      if (dispute && dispute.status !== "Resolved") { dispute.status = "Under Review"; save(); render(); showToast("Dispute marked under review."); }
    } else if (action === "resolve-dispute") {
      const dispute = state.disputes.find((item) => item.id === id);
      if (!dispute || dispute.status === "Resolved") return;
      const booking = bookingById(dispute.bookingId);
      if (!window.confirm(`Resolve this dispute and ${button.dataset.outcome === "release" ? "release" : "mark as withheld"} the deposit?`)) return;
      dispute.status = "Resolved";
      dispute.resolution = button.dataset.outcome === "release" ? "Resolved — simulated deposit release" : "Resolved — deposit marked withheld after review";
      dispute.depositStatus = button.dataset.outcome === "release" ? (dispute.depositAmount ? "Released (simulated)" : "No deposit") : "Withheld after review (simulated)";
      if (booking) { booking.status = "done"; booking.settledAt = new Date().toISOString(); setDepositStatus(booking, dispute.depositStatus); }
      const transaction = state.transactions.find((item) => item.bookingId === dispute.bookingId);
      if (transaction) {
        transaction.depositStatus = dispute.depositStatus;
        transaction.depositRefund = button.dataset.outcome === "release" ? dispute.depositAmount : 0;
        transaction.paymentStatus = "Simulated dispute resolution (no actual transfer)";
      }
      save(); render(); showToast("Dispute resolved in the demo. No payment or refund occurred.");
    }
  });
  app.addEventListener("submit", (event) => {
    const form = event.target.closest("form[data-form]");
    if (!form) return;
    event.preventDefault();
    submitForm(form).catch((error) => setFormError(form, error.message));
  });
  app.addEventListener("input", (event) => {
    if (event.target.matches("[data-search]")) {
      const start = event.target.selectionStart;
      ui.query = event.target.value;
      const results = document.getElementById("listing-results");
      if (results) results.innerHTML = renderListingCards();
      event.target.focus();
      event.target.setSelectionRange(start, start);
    }
  });
  app.addEventListener("input", (event) => {
    if (event.target.closest('form[data-form="request-booking"]')) updateRequestEstimate();
  });
  app.addEventListener("change", (event) => {
    if (event.target.matches('input[type="file"][name="evidence"]')) previewEvidence(event.target);
    else if (event.target.matches('[data-filter="category"]')) { ui.category = event.target.value; render(); }
    else if (event.target.matches('[data-filter="sort"]')) { ui.sort = event.target.value; render(); }
    else if (event.target.matches("[data-listing-mode]")) {
      const price = app.querySelector("[data-rental-price]");
      const help = app.querySelector("[data-price-help]");
      const borrowingOnly = event.target.value === "borrow";
      if (price) {
        price.disabled = borrowingOnly;
        if (borrowingOnly) price.value = "0";
      }
      if (help) help.textContent = borrowingOnly ? "Free borrowing has no rental charge." : "Required for rent and both modes.";
    }
    else if (event.target.closest('form[data-form="request-booking"]')) updateRequestEstimate();
    else if (event.target.matches('input[type="checkbox"][name^="check-"]')) {
      const form = event.target.closest('form[data-form="complete-checklist"]');
      if (form) {
        const allChecked = [...form.querySelectorAll('input[type="checkbox"][name^="check-"]')].every((checkbox) => checkbox.checked);
        const submit = form.querySelector('button[type="submit"], button:not([type])');
        if (submit && !submit.textContent.includes("confirmed")) submit.disabled = !allChecked;
      }
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== STORE_KEY) return;
    if (!event.newValue) {
      showToast("Shared demo data was removed in another tab. Reload to start a fresh demo.");
      return;
    }
    try {
      const latest = JSON.parse(event.newValue);
      if (!latest || !Array.isArray(latest.users) || !Array.isArray(latest.listings) || !Array.isArray(latest.requests) || !Array.isArray(latest.bookings) || !Array.isArray(latest.transactions) || !Array.isArray(latest.disputes)) {
        throw new Error("The updated demo data is incomplete.");
      }
      const tabUserId = state.currentUserId;
      Object.assign(state, latest);
      state.currentUserId = state.users.some((user) => user.id === tabUserId) ? tabUserId : null;
      const demoAccountInfo = document.getElementById("demo-account-info");
      if (demoAccountInfo) demoAccountInfo.innerHTML = `<b>Demo accounts</b><br>${demoAccountDetails()}`;
      if (!state.currentUserId) {
        ui.route = "auth";
        sessionStorage.removeItem(SESSION_KEY);
      }
      if (ui.route !== "add-listing" && ui.route !== "auth" && ui.route !== "forgot") render();
      showToast("Listings and requests updated from another tab.");
    } catch (error) {
      showToast(`Could not load updates from another tab: ${error.message}`);
    }
  });

  if (storageWarning) showToast(storageWarning);
  render();
  window.setInterval(updateCountdown, 60000);
})();
