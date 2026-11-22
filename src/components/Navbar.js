import { escapeHtml } from "../utils/html.js";

const links = [
  { route: "browse", label: "Browse" },
  { route: "bookings", label: "My Bookings" },
  { route: "listings", label: "My Listings" },
  { route: "requests", label: "Incoming Requests" },
  { route: "transactions", label: "Transactions" },
  { route: "profile", label: "Profile" }
];

function routeIsActive(route, currentRoute) {
  if (route === "browse") return ["browse", "detail"].includes(currentRoute);
  if (route === "bookings") return ["bookings", "booking", "pickup", "active", "return"].includes(currentRoute);
  return route === currentRoute;
}

export function Navbar({ state, route }) {
  const user = state.users.find((item) => item.id === state.currentUserId);
  if (!user) {
    return `<header class="topbar">
      <a class="brand-link" href="#/home"><span class="brand">BorrowIT</span><span class="tagline">Trusted sharing on campus</span></a>
      <div class="topbar-actions"><a class="btn ghost" href="#/login">Sign in</a><a class="btn primary" href="#/register">Create account</a></div>
    </header>`;
  }
  const link = (entry, mobile = false) => `
    <a class="nav-link ${routeIsActive(entry.route, route) ? "active" : ""} ${mobile ? "mobile-only" : ""}"
      href="#/${entry.route}">${entry.label}</a>`;
  const mobileLinks = [
    { route: "browse", label: "Browse" },
    { route: "bookings", label: "Bookings" },
    { route: "owner", label: "Owner" },
    { route: "profile", label: "Profile" }
  ];
  return `<header class="topbar">
      <a class="brand-link" href="#/browse"><span class="brand">BorrowIT</span><span class="tagline">Trusted sharing on campus</span></a>
      <div class="topbar-actions"><span class="account-label">${escapeHtml(user.name)} <span class="badge">Campus member</span></span>
      <button class="btn ghost topbar-logout" type="button" data-action="logout">Log out</button></div>
    </header>
    <nav class="nav desktop-nav" aria-label="Main navigation">${links.map((entry) => link(entry)).join("")}</nav>
    <nav class="nav mobile-nav" aria-label="Mobile navigation">${mobileLinks.map((entry) => link(entry)).join("")}</nav>`;
}
