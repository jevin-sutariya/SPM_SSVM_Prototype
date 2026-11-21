export const STORE_KEY = "borrowit-v11";
export const SESSION_KEY = `${STORE_KEY}:user`;
export const CATEGORIES = ["Electronics", "Tools", "Student essentials", "Other"];
export const DISPUTE_KINDS = [
  "Item damaged",
  "Missing accessories",
  "Item condition disagreement at pickup",
  "Item not returned",
  "Other"
];
export const CHECKLIST_LABELS = [
  "Item and accessories are present",
  "No new visible damage",
  "All listed accessories are included",
  "Photos accurately show the item's condition"
];
export const SERVICE_FEE_RATE = 0.1;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const DEMO_PASSWORD = "BorrowIT1";
export const DEPOSIT_VALUE_THRESHOLD = 5;
export const DEFAULT_DEPOSIT_RATIO = 0.7;
