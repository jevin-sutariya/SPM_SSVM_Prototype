export function setDepositStatus(state, booking, status) {
  booking.depositStatus = status;
  const transaction = state.transactions.find((entry) => entry.bookingId === booking.id);
  if (transaction) transaction.depositStatus = status;
}

export function applyPickupPayment(state, booking) {
  const transaction = state.transactions.find((entry) => entry.bookingId === booking.id);
  if (!transaction) return;
  transaction.rentalChargeStatus = "Charged (simulated)";
  transaction.depositHoldStatus = booking.depositAmount ? "Deposit held (simulated)" : "No deposit";
  transaction.paymentStatus = booking.rentalFee > 0
    ? `Rental charged ${booking.rentalFee.toFixed(2)} (simulated); deposit ${booking.depositAmount ? "held" : "not required"} (simulated)`
    : `Free borrowing; deposit ${booking.depositAmount ? "held" : "not required"} (simulated)`;
  transaction.depositStatus = booking.depositAmount ? "Held (simulated)" : "No deposit";
  booking.depositStatus = transaction.depositStatus;
}

export function getTransactionsForUser(state, userId) {
  return state.transactions
    .filter((transaction) => transaction.borrowerId === userId || transaction.ownerId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
