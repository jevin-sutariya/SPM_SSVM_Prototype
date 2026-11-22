export function setDepositStatus(state, booking, status) {
  booking.depositStatus = status;
  const transaction = state.transactions.find((entry) => entry.bookingId === booking.id);
  if (transaction) transaction.depositStatus = status;
}

export function applyPickupPayment(state, booking) {
  const transaction = state.transactions.find((entry) => entry.bookingId === booking.id);
  if (!transaction) return;
  transaction.rentalChargeStatus = "Not processed";
  transaction.depositHoldStatus = booking.depositAmount ? "Not processed" : "No deposit";
  transaction.paymentStatus = "Not processed";
  transaction.depositStatus = booking.depositAmount ? "Not processed" : "No deposit";
  booking.depositStatus = transaction.depositStatus;
}

export function getTransactionsForUser(state, userId) {
  return state.transactions
    .filter((transaction) => transaction.borrowerId === userId || transaction.ownerId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
