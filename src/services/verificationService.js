export function setAutomaticVerification(user) {
  user.verification = "verified";
  user.verificationMethod = "automatic";
}

export function startManualVerification(user) {
  user.verification = "pending";
  user.verificationMethod = "manual";
}

export function completeManualVerification(user) {
  if (user.verification !== "pending") throw new Error("There is no pending manual verification.");
  user.verification = "verified";
  user.verificationMethod = "manual demo";
}
