import { makeId } from "../utils/html.js";
import { setDepositStatus } from "./transactionService.js";
import { getBooking, getListingForBooking } from "./bookingService.js";

export function openDispute(state, booking, category, description, evidence = []) {
  let dispute = state.disputes.find((entry) => entry.bookingId === booking.id && entry.status !== "Resolved");
  if (!dispute) {
    const listing = getListingForBooking(state, booking);
    dispute = {
      id: makeId("dispute"),
      bookingId: booking.id,
      itemName: listing.name,
      borrowerId: booking.borrowerId,
      ownerId: booking.ownerId,
      category,
      description,
      evidence: [...(booking.pickupEvidence || []), ...(booking.returnEvidence || []), ...evidence],
      pickupChecklist: booking.pickupChecks || {},
      returnChecklist: booking.returnChecks || {},
      depositAmount: booking.depositAmount,
      depositStatus: booking.depositAmount ? "Held pending review" : "No deposit",
      status: "Open",
      resolution: "",
      createdAt: new Date().toISOString()
    };
    state.disputes.unshift(dispute);
  } else {
    dispute.evidence = [...new Set([...dispute.evidence, ...evidence])];
  }
  if (booking.status !== "disputed") booking.disputedFromStatus = booking.status;
  booking.status = "disputed";
  setDepositStatus(state, booking, dispute.depositStatus);
  return dispute;
}

export function reviewDispute(dispute) {
  if (!dispute || dispute.status === "Resolved") throw new Error("This dispute is not available for review.");
  dispute.status = "Under Review";
}

export function resolveDispute(state, disputeId, outcome) {
  const dispute = state.disputes.find((item) => item.id === disputeId);
  if (!dispute || dispute.status === "Resolved") throw new Error("This dispute is no longer open.");
  const booking = getBooking(state, dispute.bookingId);
  if (!booking) throw new Error("The disputed booking could not be found.");

  dispute.status = "Resolved";
  dispute.resolution = outcome === "release"
    ? "Resolved — simulated deposit release"
    : "Resolved — deposit marked withheld after review";
  dispute.depositStatus = !dispute.depositAmount ? "No deposit"
    : outcome === "release" ? "Released (simulated)" : "Withheld after review (simulated)";
  booking.status = "done";
  booking.settledAt = new Date().toISOString();
  setDepositStatus(state, booking, dispute.depositStatus);

  const transaction = state.transactions.find((item) => item.bookingId === dispute.bookingId);
  if (transaction) {
    transaction.depositRefund = outcome === "release" ? dispute.depositAmount : 0;
    transaction.depositReleaseStatus = dispute.depositStatus;
    if (outcome === "release") {
      const rentalFee = transaction.finalRentalFee ?? transaction.rentalFee;
      const commission = transaction.finalServiceFee ?? transaction.serviceFee;
      transaction.ownerPayoutAmount = Math.max(0, Math.round((rentalFee - commission) * 100) / 100);
      transaction.ownerPayoutStatus = "Paid to owner's bank after dispute resolution (simulated)";
      transaction.platformCommission = commission;
    } else {
      transaction.ownerPayoutAmount = 0;
      transaction.ownerPayoutStatus = "Held pending dispute resolution (simulated)";
      transaction.platformCommission = transaction.finalServiceFee ?? transaction.serviceFee;
    }
    transaction.paymentStatus = "Simulated dispute resolution (no actual transfer)";
  }
  return dispute;
}
