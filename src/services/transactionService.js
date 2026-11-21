export function setDepositStatus(state, booking, status) {
  booking.depositStatus = status;
  const transaction = state.transactions.find((entry) => entry.bookingId === booking.id);
  if (transaction) transaction.depositStatus = status;
}

export function getTransactionsForUser(state, userId) {
  return state.transactions
    .filter((transaction) => transaction.borrowerId === userId || transaction.ownerId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
