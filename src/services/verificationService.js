export function setAutomaticVerification(user) {
  user.verification = "verified";
  user.verificationMethod = "automatic";
  user.verificationSteps = { email: true, governmentId: true, selfie: true };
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

export function sendEmailVerification(user) {
  user.verificationSteps ||= { email: false, governmentId: false, selfie: false };
  user.verificationSteps.emailSent = true;
  user.verificationMethod = "email + identity demo";
  if (user.verification === "unverified") user.verification = "pending";
  user.emailVerificationSentAt = new Date().toISOString();
}

export function completeEmailVerification(user) {
  user.verificationSteps ||= { email: false, governmentId: false, selfie: false };
  user.verificationSteps.email = true;
  user.verificationSteps.emailSent = false;
  user.emailVerifiedAt = new Date().toISOString();
  if (user.verification === "unverified") user.verification = "pending";
}

export function completeGovernmentIdStep(user) {
  user.verificationSteps ||= { email: false, governmentId: false, selfie: false };
  user.verificationSteps.governmentId = true;
  user.verificationSteps.governmentIdSubmittedAt = new Date().toISOString();
}

export function completeSelfieStep(user) {
  user.verificationSteps ||= { email: false, governmentId: false, selfie: false };
  user.verificationSteps.selfie = true;
  user.verificationSteps.selfieSubmittedAt = new Date().toISOString();
  user.verification = "pending";
  user.verificationMethod = "manual demo";
}

export function resetVerificationDemo(user) {
  user.verification = "unverified";
  user.verificationMethod = "";
  user.verificationSteps = { email: false, governmentId: false, selfie: false, emailSent: false };
  delete user.emailVerifiedAt;
  delete user.emailVerificationSentAt;
}
