export const STORE_KEY = "borrowit-v11";
export const SESSION_KEY = `${STORE_KEY}:user`;
export const CATEGORIES = ["Electronics", "Tools", "Books", "Furniture", "Sports equipment", "Student essentials", "Other"];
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
export const CATEGORY_CHECKLIST_LABELS = {
  Electronics: [
    "Item and power accessories are present",
    "Screen, ports and controls show no new damage",
    "Charger, cable and listed accessories are included",
    "Photos accurately show the electronic item's condition"
  ],
  Tools: [
    "Tool and safety accessories are present",
    "Blades, guards and moving parts show no new damage",
    "Battery, charger and listed accessories are included",
    "Photos accurately show the tool's condition"
  ],
  "Student essentials": [
    "Item and all supplied parts are present",
    "Cover, case and visible surfaces show no new damage",
    "All listed accessories are included",
    "Photos accurately show the item's condition"
  ],
  Books: [
    "Cover and binding are present",
    "Pages and printed content show no new damage",
    "No pages or inserts are missing",
    "Photos accurately show the book's condition"
  ],
  Furniture: [
    "Frame and structure are stable",
    "Surface shows no new damage",
    "All removable parts and components are present",
    "Photos accurately show the furniture condition"
  ],
  "Sports equipment": [
    "Safety and protective parts are present",
    "Equipment shows no unsafe wear or damage",
    "Accessories and components are present",
    "Photos accurately show the equipment condition"
  ],
  "Student essentials": [
    "Item and all supplied parts are present",
    "Cover, case and visible surfaces show no new damage",
    "All listed accessories are included",
    "Photos accurately show the item's condition"
  ],
  Other: CHECKLIST_LABELS
};
export const SERVICE_FEE_RATE = 0.1;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const DEMO_PASSWORD = "BorrowIT1";
export const DEPOSIT_VALUE_THRESHOLD = 5;
export const DEFAULT_DEPOSIT_RATIO = 0.7;
