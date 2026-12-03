// Creates or updates an admin account from ADMIN_USERNAME and ADMIN_PASSWORD.
// Run with: npm run db:seed  (loads .env.local)
// Never prints the password or its hash.

import bcrypt from "bcryptjs";
import { closeClient } from "../lib/mongodb.js";
import { users } from "../lib/collections.js";

const username = process.env.ADMIN_USERNAME?.trim();
const password = process.env.ADMIN_PASSWORD;

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!username || !password) {
  fail("Set ADMIN_USERNAME and ADMIN_PASSWORD in .env.local.");
}
if (username.length < 3 || username.length > 32) {
  fail("ADMIN_USERNAME must be 3–32 characters.");
}
if (password.length < 8) {
  fail("ADMIN_PASSWORD must be at least 8 characters.");
}

let exitCode = 0;
try {
  const passwordHash = await bcrypt.hash(password, 12);
  const collection = await users();
  const result = await collection.updateOne(
    { username },
    {
      $set: { passwordHash, role: "admin" },
      $setOnInsert: { username, createdAt: new Date() },
    },
    { upsert: true }
  );
  console.log(
    result.upsertedCount
      ? `Created admin user "${username}".`
      : `Updated admin user "${username}" (password reset, role set to admin).`
  );
} catch (err) {
  console.error(`Seeding failed: ${err.message}`);
  exitCode = 1;
} finally {
  await closeClient();
}
process.exit(exitCode);
