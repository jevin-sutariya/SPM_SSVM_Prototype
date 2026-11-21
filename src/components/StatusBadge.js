import { escapeHtml } from "../utils/html.js";

export function StatusBadge(status, label = status) {
  const className = String(status || "").toLowerCase().replace(/[^a-z-]/g, "-");
  return `<span class="status ${className}">${escapeHtml(label)}</span>`;
}
