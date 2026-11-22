import { escapeHtml } from "../utils/html.js";

const categoryIcon = `<svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  <path d="M20.6 13.4 11 3.8V3H4v7h.8l9.6 9.6a2 2 0 0 0 2.8 0l3.4-3.4a2 2 0 0 0 0-2.8Z"/>
  <circle cx="7.5" cy="6.5" r=".7"/>
</svg>`;

const locationIcon = `<svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
  <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/>
  <circle cx="12" cy="10" r="2.5"/>
</svg>`;

export function CategoryMeta(category) {
  return `<span class="listing-meta-item">${categoryIcon}<span>${escapeHtml(category)}</span></span>`;
}

export function LocationMeta(location) {
  return `<span class="listing-meta-item">${locationIcon}<span>${escapeHtml(location)}</span></span>`;
}
