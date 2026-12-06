# BorrowIT Requirement Implementation Status

Status legend: **Complete**, **Partial**, **Not Implemented**, or **Blocked**.
The browser service suite has 45 executed tests and passed 45/45 after cache refresh. The backend endpoint suite has 6 executed tests and passed 6/6.

Payment summaries use the shared `calculatePaymentBreakdown` logic. Refundable
deposits are not owner income, and pending payment/deposit/payout states are
described honestly.

Latest UI verification: mobile 390×844 and desktop 1366×768 were opened in-browser. Both reported no horizontal overflow after the browse/header fixes. The 390px header displayed the notification, avatar, and navigation toggle; the desktop header displayed the desktop navigation, avatar, notification bell, and logout.

| ID | Priority | Release | Previous D4 status | Current status | Files/modules | Test performed | Remaining work/external dependency |
|---|---|---|---|---|---|---|---|
| A1 | Must | V1.1 beta | Complete | Complete | `server.py`, `authService.js`, `storageService.js`, `Login.js`, `Register.js`, `PasswordReset.js` | Browser AUTH-001 to 006; API login smoke check | Email recovery provider still external |
| A2 | Must | V1.1 beta | Partial/simulated | Partial | `Verification.js`, `server.py` | AUTH-005; mock identity and reviewer endpoint tests | Mock/manual review implemented; government provider credentials and encrypted document storage remain external |
| A3 | Must | V1.2 (Must now) | Missing | Partial | `server.py`, `paymentService.js`, `Profile.js` | Controlled test-card API smoke tests | Real provider credentials and hosted components remain required; fake simulated tokens only |
| A4 | Should | V1.2 | Missing | Partial | `Profile.js`, `main.js`, `server.py`, `storageService.js` | Account deletion API smoke coverage | Profile edit and obligation-checked one-month server deletion request implemented; final anonymization job remains |
| B1 | Must | V1.1 beta | Partial | Partial | `CreateListing.js`, `ItemDetails.js`, `listingService.js` | LIST-001 to 004; 45-test browser suite | Multiple-photo UI, cover/reorder-ready image arrays, both mode and category condition implemented; server image persistence and availability calendar remain |
| B2 | Must | V1.1 beta | Complete | Complete | `CreateListing.js`, `listingService.js`, `constants.js` | LIST-001/002 | Provider deposit hold remains external |
| B3 | Should | V1.2 | Missing | Not Implemented | — | Requirement audit | Implement geocoding/radius/custom-location filtering |
| B4 | Must | V1.1 beta | Complete | Complete | `MyListings.js`, `listingService.js`, `main.js` | LIST-003/004 | No remaining core logic |
| C1 | Must | V1.1 beta | Complete | Complete | `BrowseItems.js`, `listingService.js` | SEARCH-001 | Shared service data via SQLite |
| C2 | Should | V1.2 | Missing | Partial | `BrowseItems.js`, `listingService.js`, `main.js` | SEARCH-001; browser 390×844 and 1366×768 checks | Optional date/location/price/condition/category/mode/search/sort UI implemented; browse no-date root fixed; geolocation precision remains |
| C3 | Should | V1.2 | Missing | Partial | `Messages.js`, `server.py`, `main.js` | API messaging smoke coverage; mobile conversation layout | Gmail-like conversation layout, recipient lookup and unread indicators implemented; attachments/real-time delivery remain |
| D1 | Must | V1.1 beta | Complete | Complete | `ItemDetails.js`, `bookingService.js`, `main.js` | BOOK-001/003 | Payment amount provider confirmation external |
| D2 | Must | V1.1 beta | Complete | Complete | `bookingService.js` | BOOK-002 | Concurrent database transactions should use transactional locks |
| D3 | Must | V1.1 beta | Partial | Complete | `OwnerRequests.js`, `bookingService.js` | BOOK-004/006 | Requester rating can be added after review system |
| D4 | Must | V1.1 beta | Complete | Complete | `bookingService.js`, `listingService.js` | BOOK-005/006 | Concurrent server-side transaction locking pending |
| D5 | Should | V1.2 | Missing | Partial | `BookingDetails.js`, `bookingService.js`, `server.py` | UNAVAIL-002 | Owner cancellation/refund estimates implemented; borrower cancellation and provider refund execution remain |
| D6 | Should | V1.2 | Missing | Partial | `bookingService.js`, `server.py`, `Profile.js` | Server scheduler smoke check | In-app/server-captured notifications and scheduler implemented; SMTP and confirmed provider delivery remain external |
| E1 | Must | V1.1 beta | Complete | Complete | `bookingService.js`, `Checklist.js`, `Pickup.js` | PICKUP-001/002/005 | Provider-independent secure random codes |
| E2 | Must | V1.1 beta | Missing/partial | Partial | `constants.js`, `Checklist.js`, `bookingService.js`, `offlineSyncService.js` | RETURN-005; browser suite | Category-specific labels and required photo submission implemented; timestamps, server evidence persistence and conflict synchronization remain |
| E3 | Must | V1.1 beta | Complete/simulated | Blocked | `paymentService.js`, `transactionService.js`, `server.py` | PICKUP-004 | Stripe/card deposit-hold confirmation |
| F1 | Must | V1.1 beta | Complete | Complete | `ActiveRental.js`, `BookingDetails.js`, `bookingService.js` | RENTAL-001/RETURN-001 | — |
| F2 | Should | V1.2 | Missing | Partial | `server.py`, `Profile.js` | Server notification scheduler test | Server-generated due-soon, pickup and overdue events implemented; email delivery/preferences need provider setup |
| F3 | Could | V1.2 | Missing | Partial | `ActiveRental.js`, `BookingDetails.js`, `server.py` | Extension API implementation | Borrower request and owner approval/rejection implemented; payment recalculation can be enhanced |
| F4 | Should | V1.1 beta | Partial | Partial | `paymentService.js`, `ActiveRental.js`, `Receipt.js`, `server.py` | RETURN-002; DEFECT-003 | Late-fee formula and owner payout included; provider deposit claim remains external |
| G1 | Must | V1.1 beta | Complete | Complete | `Return.js`, `Checklist.js`, `bookingService.js` | RETURN-001/004/005 | Shared evidence sync external |
| G2 | Must | V1.1 beta | Complete | Complete | `Return.js`, `disputeService.js`, `main.js` | RETURN-005/DISPUTE-001 | Support resolution provider remains external |
| G3 | Must | V1.1 beta | Complete/simulated | Blocked | `paymentService.js`, `transactionService.js`, `server.py` | DEFECT-003/RETURN-001 | Deposit release and owner payout provider |
| G4 | Should | V1.1 beta | Complete | Complete | `TransactionHistory.js`, `Receipt.js`, `transactionService.js` | HISTORY-005/RETURN-001 | Real provider receipts external |
| H1 | Should | V1.2 | Missing | Partial | `BookingDetails.js`, `Profile.js`, `ItemDetails.js`, `server.py` | Review API implementation | Completed-transaction ratings/reviews and duplicate prevention implemented; optional photos remain |
| H2 | Should | V1.2 | Missing | Partial | `server.py`, `Profile.js`, `ItemDetails.js` | Review report endpoint | Visibility/reporting implemented; authorized moderator controls need UI |
| H3 | Could | V1.2 | Missing | Not Implemented | — | Rating subsystem required |
| I1 | Must | V1.1 beta | Complete/simulated | Complete | `Disputes.js`, `disputeService.js`, `bookingService.js` | DISPUTE-001/RETURN-005 | Provider deposit hold is external |
| I2 | Won't | — | Not built | Not Implemented | `Disputes.js`, `disputeService.js` | DISPUTE-002/DEFECT-005 | Won't: no support-agent split-decision UI; authorized support resolution guard only |
| I3 | Could | V1.2/future | Missing | Not Implemented | — | Requirement audit | Reporting/blocking backend |
| I4 | Won't | — | Not built | Not Implemented | — | Requirement audit | Won't: advertising feed intentionally absent |
