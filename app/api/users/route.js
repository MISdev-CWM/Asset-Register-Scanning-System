import bcrypt from "bcryptjs";
import { requireRole } from "@/lib/auth";
import { users } from "@/lib/collections";
import { jsonError, readJson } from "@/lib/api";
import {
  USERNAME_TAKEN,
  isDuplicateKeyError,
  toPublicUser,
  validatePassword,
  validateRole,
  validateUsername,
} from "@/lib/users";

// GET /api/users: every user, without password hashes.
export async function GET() {
  const { error } = await requireRole("admin");
  if (error) return error;

  const col = await users();
  const list = await col
    .find({}, { projection: { passwordHash: 0 } })
    .sort({ username: 1 })
    .toArray();
  return Response.json({ users: list.map(toPublicUser) });
}

// POST /api/users { username, role, password }
export async function POST(request) {
  const { error } = await requireRole("admin");
  if (error) return error;

  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);

  const invalid =
    validateUsername(body.username) ||
    validateRole(body.role) ||
    validatePassword(body.password);
  if (invalid) return jsonError(invalid, 400);

  const username = body.username.trim();
  const col = await users();
  if (await col.findOne({ username }, { projection: { _id: 1 } })) {
    return jsonError(USERNAME_TAKEN, 409);
  }

  const doc = {
    username,
    passwordHash: await bcrypt.hash(body.password, 12),
    role: body.role,
    createdAt: new Date(),
  };
  try {
    const { insertedId } = await col.insertOne(doc);
    return Response.json(
      { user: toPublicUser({ ...doc, _id: insertedId }) },
      { status: 201 }
    );
  } catch (err) {
    if (isDuplicateKeyError(err)) return jsonError(USERNAME_TAKEN, 409);
    throw err;
  }
}
