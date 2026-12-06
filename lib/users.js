// User validation and the safe public shape of a user.
// Never send passwordHash to the browser: always pass users through toPublicUser.

export const ROLES = ["admin", "scanner"];
const MAX_PASSWORD_BYTES = 72; // bcrypt ignores anything past 72 bytes

export const USERNAME_TAKEN = "That username is taken.";

export function toPublicUser(user) {
  return {
    id: user._id.toString(),
    username: user.username,
    role: user.role,
    createdAt: user.createdAt ? new Date(user.createdAt).toISOString() : null,
  };
}

// Each returns an error message, or null if the value is valid.
export function validateUsername(username) {
  if (typeof username !== "string") return "Username is required.";
  const len = username.trim().length;
  if (len < 3 || len > 32) return "Username must be 3–32 characters.";
  return null;
}

export function validateRole(role) {
  return ROLES.includes(role) ? null : "Role must be Admin or Scanner.";
}

export function validatePassword(password) {
  // No minimum length (a decision that overrides docs/SPEC.md 6.2); only non-empty.
  if (typeof password !== "string" || password.length === 0) {
    return "Password is required.";
  }
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) {
    return "Password is too long (maximum 72 characters).";
  }
  return null;
}

// True for MongoDB's duplicate-key error (the unique index on username).
export function isDuplicateKeyError(err) {
  return err?.code === 11000;
}
