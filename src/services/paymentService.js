import { DAY_MS, SERVICE_FEE_RATE } from "../utils/constants.js";
import { makeId } from "../utils/html.js";
import { setDepositStatus } from "./transactionService.js";

export function serviceFee(rentalFee) {
  return rentalFee > 0 ? Math.max(1, Math.round(rentalFee * SERVICE_FEE_RATE * 100) / 100) : 0;
}

export function roundMoney(amount) {
  return Math.round((Number(amount || 0) + Number.EPSILON) * 100) / 100;
}

export function calculatePaymentBreakdown({ listing, booking, transaction, now = new Date(), dispute = null }) {
  const rentalFee = roundMoney(transaction?.finalRentalFee ?? booking?.rentalFee ?? transaction?.rentalFee ?? 0);
  const serviceFeeAmount = roundMoney(transaction?.finalServiceFee ?? booking?.serviceFee ?? serviceFee(rentalFee));
  const depositAmount = roundMoney(transaction?.depositAmount ?? booking?.depositAmount ?? listing?.deposit ?? 0);

  let lateFee = roundMoney(transaction?.lateFee ?? booking?.settlement?.lateFee ?? 0);
  if (!lateFee && ["active", "returning"].includes(booking?.status)) {
    const deadline = Date.parse(booking.returnDeadline || `${booking.returnDate}T23:59:59`);
    const elapsed = Math.max(0, now.getTime() - deadline);
    if (Number.isFinite(deadline) && elapsed > 0) {
      const lateDays = Math.ceil(elapsed / DAY_MS);
      const dailyRate = booking.days > 0 ? rentalFee / booking.days : 0;
      lateFee = roundMoney(dailyRate * 1.5 * lateDays);
    }
  }

  const paymentStatus = transaction?.paymentStatus || "Not processed";
  const hasDispute = Boolean(dispute);
  const depositStatus = hasDispute
    ? "Held - dispute under review"
    : transaction?.depositReleaseStatus === "Refunded"
      ? "Refunded"
      : transaction?.depositReleaseStatus === "Release completed"
        ? "Released"
        : depositAmount > 0
          ? (transaction?.depositStatus || "Not collected")
          : "No deposit";
  const payoutStatus = transaction?.ownerPayoutStatus || "Pending settlement";
  const ownerPayout = roundMoney(transaction?.ownerPayoutAmount ??
    Math.max(0, rentalFee - serviceFeeAmount + lateFee));
  const checkoutTotal = roundMoney(rentalFee + serviceFeeAmount + depositAmount);
  const refundAmount = roundMoney(transaction?.depositRefund || 0);

  return {
    rentalFee,
    serviceFee: serviceFeeAmount,
    depositAmount,
    lateFee,
    checkoutTotal,
    ownerPayout,
    refundAmount,
    paymentStatus,
    depositStatus,
    payoutStatus,
    isActual: Boolean(transaction?.paymentStatus === "Paid" || transaction?.paymentStatus === "Completed")
  };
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
    paymentStatus: "Not yet paid",
    depositStatus: booking.depositAmount ? "Not collected" : "No deposit",
    rentalChargeStatus: "Not yet paid",
    depositHoldStatus: booking.depositAmount ? "Not collected" : "No deposit",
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
    checkoutTotal: roundMoney((booking.rentalFee || 0) + (booking.serviceFee || 0) + (booking.depositAmount || 0)),
    createdAt: new Date().toISOString()
  };
  state.transactions.unshift(transaction);
  return transaction;
}

export function recordUnavailabilityRefund(transaction, booking, reason) {
  const amounts = {
    rentalFee: Number(booking.rentalFee || 0),
    serviceFee: Number(booking.serviceFee || 0),
    securityDeposit: Number(booking.depositAmount || 0)
  };
  const refund = {
    id: makeId("refund"),
    bookingId: booking.id,
    reason,
    amounts,
    totalAmount: Math.round(Object.values(amounts).reduce((total, amount) => total + amount, 0) * 100) / 100,
    status: "Not processed",
    recordedAt: new Date().toISOString()
  };
  transaction.refundRecords ||= [];
  transaction.refundRecords.push(refund);
  transaction.refundStatus = "Not processed";
  transaction.refundAmount = refund.totalAmount;
  return refund;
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
  if (booking.status !== "returning" ||
      !booking.returnConfirmed?.owner ||
      !booking.returnConfirmed?.borrower) {
    throw new Error("Both participants must confirm the return before settlement.");
  }
  const settlement = calculateReturnSettlement(booking, returnedAt);
  booking.settlement = settlement;
  booking.status = "done";
  booking.settledAt = settlement.returnedAt;
  setDepositStatus(state, booking, booking.depositAmount ? "Pending settlement" : "No deposit");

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
      depositReleaseStatus: booking.depositAmount ? "Pending settlement" : "No deposit",
      ownerPayoutAmount: Math.max(0, Math.round((
        settlement.finalRentalFee - settlement.finalServiceFee + settlement.lateFee
      ) * 100) / 100),
      ownerPayoutStatus: "Pending settlement",
      platformCommission: settlement.finalServiceFee,
      returnedAt: settlement.returnedAt
    });
    transaction.paymentStatus = "Not yet paid";
  }
  return settlement;
}
