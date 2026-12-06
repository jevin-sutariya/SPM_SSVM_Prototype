import { escapeHtml } from "../utils/html.js";

const links = [
  { route: "browse", label: "Browse" },
  { route: "bookings", label: "My Bookings" },
  { route: "listings", label: "My Listings" },
  { route: "requests", label: "Incoming Requests" },
  { route: "transactions", label: "Transactions" },
  { route: "profile", label: "Profile" }
  ,{ route: "messages", label: "Messages" }
];

function routeIsActive(route, currentRoute) {
  if (route === "browse") return ["browse", "detail"].includes(currentRoute);
  if (route === "bookings") return ["bookings", "booking", "pickup", "active", "return"].includes(currentRoute);
  return route === currentRoute;
}

export function Navbar({ state, route, onboarding = false }) {
  const user = state.users.find((item) => item.id === state.currentUserId);
  if (onboarding) {
    return `<header class="topbar onboarding-topbar">
      <a class="brand-link" href="#/verify"><span class="brand">BorrowIT</span><span class="tagline">Trusted sharing on campus</span></a>
      <div class="topbar-actions"><button class="btn ghost topbar-logout" type="button" data-action="logout">Sign out</button></div>
    </header>`;
  }
  if (!user) {
    return `<header class="topbar">
      <a class="brand-link" href="#/home"><span class="brand">BorrowIT</span><span class="tagline">Trusted sharing on campus</span></a>
      <div class="topbar-actions"><a class="btn ghost" href="#/login">Sign in</a><a class="btn primary" href="#/register">Create account</a></div>
    </header>`;
  }
  const link = (entry, mobile = false) => `
    <a class="nav-link ${routeIsActive(entry.route, route) ? "active" : ""} ${mobile ? "mobile-only" : ""}"
      href="#/${entry.route}">${entry.label}</a>`;
  const notifications = (state.notifications || []).filter((item) => item.userId === state.currentUserId);
  const unread = notifications.filter((item) => item.status !== "Read").length;
  const avatar = user.profilePhoto || "./img/profile/default/avatar.svg";
  const mobileLinks = [
    { route: "browse", label: "Browse" },
    { route: "bookings", label: "Bookings" },
    { route: "owner", label: "Owner" },
    { route: "messages", label: "Messages" },
    { route: "profile", label: "Profile" }
  ];
  return `<header class="topbar">
      <a class="brand-link" href="#/browse"><span class="brand">BorrowIT</span><span class="tagline">Trusted sharing on campus</span></a>
      <div class="topbar-actions">
        <span class="account-label">${escapeHtml(user.name)} <span class="badge">Campus member</span></span>
        <img class="header-avatar" src="${escapeHtml(avatar)}" alt="${escapeHtml(user.name)} profile picture">
        <div class="notification-menu">
          <button class="notification-button" type="button" data-action="toggle-notifications" aria-label="${unread} unread notifications" aria-expanded="false">
            <svg aria-hidden="true" viewBox="0 0 611.999 611.999"><use href="#svgrepo-133673"></use></svg>
            ${unread ? `<span class="notification-count">${unread}</span>` : ""}
          </button>
          <div class="notification-panel" data-notification-panel hidden>
            <div class="notification-panel-header"><strong>Notifications</strong><button type="button" data-action="mark-all-notifications">Mark all read</button></div>
            ${notifications.length ? notifications.slice(0, 8).map((item) => `
              <a class="notification-row ${item.status === "Read" ? "" : "unread"}" href="${escapeHtml(item.link || "#/profile")}">
                <span><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.message)}</small><time>${escapeHtml(item.createdAt)}</time></span>
                ${item.status !== "Read" ? `<button type="button" data-action="mark-notification" data-id="${escapeHtml(item.id)}">Mark read</button>` : ""}
              </a>`).join("") : '<p class="notification-empty">No notifications.</p>'}
          </div>
        </div>
        <button class="btn ghost topbar-logout" type="button" data-action="logout">Log out</button>
        <button class="menu-toggle" type="button" data-action="toggle-mobile-menu" aria-expanded="false" aria-label="Open navigation"><span></span><span></span><span></span></button>
      </div>
    </header>
    <div class="mobile-menu-panel" data-mobile-menu hidden>
      <div class="mobile-account"><img class="header-avatar" src="${escapeHtml(avatar)}" alt=""><strong>${escapeHtml(user.name)}</strong></div>
      ${mobileLinks.map((entry) => link(entry)).join("")}
      <button class="btn danger" type="button" data-action="logout">Log out</button>
    </div>
    <nav class="nav desktop-nav" aria-label="Main navigation">${links.map((entry) => link(entry)).join("")}</nav>
    <nav class="nav mobile-nav" aria-label="Mobile navigation">${mobileLinks.map((entry) => link(entry)).join("")}</nav>`;
}
