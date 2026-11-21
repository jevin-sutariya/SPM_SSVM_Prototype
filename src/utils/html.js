export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

export function money(amount) {
  return `$${Number(amount || 0).toFixed(2)}`;
}

export function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function isVerified(user) {
  return Boolean(user && user.verification === "verified");
}

export function modeLabel(mode) {
  return mode === "borrow" ? "Free lending" : mode === "rent" ? "For rent" : "Borrow or rent";
}
