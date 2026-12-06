# BorrowIT QA Test Plan

## Scope and execution notes

This plan maps the application workflows and records what was actually tested. A `Pass` means the case was executed in the browser or in the dependency-free browser test runner. `Not Run` means the behavior exists or is testable but was not executed. `Blocked` means the feature cannot be exercised because the required product capability or external service is not implemented. No case is marked `Fail` after the fixes in this QA pass; defects found and corrected are recorded in [BORROWIT_QA_REPORT.md](./BORROWIT_QA_REPORT.md).

> Current update: the app now uses a Python/SQLite shared backend, 45 browser
> regression tests, centralized payment breakdowns, and one-month account
> deletion scheduling. Provider-backed identity and money movement remain external.

The app uses HTML, CSS, JavaScript ES modules, a Python API, and SQLite. The server is the shared source of truth; browser storage is a fallback and UI cache. The 45 focused browser tests run in an isolated page with in-memory fixtures; they do not use or overwrite the normal BorrowIT browser store.

Run the service tests without installing packages:

1. From the repository root, run `python server.py`.
2. Open `http://localhost:8000/tests/browser-test-runner.html`.
3. Confirm the page reports `45 passed, 0 failed`.
4. Run `python -m unittest tests/test_server.py` for backend smoke tests.

## Feature inventory and user journeys

| Area | Current behavior | Boundaries / unavailable behavior |
|---|---|---|
| Account access | Registration validates name, email, password, hashes passwords, and stores accounts in SQLite. Mandatory identity onboarding and manual/demo review are available. Login and logout are available. | Email and government identity providers remain external; password recovery requires provider configuration. |
| Listings | Verified accounts can create, edit, pause/reactivate, and soft-delete listings. Name, description, mode, prices, value, deposit, availability, and pickup are validated. Multiple-photo UI and cover-photo fields are supported. | Persisted availability calendars and shared server evidence storage remain. |
| Search | Browse supports text search, category, location, condition, price, mode, date, and sorting; owners do not see their own listings in Browse. | Geocoded distance and server-side paging remain optional enhancements. |
| Requests and bookings | A borrower requests dates; the listing owner can approve or decline. The service prevents own-listing requests, duplicate open requests, invalid dates, paused or disputed listings, and sequential overlap conflicts. Fees and deposits are estimates. | Cross-tab concurrent approvals are not atomic. Real payment and cancellation processing are unavailable. |
| Pickup | Approved requests use separate six-digit codes and per-person condition checklists. Rental activation requires both code confirmations and both checklists. Pickup may start early; a separate early-pickup agreement is not required. | Codes are in-memory/browser-shared data and have no expiry or payment-provider validation. Required evidence storage remains limited. |
| Active rental and return | Booking details show pickup/due times and a countdown. Return has a second code exchange, checklists, condition selection, dispute routing, and an estimated clean-return settlement. | Extensions, reminders, and real late-fee collection are unavailable. |
| Disputes | Participants can submit a dispute and local evidence; the case appears as pending review and is visible to the booking participants. | Staff review/resolution is intentionally unavailable until role-based support access exists. No funds are held or settled. |
| Transactions and profile | Participants see centralized rental, service-fee, deposit, late-fee, checkout-total, and owner-payout breakdowns; booking and transaction screens filter by participant. | Real payment, deposit, refund, and payout operations require a provider. |
| Offline and persistence | State survives reloads in the same browser and storage events refresh other open tabs. | Offline queue synchronization is local only; it does not sync to a service. Browser-restart and corrupt-store recovery were not exercised in this pass. |

### Journey map

1. **Guest to account:** Home → sign in or register → Identity Verification. Registered users remain unverified and cannot publish or request listings until a real verification path is available.
2. **Listing to booking:** Browse → item details → select dates → submit request → owner reviews Incoming Requests → approve (Booking Confirmed) or decline.
3. **Pickup to active rental:** Both participants open pickup → show their private codes in person → each confirms the other's code → each completes the pickup checklist → booking becomes active.
4. **Return to settlement:** Both participants open return → exchange new codes → each submits the return checklist → clean return records an estimate; a damage report opens a dispute and leaves the case pending review.
5. **Dispute:** Participant submits a category, description, and optional evidence → participants can view the case in My Disputes → staff resolution remains blocked.
6. **Owner listing management:** Owner dashboard → My Listings → create/edit/pause/reactivate/delete; incoming requests remain in the owner workflow.

## Test cases

### A. Account and identity

| Test ID | Module | Test Scenario | Preconditions | Test Steps | Expected Result | Actual Result | Status | Severity |
|---|---|---|---|---|---|---|---|---|
| AUTH-001 | Account | Register a valid account with mixed-case email | Isolated in-memory state | Register a name, valid email, and strong password | Email is normalized; password is hashed; new account is unverified | Browser test confirmed normalized email, hash, and unverified status | Pass | Medium |
| AUTH-002 | Account | Reject malformed email and weak password | Isolated in-memory state | Submit malformed email, short password, and password without a digit | Registration is rejected with validation errors | Browser test rejected invalid email and weak passwords | Pass | Medium |
| AUTH-003 | Account | Reject duplicate email, ignoring case | Account already exists | Register again using a case-variant email | Duplicate is rejected without creating a second account | Browser test rejected duplicate email | Pass | Medium |
| AUTH-004 | Account | Login with valid and invalid credentials | Account has a password hash | Authenticate with correct, then incorrect, password | Correct credentials authenticate; incorrect credentials do not | Browser test verified both outcomes | Pass | High |
| AUTH-005 | Account | Enforce verification gate for listing and booking | One verified and one unverified member | Attempt to save a listing and request an item as the unverified member | Both operations are rejected | Browser test confirmed both gates | Pass | High |
| AUTH-006 | Account | Prevent unauthenticated password reset | No recovery provider is configured | Open password recovery | No password-changing form is available; limitation is explained | Browser UI showed recovery unavailable and no form | Pass | High |
| AUTH-007 | Account | Logout and clear the active tab identity | Signed-in account | Select Log out; navigate to a protected route | Session is cleared and protected routes show sign-in | Browser UI redirected to sign-in, removed authenticated navigation, and showed the logout confirmation | Pass | Medium |
| AUTH-008 | Identity | Submit ID/selfie and verify pending, approved, and rejected states | Identity provider configured | Upload government ID and selfie; complete provider review | Status reflects provider response without implying an unperformed check | No identity provider or enabled document upload exists | Blocked | Critical |

### B. Item listing management

| Test ID | Module | Test Scenario | Preconditions | Test Steps | Expected Result | Actual Result | Status | Severity |
|---|---|---|---|---|---|---|---|---|
| LIST-001 | Listings | Create a valid rental listing | Verified owner | Save a listing with valid values and deposit | Listing is created as active with correct owner and values | Browser test created a valid listing | Pass | High |
| LIST-002 | Listings | Reject missing fields, negative price, zero rent, and missing required deposit | Verified owner | Submit each invalid listing variant | Each invalid listing is rejected with a clear error | Browser test covered these invalid values | Pass | High |
| LIST-003 | Listings | Prevent editing, pausing, or deleting another member's listing | Listing belongs to another member | Attempt each management operation as a different member | All unauthorized actions are rejected | Browser test confirmed edit, pause, and delete denials | Pass | High |
| LIST-004 | Listings | Pause, reactivate, and delete an owned listing | Listing belongs to current owner | Toggle twice, then soft-delete | Status changes are correct; deleted listing is not active | Browser test confirmed each state transition | Pass | Medium |
| LIST-005 | Listings | Validate image type, size, decode errors, and local preview | Browser file picker available | Upload valid and invalid image files | Invalid files are rejected; valid images preview locally | Not executed in this pass | Not Run | Medium |
| LIST-006 | Listings | Validate a date-based availability schedule | Listing has structured availability | Request dates outside all available intervals | Request is rejected before owner approval | Availability is free text and has no calendar model | Blocked | High |
| LIST-007 | Listings | Prevent unverified member from publishing | Member is newly registered | Submit a complete listing as unverified | Listing is not published | Browser test confirmed verification gate | Pass | High |
| LIST-008 | Listings | Prevent self-booking and requests against paused/deleted items | Owner has active and unavailable listings | Request own, paused, and deleted listings | Each request is rejected | Browser test covered all three cases | Pass | High |

### C. Search and discovery

| Test ID | Module | Test Scenario | Preconditions | Test Steps | Expected Result | Actual Result | Status | Severity |
|---|---|---|---|---|---|---|---|---|
| SEARCH-001 | Search | Search by keyword, category, and mode | Listings owned by multiple members | Apply text, category, and mode filters; search as owner | Results match filters and exclude own items | Browser test confirmed filter match and own-item exclusion | Pass | Medium |
| SEARCH-002 | Search | Verify listing details match the selected result | At least two listings exist | Open a result and compare name, category, location, and price | Details match the selected listing | Not executed in this pass | Not Run | Medium |
| SEARCH-003 | Search | Empty search and no-result state | Browse page available | Clear search, then enter a non-matching phrase | Empty query shows eligible listings; no-result query shows helpful empty state | Browser test confirmed no-match returns an empty result set; UI empty-state path not manually checked | Pass | Low |
| SEARCH-004 | Search | Search special characters and whitespace | Listings exist | Search punctuation, leading/trailing spaces, and mixed case | Search remains stable and returns only valid matches | Not executed in this pass | Not Run | Low |
| SEARCH-005 | Search | Filter by item location | Listings have different locations | Apply a location filter | Results are limited to the requested location | No location filter is implemented | Blocked | Medium |
| SEARCH-006 | Search | Combine sort and multiple filters | Browse supports filtering and sorting | Apply category, mode, query, and sort in sequence | Controls compose without stale or mismatched results | Compound sorting is not implemented and combination was not exercised | Not Run | Low |
| SEARCH-007 | Search | Verify responsive item cards and navigation | Desktop and narrow viewport | Browse listings at 390px and 1440px widths | Cards remain readable; navigation adapts; no horizontal overflow | Browser measured no horizontal overflow at both widths; mobile/desktop nav visibility matched viewport | Pass | Medium |

### D. Booking and request management

| Test ID | Module | Test Scenario | Preconditions | Test Steps | Expected Result | Actual Result | Status | Severity |
|---|---|---|---|---|---|---|---|---|
| BOOK-001 | Booking | Submit a valid request and verify status and estimate | Verified borrower; active listing | Select valid dates and submit request | Request is pending owner approval with correct cost estimate | Two-user browser flow submitted a request and showed Awaiting Owner Approval | Pass | High |
| BOOK-002 | Booking | Reject past pickup, same-day return, and reversed dates | Verified borrower | Submit each invalid date range | Invalid ranges are rejected | Browser test covered past and non-increasing dates | Pass | High |
| BOOK-003 | Booking | Prevent duplicate open request; allow another borrower to request | Two verified borrowers; one listing | Submit twice as first borrower, then submit same dates as second borrower | First duplicate is rejected; second member's request is allowed | Browser test confirmed both outcomes | Pass | High |
| BOOK-004 | Booking | Enforce owner-only approval and decline authorization | Pending request | Attempt approve/decline as borrower; approve as owner | Non-owner is rejected; owner can approve | Browser test confirmed denial and owner approval | Pass | Critical |
| BOOK-005 | Booking | Prevent overlapping confirmed dates and allow adjacent intervals | Existing approved booking | Request overlapping dates, then adjacent dates | Overlap is rejected; adjacent interval is accepted | Browser test confirmed half-open date boundary behavior | Pass | Critical |
| BOOK-006 | Booking | Resolve two overlapping pending requests | Two pending requests for same dates | Owner approves one | Other pending request is automatically declined with a reason | Browser test confirmed automatic decline | Pass | High |
| BOOK-007 | Booking | Owner rejects a pending request and listing remains requestable | Pending request | Owner declines; another borrower submits a new request | First request is declined; item remains available | Valid owner-decline path not executed | Not Run | Medium |
| BOOK-008 | Booking | Cancel before and after approval | Pending and approved bookings | Borrower attempts cancellation in both states | Status and any consequences follow cancellation policy | Cancellation is not implemented | Blocked | High |
| BOOK-009 | Booking | Verify rent/free-borrow mode, fee, service fee, deposit, and total | Rental and free listings | Submit both request modes and compare totals | Calculations are consistent; deposit is shown as not processed | Browser test verified rental fee, 10% service fee/minimum, deposit, and free service fee | Pass | High |
| BOOK-010 | Booking | Enforce weekday-only listing availability | Listing availability says weekdays | Submit a weekend pickup, then a weekday pickup | Weekend is rejected; weekday is accepted | Browser UI rejected Sunday pickup and accepted a weekday request | Pass | Medium |
| BOOK-011 | Booking | Handle simultaneous conflicting approvals across tabs | Two open overlapping requests; two owner sessions | Approve both at nearly the same time | At most one overlapping booking is confirmed | LocalStorage updates are not an atomic server transaction; race was not safely reproducible | Blocked | Critical |

### E. Item unavailability after approval

| Test ID | Module | Test Scenario | Preconditions | Test Steps | Expected Result | Actual Result | Status | Severity |
|---|---|---|---|---|---|---|---|---|
| UNAVAIL-001 | Unavailability | Owner pauses an approved item and notifies affected borrowers | Owner has one or more upcoming approved bookings | Submit a reason and choose Pause Item and Notify Borrower | Listing pauses; affected pickups are held; borrowers see the reason; new requests are rejected | Service test and two-user browser flow confirmed pause, borrower notice, and blocked pickup/new request | Pass | Critical |
| UNAVAIL-002 | Unavailability | Owner cancels an approved booking and records its full refund estimate | Approved booking has a transaction | Start pickup codes, submit a reason, choose Cancel Booking, confirm | Pickup codes are revoked; booking/request are retained as canceled; rental, service fee, and deposit amounts are recorded separately with refund status Pending/Not yet refunded | Service test and browser flow confirmed cancellation and full estimate; no money was charged or refunded | Pass | Critical |
| UNAVAIL-003 | Unavailability | Block new and pending requests during dispute review while isolating prior funds | Previous booking is disputed; later booking is approved; another request is pending | Open the item directly, search for it, submit a new request, approve the pending request, then cancel the later booking | Item is hidden from search and request form; direct requests fail; pending approval is declined; earlier dispute and deposit remain unchanged; only the canceled booking receives a refund record | Browser test confirmed browse, direct-item, request, approval, cancellation, and prior-dispute isolation behavior | Pass | Critical |
| UNAVAIL-004 | Unavailability | Resolve an item issue and resume other paused approved bookings | Multiple approved bookings were marked unavailable | Owner reactivates the listing after resolving the issue | Listing issue is marked resolved; uncanceled bookings return to approved; canceled records stay canceled | Browser test confirmed reactivation and restoration of remaining approved bookings | Pass | High |

### F. Pickup and handover

| Test ID | Module | Test Scenario | Preconditions | Test Steps | Expected Result | Actual Result | Status | Severity |
|---|---|---|---|---|---|---|---|---|
| PICKUP-001 | Pickup | Generate six-digit codes; reject wrong and reused codes | Approved booking on/after pickup date | Start exchange; submit wrong code, correct code, then reuse | Codes are six digits; wrong and repeated confirmations are rejected | Browser service test verified format, wrong-code denial, and one-time confirmation | Pass | High |
| PICKUP-002 | Pickup | Reject nonparticipant and one-sided handover | Approved booking | Submit code as unrelated member; confirm only one party | Nonparticipant is rejected; rental stays inactive until both parties confirm | Browser service test confirmed authorization and state gate | Pass | Critical |
| PICKUP-003 | Pickup | Prevent handover before owner approval | Pending request | Attempt to start pickup exchange | No code is generated and rental cannot start | Browser service test confirmed pending status is rejected | Pass | Critical |
| PICKUP-004 | Pickup | Allow early pickup and require both participant codes | Approved future booking | Start pickup before pickup date | No separate agreement button is required; both private codes still authorize handover | Automated/browser tests confirm early pickup starts normally and remains gated by both code confirmations | Pass | High |
| PICKUP-005 | Pickup | Require both parties to complete all pickup checks | Both codes confirmed | Submit incomplete checklist, then complete each participant checklist | Incomplete checklist is rejected; rental activates only after both complete | Browser test confirmed checklist gate and active transition | Pass | High |
| PICKUP-006 | Pickup | Verify pickup photos and required-photo policy | Both participants can access pickup form | Upload valid evidence and attempt submission without photos | Evidence is stored locally; photo requirement matches policy | Photos are optional; upload behavior was not exercised | Not Run | Medium |
| PICKUP-007 | Pickup | Reject expired pickup code | Code generated earlier | Wait past expiry and submit code | Expired code is rejected and exchange can be restarted safely | Codes have no expiry timestamp or expiration workflow | Blocked | High |

### G. Active rental

| Test ID | Module | Test Scenario | Preconditions | Test Steps | Expected Result | Actual Result | Status | Severity |
|---|---|---|---|---|---|---|---|---|
| RENTAL-001 | Rental | Show active item, pickup, due time, and remaining time | Pickup handover completed | Open active booking | Active status, pickup/due details, and countdown are visible | Browser flow showed active status, timestamps, and countdown | Pass | Medium |
| RENTAL-002 | Rental | Calculate late fee at exact and overdue boundaries | Rental has rate and deadline | Calculate return at deadline and after one started 24-hour period | Fee is zero at deadline and increments consistently after it | Automated return-settlement boundary tests passed for one late day | Pass | High |
| RENTAL-003 | Rental | Request an extension | Active rental | Attempt to extend due date | Extension follows owner approval and does not create overlap | Extension is not implemented | Blocked | Medium |
| RENTAL-004 | Rental | Send due-date and overdue reminders | Active rental approaches due date | Wait for reminder schedule | Borrower and owner receive reminders | Notifications/reminders are not implemented | Blocked | Low |
| RENTAL-005 | Rental | Preserve active rental state across refresh and another tab | Active booking stored locally | Reload/open a second tab and revisit booking | Booking remains active and participant identity remains tab-scoped | Browser workflow observed local updates across tabs and retained booking state | Pass | Medium |

### H. Return and settlement

| Test ID | Module | Test Scenario | Preconditions | Test Steps | Expected Result | Actual Result | Status | Severity |
|---|---|---|---|---|---|---|---|---|
| RETURN-001 | Return | Generate and confirm separate return codes | Active rental | Start return; each participant confirms the other code | Return code pair is separate from pickup; both confirmations unlock checklist | Two-user browser flow completed return-code exchange | Pass | High |
| RETURN-002 | Return | Require all checks for an ordinary clean return | Active rental; no condition dispute | Submit incomplete checks, then both complete all checks | Incomplete checklist is rejected; return can settle only after both confirmations | Automated test confirmed the two-party checklist and settlement sequence | Pass | Critical |
| RETURN-003 | Return | Prevent settlement before both return checklists | Return exchange started | Attempt settlement after zero or one checklist confirmation | Booking and deposit remain unsettled | Automated test confirmed settlement guard | Pass | Critical |
| RETURN-004 | Return | Allow incomplete return checklists after owner reports damage | Return exchange confirmed; owner selects damage | Owner and borrower submit partial checks | Save/confirm remains available; every unchecked item is visibly marked for review; dispute remains open | Service and two-user UI tests confirmed both roles can submit with warnings and no funds are processed | Pass | High |
| RETURN-005 | Return | Upload return photos and test missing-photo policy | Return exchange confirmed | Upload valid/invalid photos; submit without photos | Photo evidence follows the documented policy | Photo input is optional; image-upload flow was not exercised | Not Run | Medium |
| RETURN-006 | Return | Calculate early and late return adjustments | Rental fee and timestamps available | Return early, on time, and late | Estimates use booked days, early adjustment, and late fee rules | Automated test confirmed early-day adjustment and one late day | Pass | High |
| RETURN-007 | Return | Verify deposit, refund, and payout are not represented as processed | Clean return or dispute | Open booking and transaction details | No money movement is claimed without a payment provider | Browser flow and service tests show Not yet paid, Not collected, Held, or Pending settlement; no funds are charged, held, or refunded | Pass | Critical |
| RETURN-008 | Return | Reject reuse of a return code | Return code exchange completed | Submit the same participant confirmation again | A previously confirmed code cannot be reused | Pickup reuse was tested; return-specific replay was not executed | Not Run | High |

### I. Disputes and user safety

| Test ID | Module | Test Scenario | Preconditions | Test Steps | Expected Result | Actual Result | Status | Severity |
|---|---|---|---|---|---|---|---|---|
| DISPUTE-001 | Disputes | Submit a dispute with description and evidence | Participant booking exists | Open dispute, submit category, description, and evidence | Case is recorded with participant IDs and pending-review deposit status | Browser service test confirmed evidence and pending-review state | Pass | High |
| DISPUTE-002 | Disputes | Reject an empty dispute description | Participant booking exists | Submit dispute without a description | Submission is rejected with a clear validation message | Not executed in this pass | Not Run | Medium |
| DISPUTE-003 | Disputes | Prevent nonparticipants from viewing a participant dispute | Dispute exists | Open My Disputes as an unrelated member | Dispute details are not shown | Filtering path was not exercised in the browser | Not Run | High |
| DISPUTE-004 | Disputes | Prevent member self-resolution without support authorization | Dispute exists | Open dispute review as a regular member | No review or resolution controls are available | Browser UI showed the feature unavailable and no decision controls | Pass | Critical |
| DISPUTE-005 | Disputes | Keep deposit unprocessed while dispute is open | Dispute exists | Inspect booking and transaction status | Deposit remains pending review; payment remains not processed | Service and browser tests confirmed pending-review/not-processed labels | Pass | Critical |
| DISPUTE-006 | Disputes | Record authorized staff decision and close case | Authorized support role and policy configured | Review evidence; record decision | Decision is auditable and settlement follows return/dispute policy | No support-role model or secure dispute-resolution service exists | Blocked | Critical |

### J. Security, history, and profile

| Test ID | Module | Test Scenario | Preconditions | Test Steps | Expected Result | Actual Result | Status | Severity |
|---|---|---|---|---|---|---|---|---|
| SECURITY-001 | Security | Block another user from viewing booking and receipt details | Booking and transaction exist | Request booking and receipt as unrelated user | Private details are not rendered | Browser service tests confirmed both views deny access | Pass | Critical |
| SECURITY-002 | Security | Block unauthorized listing edits and deletes | Listing belongs to another member | Attempt listing operations with foreign owner ID | All writes are rejected | Browser service test confirmed ownership enforcement | Pass | Critical |
| SECURITY-003 | Security | Block unauthorized request approval | Pending request belongs to a different owner | Attempt approval as borrower | Approval is rejected | Browser service test confirmed owner check | Pass | Critical |
| SECURITY-004 | Security | Prevent account password change without ownership verification | No recovery provider exists | Open password recovery while signed out | No password update action is exposed | Browser UI confirmed there is no password form | Pass | High |
| SECURITY-005 | Security | Prevent unprivileged dispute decisions | Member is not a support agent | Open dispute review | Review/decision controls are unavailable | Browser UI confirmed no decision controls; staff workflow is disabled | Pass | Critical |
| SECURITY-006 | Security | Enforce server-side authorization and concurrent writes | Production backend available | Tamper IDs/amounts and race requests across users | Server rejects unauthorized changes and serializes conflicts | No backend or server-side authorization exists | Blocked | Critical |
| HISTORY-001 | History | Filter bookings and transactions to participants | Multiple bookings/transactions exist | Query history as borrower, owner, and unrelated member | Each participant sees only their own related rows | Browser service tests confirmed participant filtering | Pass | High |
| HISTORY-002 | History | Inspect transaction details and final estimate | Booking has a transaction | Open transaction history and receipt | Fee breakdown is consistent and states remain honest | Browser flow showed the centralized rental-charge/deposit/settlement breakdown and pending statuses | Pass | Medium |
| HISTORY-003 | Profile | Edit profile and validate missing/invalid fields | Signed-in account | Update name/email with valid and invalid values | Profile saves only valid fields | Profile editing is not implemented | Blocked | Medium |
| HISTORY-004 | Profile | Prevent access to another member's profile details | Multiple accounts exist | Request another member's profile | Private account data is not exposed | No public profile-view feature exists; route-level test not applicable | Blocked | High |
| HISTORY-005 | Transactions | Render payment and deposit statuses as separate key/value rows | Transaction exists | Open Transactions | Payment and deposit statuses appear as distinct, readable rows | Browser test confirmed separate summary rows and no concatenated status string | Pass | Low |

### K. State, regression, and end-to-end workflows

| Test ID | Module | Test Scenario | Preconditions | Test Steps | Expected Result | Actual Result | Status | Severity |
|---|---|---|---|---|---|---|---|---|
| STATE-001 | State | Open app with an empty store | Fresh isolated origin | Open home page | App loads without errors and shows guest navigation | Fresh-origin browser smoke test passed | Pass | Medium |
| STATE-002 | State | Persist request and booking across tabs/reload | Two browser tabs, two seeded members | Submit request, approve in second tab, return to borrower tab | Local state updates in both tabs and survives reload | Two-user browser workflow confirmed local persistence and storage-event refresh | Pass | High |
| STATE-003 | State | Recover from malformed or incomplete stored state | Isolated browser store | Inject malformed JSON and incomplete shape; reload | Invalid data is handled explicitly without corrupting app state | Not executed in this pass | Not Run | Medium |
| STATE-004 | State | Verify state after a full browser restart | Completed local booking | Close and reopen browser, authenticate, inspect history | Local data remains available and account session behavior is correct | Browser restart was not executed | Not Run | Medium |
| E2E-001 | End-to-end | Successful borrowing through active rental | Borrower and owner accounts; available listing | Request → owner approval → two codes → both pickup checklists | Booking becomes active only after both participants confirm | Browser E2E completed request, owner approval, private code exchange, and both checklists | Pass | Critical |
| E2E-002 | End-to-end | Clean return through transaction history | Active rental with no dispute | Two return codes → both return checklists → settlement → receipt | Booking completes; estimated transaction is visible; no funds are claimed as processed | Browser E2E completed return and displayed Not yet paid/Not collected/Pending settlement statuses | Pass | Critical |
| E2E-003 | End-to-end | Owner rejects a request and other borrowers can request | Pending owner request | Decline request; submit another eligible request | First request is declined; item is available to other users | Service-level owner rejection path was not executed end-to-end | Not Run | Medium |
| E2E-004 | End-to-end | Two customers request the same dates | Two borrower accounts; one listing | Submit both; owner approves one | One booking is confirmed; overlapping pending request is declined | Automated test confirmed sequential conflict handling; cross-tab race remains blocked | Pass | Critical |
| E2E-005 | End-to-end | Damaged item with incomplete checklists and dispute | Active rental; both participants | Owner marks damage and saves partial checklist; borrower submits partial checklist | Unchecked items are warnings; both can confirm; dispute stays open and no deposit is released | Browser E2E confirmed both forms remain actionable and dispute remains pending review | Pass | Critical |

