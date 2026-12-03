import bcrypt from "bcryptjs";
import { ObjectId } from "mongodb";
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

async function findTarget(params) {
  const { id } = await params;
  if (!ObjectId.isValid(id)) return null;
  const col = await users();
  const user = await col.findOne(
    { _id: new ObjectId(id) },
    { projection: { passwordHash: 0 } }
  );
  return user ? { col, user } : null;
}

// PATCH /api/users/:id { username, role, password? }
// A blank or missing password keeps the current one.
export async function PATCH(request, { params }) {
  const { error } = await requireRole("admin");
  if (error) return error;

  const target = await findTarget(params);
  if (!target) return jsonError("User not found.", 404);
  const { col, user } = target;

  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);

  const update = {};

  if (body.username !== undefined) {
    const invalid = validateUsername(body.username);
    if (invalid) return jsonError(invalid, 400);
    const username = body.username.trim();
    if (username !== user.username) {
      const taken = await col.findOne(
        { username, _id: { $ne: user._id } },
        { projection: { _id: 1 } }
      );
      if (taken) return jsonError(USERNAME_TAKEN, 409);
      update.username = username;
    }
  }

  if (body.role !== undefined) {
    const invalid = validateRole(body.role);
    if (invalid) return jsonError(invalid, 400);
    if (body.role !== user.role) {
      if (user.role === "admin") {
        const admins = await col.countDocuments({ role: "admin" });
        if (admins <= 1) {
          return jsonError("The last admin can't be changed to scanner.", 400);
        }
      }
      update.role = body.role;
    }
  }

  if (typeof body.password === "string" && body.password !== "") {
    const invalid = validatePassword(body.password);
    if (invalid) return jsonError(invalid, 400);
    update.passwordHash = await bcrypt.hash(body.password, 12);
  }

  if (Object.keys(update).length > 0) {
    try {
      await col.updateOne({ _id: user._id }, { $set: update });
    } catch (err) {
      if (isDuplicateKeyError(err)) return jsonError(USERNAME_TAKEN, 409);
      throw err;
    }
  }

  // toPublicUser keeps only id, username, role and createdAt, so passwordHash is never sent.
  return Response.json({ user: toPublicUser({ ...user, ...update }) });
}

// DELETE /api/users/:id
export async function DELETE(request, { params }) {
  const { session, error } = await requireRole("admin");
  if (error) return error;

  const target = await findTarget(params);
  if (!target) return jsonError("User not found.", 404);
  const { col, user } = target;

  if (user._id.toString() === session.userId) {
    return jsonError("You can't delete your own account.", 400);
  }
  if (user.role === "admin") {
    const admins = await col.countDocuments({ role: "admin" });
    if (admins <= 1) return jsonError("You can't delete the last admin.", 400);
  }

  await col.deleteOne({ _id: user._id });
  return Response.json({ ok: true });
}
