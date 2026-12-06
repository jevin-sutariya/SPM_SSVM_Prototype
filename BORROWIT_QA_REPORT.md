# BorrowIT QA Report

> Current implementation update: BorrowIT now has a shared SQLite-backed server,
> mandatory identity onboarding, mock card tokenization, notifications, messaging,
> and centralized rental payment calculations. The current browser regression suite
> contains 45 tests.

## 1. Application overview

BorrowIT is a campus borrowing and rental marketplace built with HTML, CSS, JavaScript ES modules, Python, and SQLite. It supports account registration and login, item listings and search, booking requests and owner decisions, two-party pickup/return checklists, participant disputes, mock payment summaries, and transaction estimates.

The server is the shared source of truth for application data. Browser storage is retained only as a fallback and UI cache, not as the authoritative payment or booking database. There is no government identity verification provider or real payment processor. The UI presents payment and deposit values as estimates and pending states; it does not charge, authorize, transfer, hold, or refund real funds.

## 2. Features tested

- Account registration, duplicate/invalid credentials, authentication, logout, and verification gates.
- Listing creation and validation, ownership checks, status changes, and search filters.
- Booking date, duplicate-request, owner authorization, overlap, cost, and service-fee rules.
- Owner item-unavailability reports after approval, borrower notices, pickup cancellation, refund estimates, and issue resolution.
- Six-digit handover codes, participant authorization, pickup-date gates, checklists, and active-rental transition.
- Return checklists, clean settlement prerequisites, early/late estimates, and damaged-item dispute handling.
- Transaction and booking privacy, honest payment/deposit status, and unavailable unprivileged recovery/review controls.
- Empty-store, cross-tab state updates, current responsive layout, and transaction status spacing.
- End-to-end request → approval → pickup → active rental and clean/damaged return journeys.

The 45 automated browser tests are in [tests/browser-test-runner.js](./tests/browser-test-runner.js) and run from [tests/browser-test-runner.html](./tests/browser-test-runner.html). They use isolated in-memory state and do not alter normal BorrowIT browser data. Additional cases in [BORROWIT_TEST_PLAN.md](./BORROWIT_TEST_PLAN.md) record manual browser executions, unexecuted cases, and blocked capabilities.

## 3. Test summary

| Metric | Result |
|---|---:|
| Current browser automated tests | 45 |
| Browser failures | 0 |
| Backend smoke tests | 6 |
| Backend failures | 0 |
| Automated browser tests | 45 passed, 0 failed |
| Critical bugs remaining | 0 confirmed logic/security defects after fixes |
| High-severity bugs remaining | 0 confirmed logic/security defects after fixes |
| Bugs fixed / requested workflow | 8 issue groups / 1 workflow implemented |

The automated suite is 45 passed, 0 failed. Blocked cases are not counted as passes. No unexecuted case is marked as passed.

## 4. Critical and high-severity findings

No confirmed critical or high-severity logic/security defects remain from the cases executed in this QA pass. However, several launch-critical capabilities remain unavailable; these are product and infrastructure gaps, not verified passing behavior:

- **Identity:** no government-ID/selfie provider or review workflow. New accounts remain unverified and cannot publish or request.
- **Payments:** no payment method, deposit authorization, charge, refund, payout, or actual late-fee collection.
- **Production concurrency:** the SQLite server enforces several authorized API boundaries, but cross-user atomic booking approval and every legacy browser-state write still require final server-operation hardening.
- **Dispute resolution:** staff review and settlement actions are disabled because a secure staff role and audit trail are absent.
- **Concurrency:** simultaneous approvals across tabs/devices cannot be guaranteed atomic.

These gaps mean BorrowIT is appropriate for local evaluation, not for accepting real identity documents or real rental payments.

## 5. Root causes and fixes implemented

| Issue group | Root cause | Fix |
|---|---|---|
| Booking privacy and exchange authorization | Booking actions needed explicit participant, owner, workflow-phase, and status checks. | Added participant/owner checks and gated pickup/return exchanges to eligible booking states. |
| Pickup validity and replay | A separate early-pickup agreement was unnecessary because the in-person code exchange is the authorization point. | Removed early-pickup agreement gating and retained duplicate code confirmations; early pickup starts through the normal participant-code workflow. |
| Return settlement | Clean settlement could be initiated before both participants completed their return confirmation. | Require both return confirmations before clean settlement. |
| Same-route return navigation | Starting a return while already on the booking route did not always trigger a render. | Rerender after a same-route return transition. |
| Damaged-item checklist | A damaged return still required every checklist box, and the borrower’s final confirmation could appear to open a second dispute. | Allow incomplete checklists for both participants after damage is reported, show “Needs review” warnings, keep confirmation enabled, and preserve the existing dispute state. |
| Password recovery | A local password reset could change an account without proving account ownership. | Removed the password-changing form until a secure recovery provider is available. |
| Dispute review | Any signed-in member could reach review actions without a staff authorization model. | Removed review/decision controls and explained that review is unavailable until secure support access exists. |
| Transaction status presentation | Payment and deposit status labels were rendered as inline text pairs. | Centralized rental fee, service fee, deposit, late fee, checkout total, and owner payout in `calculatePaymentBreakdown`; updated Transactions, Booking Details, Active Rental, and Receipt to use consistent lifecycle labels. |
| Item unavailable after approval | Approved bookings had no owner action to hold pickup, preserve a reason, or cancel the affected reservation without altering a separate dispute. | Added owner-only pause/notify and cancel actions, borrower-visible status messages, per-booking refund estimates, and owner-controlled issue resolution. |

The fixes preserve local booking and checklist functionality while avoiding claims that external identity checks or money movement have occurred.

## 6. Blocked, unimplemented, and untested behavior

### Blocked by missing capabilities

- Identity-document upload and provider-backed pending/verified/rejected status.
- Calendar-based availability validation, cancellation policy, rental extensions, and scheduled reminders.
- Expiring handover codes and provider/server-side validation.
- Authorized staff dispute resolution and settlement.
- Backend authorization, tamper-resistant amounts, atomic multi-user booking operations, and cross-device persistence.
- Profile editing and a private public-profile route.
- Location filtering and compound sorting.

### Not run in this pass

- Image upload type/size/decode validation and return-photo policy.
- Valid owner decline flow and its end-to-end availability follow-up.
- Special-character search and sorting combinations.
- Return-code replay specifically (pickup-code replay was tested).
- Empty dispute-description validation and nonparticipant dispute visibility.
- Corrupt-store recovery and a full browser restart persistence check.

The full case-by-case record, including actual outcomes and severity, is in [BORROWIT_TEST_PLAN.md](./BORROWIT_TEST_PLAN.md).

## 7. Regression test results

- Dependency-free browser suite: **45 passed, 0 failed**.
- Successful borrowing: request submitted, owner approval, two-party pickup exchange, both pickup checklists, and active rental verified.
- Clean return: two-party return exchange and checklists completed; final transaction continued to report payment and deposit as not yet paid/not collected.
- Damaged return: owner and borrower both submitted incomplete checklists; unchecked items showed warnings, the save/confirm action stayed available, and the dispute remained open without releasing funds.
- Item unavailability: manually approved a booking, paused the item with a reason, verified the borrower notice, then canceled the booking and checked its separate full-refund estimate. The amount is labeled **Pending/not yet refunded** because no payment provider is connected.
- Dispute hold: automated coverage confirms listings with an unresolved related dispute are hidden from search, direct item requests are unavailable, new requests are rejected, and pending approvals are declined. Reactivation is blocked until the dispute is resolved.
- Prior dispute isolation: automated test confirmed cancellation of a later booking does not mutate the earlier borrower's dispute or pending deposit.
- Transaction UI: payment and deposit status now appear in distinct rows, with no concatenated labels.
- Responsive layout: no horizontal overflow observed at 390px mobile and 1440px desktop widths.
- Logout: active navigation was removed and the app returned to the sign-in screen.

## 8. Overall quality assessment

The core local workflow is substantially more reliable and communicates its limitations honestly. The tested request, approval, pickup, clean return, damaged return, and transaction-display paths behaved as expected after fixes.

BorrowIT is **not production-ready for real campus rentals** until a backend, secure identity verification, payment processing, server-side authorization, atomic booking conflict handling, and authorized dispute operations are implemented. The current version can support a realistic UI evaluation with local data while clearly showing that identity and payment services are not connected.

