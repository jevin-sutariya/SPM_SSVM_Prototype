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
