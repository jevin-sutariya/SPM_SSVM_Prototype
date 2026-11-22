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
  return mode === "borrow" ? "Free lending" : "For rent";
}

export function paymentStatusLabel(status) {
  if (!status || /simulat|charg|paid|refund|transfer|settled|recorded/i.test(status)) return "Not processed";
  return status;
}

export function depositStatusLabel(status) {
  if (/^no deposit$/i.test(status || "")) return "No deposit";
  if (/pending review/i.test(status)) return "Pending review";
  return "Not processed";
}

export function payoutStatusLabel(status) {
  if (/held pending dispute/i.test(status)) return "Pending dispute review";
  return "Not processed";
}
