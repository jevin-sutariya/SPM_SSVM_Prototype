import { DAY_MS, SERVICE_FEE_RATE } from "../utils/constants.js";
import { makeId } from "../utils/html.js";
import { setDepositStatus } from "./transactionService.js";

export function serviceFee(rentalFee) {
  return rentalFee > 0 ? Math.max(1, Math.round(rentalFee * SERVICE_FEE_RATE * 100) / 100) : 0;
}

export function createTransaction(state, booking, listing) {
  const existing = state.transactions.find((transaction) => transaction.bookingId === booking.id);
  if (existing) return existing;
  const transaction = {
    id: makeId("txn"),
    bookingId: booking.id,
    listingId: booking.listingId,
    itemName: listing.name,
    borrowerId: booking.borrowerId,
    ownerId: booking.ownerId,
    pickupDate: booking.pickupDate,
    returnDate: booking.returnDate,
    rentalFee: booking.rentalFee,
    serviceFee: booking.serviceFee,
    depositAmount: booking.depositAmount,
    paymentStatus: "Simulated charge recorded",
    depositStatus: booking.depositAmount ? "Held (simulated)" : "No deposit",
    rentalChargeStatus: "Pending pickup confirmation",
    depositHoldStatus: booking.depositAmount ? "Hold pending pickup confirmation" : "No deposit",
    finalRentalFee: booking.rentalFee,
    finalServiceFee: booking.serviceFee,
    rentalRefund: 0,
    serviceFeeRefund: 0,
    lateFee: 0,
    depositRefund: 0,
    depositReleaseStatus: "Pending return confirmation",
    ownerPayoutAmount: 0,
    ownerPayoutStatus: "Pending return confirmation",
    platformCommission: 0,
    createdAt: new Date().toISOString()
  };
  state.transactions.unshift(transaction);
  return transaction;
}

export function calculateReturnSettlement(booking, returnedAt = new Date()) {
  const returnTime = returnedAt.getTime();
  const pickupTime = Date.parse(booking.pickupAt || `${booking.pickupDate}T00:00:00`);
  const deadline = Date.parse(booking.returnDeadline || `${booking.returnDate}T23:59:59`);
  const early = Number.isFinite(deadline) && returnTime < deadline;
  const overdueMs = Number.isFinite(deadline) ? Math.max(0, returnTime - deadline) : 0;
  const lateDays = Math.ceil(overdueMs / DAY_MS);
  const elapsedMs = Number.isFinite(pickupTime) ? Math.max(0, returnTime - pickupTime) : booking.days * DAY_MS;
  const elapsedDays = Math.max(1, Math.ceil(elapsedMs / DAY_MS));
  const daysCharged = early ? Math.min(booking.days, elapsedDays) : booking.days;
  const dailyRate = booking.days > 0 ? booking.rentalFee / booking.days : 0;
  const finalRentalFee = Math.round(dailyRate * daysCharged * 100) / 100;
  const finalServiceFee = serviceFee(finalRentalFee);

  return {
    returnedAt: returnedAt.toISOString(),
    early,
    daysCharged,
    daysRefunded: Math.max(0, booking.days - daysCharged),
    finalRentalFee,
    finalServiceFee,
    rentalRefund: early ? Math.max(0, Math.round((booking.rentalFee - finalRentalFee) * 100) / 100) : 0,
    serviceFeeRefund: early ? Math.max(0, Math.round((booking.serviceFee - finalServiceFee) * 100) / 100) : 0,
    lateDays,
    lateFee: Math.round(dailyRate * 1.5 * lateDays * 100) / 100
  };
}

export function settleCleanReturn(state, booking, returnedAt = new Date()) {
  const settlement = calculateReturnSettlement(booking, returnedAt);
  booking.settlement = settlement;
  booking.status = "done";
  booking.settledAt = settlement.returnedAt;
  setDepositStatus(state, booking, booking.depositAmount ? "Released (simulated)" : "No deposit");

  const transaction = state.transactions.find((entry) => entry.bookingId === booking.id);
  if (transaction) {
    Object.assign(transaction, {
      finalRentalFee: settlement.finalRentalFee,
      finalServiceFee: settlement.finalServiceFee,
      rentalRefund: settlement.rentalRefund,
      serviceFeeRefund: settlement.serviceFeeRefund,
      lateFee: settlement.lateFee,
      lateDays: settlement.lateDays,
      depositRefund: booking.depositAmount,
      depositReleaseStatus: booking.depositAmount ? "Released (simulated)" : "No deposit",
      ownerPayoutAmount: Math.max(0, Math.round((settlement.finalRentalFee - settlement.finalServiceFee) * 100) / 100),
      ownerPayoutStatus: "Paid to owner's bank (simulated)",
      platformCommission: settlement.finalServiceFee,
      returnedAt: settlement.returnedAt
    });
    const outcomes = [];
    if (settlement.rentalRefund + settlement.serviceFeeRefund > 0) {
      outcomes.push(`Early-return refund $${(settlement.rentalRefund + settlement.serviceFeeRefund).toFixed(2)} (simulated)`);
    }
    if (settlement.lateFee > 0) outcomes.push(`Late fee $${settlement.lateFee.toFixed(2)} (simulated)`);
    transaction.paymentStatus = outcomes.join("; ") || "Simulated charge settled";
  }
  return settlement;
}
