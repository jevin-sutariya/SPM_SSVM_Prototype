import { validEmail, validPassword } from "../utils/validation.js";
import { makeId } from "../utils/html.js";

const ITERATIONS = 120000;

function encode(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}

function decode(value) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

export async function hashPassword(password, saltValue) {
  if (!crypto.subtle) throw new Error("Secure password hashing is unavailable. Open BorrowIT on localhost.");
  const salt = saltValue ? decode(saltValue) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const hash = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" },
    key,
    256
  );
  return { salt: encode(salt), hash: encode(hash) };
}

export async function authenticate(state, email, password) {
  const user = state.users.find((account) => account.email.toLowerCase() === email.toLowerCase());
  if (!user || !user.salt || !user.hash) return null;
  const attempt = await hashPassword(password, user.salt);
  return attempt.hash === user.hash ? user : null;
}

export async function register(state, { name, email, password }) {
  const normalizedEmail = email.toLowerCase();
  if (!name || !validEmail(normalizedEmail)) throw new Error("Enter your name and a valid email address.");
  if (!validPassword(password)) throw new Error("Use at least 8 characters with at least one letter and one number.");
  if (state.users.some((user) => user.email.toLowerCase() === normalizedEmail)) {
    throw new Error("An account with that email already exists.");
  }
  const user = {
    id: makeId("user"),
    name,
    email: normalizedEmail,
    verification: "unverified",
    verificationMethod: "",
    passwordChanged: true,
    createdAt: new Date().toISOString(),
    ...await hashPassword(password)
  };
  state.users.push(user);
  state.currentUserId = user.id;
  return user;
}

export async function resetPassword(state, email, password) {
  const user = state.users.find((account) => account.email.toLowerCase() === email.toLowerCase());
  if (!user) throw new Error("No demo account was found for that email.");
  if (!validPassword(password)) throw new Error("Use at least 8 characters with at least one letter and one number.");
  Object.assign(user, await hashPassword(password));
  user.passwordChanged = true;
  return user;
}

export function logout(state) {
  state.currentUserId = null;
}

export function getDemoAccounts(state) {
  return state.users.filter((user) => user.email.endsWith("@borrowit.demo"));
}
