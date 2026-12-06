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
  if (!status || /not processed|pending|simulation/i.test(status)) return "Not yet paid";
  if (/failed/i.test(status)) return "Payment failed";
  if (/refund/i.test(status)) return "Refunded";
  if (/paid|completed|captured|authorized/i.test(status)) return status;
  return status;
}

export function depositStatusLabel(status) {
  if (/^no deposit$/i.test(status || "")) return "No deposit";
  if (/pending review/i.test(status)) return "Pending review";
  if (/held/i.test(status)) return "Held";
  if (/refund/i.test(status)) return "Refunded";
  if (/release/i.test(status)) return "Released";
  if (!status || /not processed|not collected/i.test(status)) return "Not collected";
  return status;
}

export function payoutStatusLabel(status) {
  if (/held pending dispute/i.test(status)) return "Pending dispute review";
  if (!status || /pending|not processed/i.test(status)) return "Pending settlement";
  return status;
}
