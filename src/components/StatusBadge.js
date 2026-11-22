import { escapeHtml } from "../utils/html.js";

const STATUS_LABELS = {
  pending: "Awaiting Owner Approval",
  approved: "Booking Confirmed",
  active: "Rental Active",
  returning: "Return Pending",
  done: "Return Completed",
  disputed: "Dispute Under Review",
  unavailable: "Item Unavailable",
  cancelled: "Booking Canceled",
  declined: "Request Declined",
  paused: "Paused",
  deleted: "Deleted",
  Open: "Dispute Open",
  "Under Review": "Dispute Under Review",
  Resolved: "Resolved"
};

export function StatusBadge(status, label = status) {
  const className = String(status || "").toLowerCase().replace(/[^a-z-]/g, "-");
  const displayLabel = STATUS_LABELS[label] || (label === status ? STATUS_LABELS[status] : label);
  return `<span class="status ${className}">${escapeHtml(displayLabel || label)}</span>`;
}
