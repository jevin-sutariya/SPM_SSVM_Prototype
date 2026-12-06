export function setDepositStatus(state, booking, status) {
  booking.depositStatus = status;
  const transaction = state.transactions.find((entry) => entry.bookingId === booking.id);
  if (transaction) transaction.depositStatus = status;
}

export function applyPickupPayment(state, booking) {
  const transaction = state.transactions.find((entry) => entry.bookingId === booking.id);
  if (!transaction) return;
  transaction.rentalChargeStatus = "Not yet paid";
  transaction.depositHoldStatus = booking.depositAmount ? "Not collected" : "No deposit";
  transaction.paymentStatus = "Not yet paid";
  transaction.depositStatus = booking.depositAmount ? "Not collected" : "No deposit";
  booking.depositStatus = transaction.depositStatus;
}

export function getTransactionsForUser(state, userId) {
  return state.transactions
    .filter((transaction) => transaction.borrowerId === userId || transaction.ownerId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
