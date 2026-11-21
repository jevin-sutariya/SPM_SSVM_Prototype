import { DEMO_PASSWORD } from "../utils/constants.js";

const demoPasswordHashes = {
  "user-jevin": {
    salt: "Ym9ycm93aXQtbWF5YS12MQ==",
    hash: "ugyBgl+vwu8Tngonq305ianu9BCj/hC/wo9XIOUuTrY="
  },
  "user-manush": {
    salt: "Ym9ycm93aXQtZGF2aWQtdjE=",
    hash: "gUF5/vYftUu1VWlV7oNF3S3MduiwFyaS+MGvnDcpWcE="
  },
  "user-shubo": {
    salt: "Ym9ycm93aXQtc2FtLXYx",
    hash: "FzxYG1/SKW+MsYVzmH54j5umuBqUSBLbDVG2vSplE9Q="
  }
};

export function createDemoData() {
  const now = new Date();
  const users = [
    { id: "user-jevin", name: "Jevin Sutariya", email: "owner@borrowit.demo", verification: "verified", verificationMethod: "automatic", passwordChanged: false, createdAt: now.toISOString() },
    { id: "user-manush", name: "Manush Khatri", email: "manush@borrowit.demo", verification: "verified", verificationMethod: "automatic", passwordChanged: false, createdAt: now.toISOString() },
    { id: "user-shubo", name: "Shubo Debnath", email: "borrower@borrowit.demo", verification: "verified", verificationMethod: "automatic", passwordChanged: false, createdAt: now.toISOString() }
  ].map((user) => ({ ...user, ...demoPasswordHashes[user.id] }));

  return {
    schemaVersion: 2,
    users,
    listings: [
      {
        id: "listing-camera", ownerId: "user-jevin", name: "DSLR Camera",
        description: "Canon EOS 250D with a lens, battery and carrying case. Great for student projects and weekend photography.",
        keywords: "camera canon photography", category: "Electronics", value: 900, mode: "rent",
        price: 14, deposit: 100, availability: "Weekdays and weekends", pickup: "Hall Building, campus",
        image: "", status: "active", createdAt: new Date(now.getTime() - 4 * 86400000).toISOString()
      },
      {
        id: "listing-drill", ownerId: "user-jevin", name: "Cordless Drill",
        description: "DeWalt 20V drill with battery and charger. Please return with all included accessories.",
        keywords: "drill tool repair", category: "Tools", value: 120, mode: "borrow",
        price: 0, deposit: 20, availability: "By arrangement", pickup: "SGW campus",
        image: "", status: "active", createdAt: new Date(now.getTime() - 2 * 86400000).toISOString()
      },
      {
        id: "listing-projector", ownerId: "user-manush", name: "4K Projector",
        description: "Portable Epson projector with remote, power cable and HDMI cable.",
        keywords: "projector video presentation", category: "Electronics", value: 600, mode: "rent",
        price: 12, deposit: 80, availability: "Evenings after 5pm", pickup: "Library entrance",
        image: "", status: "active", createdAt: now.toISOString()
      },
      {
        id: "listing-calculator", ownerId: "user-manush", name: "Graphing Calculator",
        description: "TI-84 Plus in good condition. Useful for exams and coursework.",
        keywords: "calculator math study", category: "Student essentials", value: 150, mode: "rent",
        price: 3, deposit: 0, availability: "By arrangement", pickup: "EV Building",
        image: "Photos/Calculator0.png", status: "active",
        createdAt: new Date(now.getTime() - 86400000).toISOString()
      }
    ],
    requests: [],
    bookings: [],
    transactions: [],
    disputes: []
  };
}

