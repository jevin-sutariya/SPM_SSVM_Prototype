import { DAY_MS } from "./constants.js";

export function dateString(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function futureDate(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return dateString(date);
}

export function dayCount(start, end) {
  return Math.max(1, Math.ceil((Date.parse(`${end}T00:00:00`) - Date.parse(`${start}T00:00:00`)) / DAY_MS));
}

export function datesOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

export function displayDate(date) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}
