import { makeId } from "../utils/html.js";
import { setDepositStatus } from "./transactionService.js";
import { getListingForBooking } from "./bookingService.js";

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
      depositStatus: booking.depositAmount ? "Pending review" : "No deposit",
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

export function resolveDispute(state, actorId, disputeId, resolution, depositSplit = {}) {
  const actor = state.users.find((user) => user.id === actorId);
  if (!actor || !["support", "admin"].includes(actor.role)) {
    throw new Error("Only authorized support staff can resolve disputes or release deposits.");
  }
  const dispute = state.disputes.find((entry) => entry.id === disputeId);
  if (!dispute || dispute.status === "Resolved") {
    throw new Error("This dispute is not available for resolution.");
  }
  const borrowerAmount = Math.max(0, Math.min(dispute.depositAmount, Number(depositSplit.borrowerAmount || dispute.depositAmount)));
  const ownerAmount = Math.round((dispute.depositAmount - borrowerAmount) * 100) / 100;
  dispute.status = "Resolved";
  dispute.resolution = String(resolution || "").trim().slice(0, 1200);
  dispute.depositSplit = { borrowerAmount, ownerAmount };
  dispute.resolvedAt = new Date().toISOString();
  dispute.resolvedBy = actorId;
  const booking = state.bookings.find((entry) => entry.id === dispute.bookingId);
  if (booking) {
    booking.status = "done";
    setDepositStatus(state, booking, "Held pending deposit decision");
  }
  return dispute;
}
