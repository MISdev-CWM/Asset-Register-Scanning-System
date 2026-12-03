"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Modal from "@/components/Modal";
import { formatDate, formatTime } from "@/lib/format";

const ROLE_LABEL = { admin: "Admin", scanner: "Scanner" };
const ROLE_BADGE = {
  admin: "bg-brand-50 text-brand-700",
  scanner: "bg-slate-100 text-slate-600",
};

const labelClass = "block text-sm font-medium text-slate-700 mb-1.5";
const thClass =
  "text-xs font-semibold text-slate-500 uppercase tracking-wider py-3";

function ErrorAlert({ children }) {
  return (
    <div
      role="alert"
      className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2"
    >
      {children}
    </div>
  );
}

async function send(url, method, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

export default function UsersManager({ users, currentUserId }) {
  const router = useRouter();
  // null | { type: "add" } | { type: "edit", user } | { type: "delete", user }
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState("");

  function open(next) {
    setNotice("");
    setModal(next);
  }

  function done(message) {
    setModal(null);
    setNotice(message);
    router.refresh(); // reload the list from the database
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-lg px-3 py-2"
        >
          {notice}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-100">
          <h3 className="text-lg font-semibold text-slate-900">Users</h3>
          <button
            type="button"
            className="btn-primary"
            onClick={() => open({ type: "add" })}
          >
            Add User
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200">
                <th className={`${thClass} text-left px-6`}>Username</th>
                <th className={`${thClass} text-center px-4`}>Role</th>
                <th className={`${thClass} text-left px-4 whitespace-nowrap`}>
                  Created
                </th>
                <th className={`${thClass} text-right px-6`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((user, idx) => {
                const isSelf = user.id === currentUserId;
                return (
                  <tr
                    key={user.id}
                    className={`hover:bg-indigo-50/20 transition-colors duration-100 ${
                      idx % 2 ? "bg-slate-50/40" : ""
                    }`}
                  >
                    <td className="px-6 py-3.5 text-sm font-semibold text-slate-900 whitespace-nowrap">
                      {user.username}
                      {isSelf && (
                        <span className="ml-2 text-xs font-normal text-slate-400">
                          (you)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${ROLE_BADGE[user.role]}`}
                      >
                        {ROLE_LABEL[user.role]}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {user.createdAt ? (
                        <>
                          <span className="block text-sm font-semibold text-slate-900">
                            {formatDate(user.createdAt)}
                          </span>
                          <span className="block text-xs text-slate-400 mt-0.5">
                            {formatTime(user.createdAt)}
                          </span>
                        </>
                      ) : (
                        <span className="text-sm text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-6 py-3.5">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          className="btn-secondary px-3 py-1.5 text-sm"
                          onClick={() => open({ type: "edit", user })}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn-danger px-3 py-1.5 text-sm"
                          onClick={() => open({ type: "delete", user })}
                          disabled={isSelf}
                          title={isSelf ? "You can't delete your own account." : undefined}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {modal?.type === "add" && (
        <UserFormModal
          onClose={() => setModal(null)}
          onDone={(u) => done(`User "${u.username}" added.`)}
        />
      )}
      {modal?.type === "edit" && (
        <UserFormModal
          user={modal.user}
          onClose={() => setModal(null)}
          onDone={(u) => done(`User "${u.username}" updated.`)}
        />
      )}
      {modal?.type === "delete" && (
        <DeleteUserModal
          user={modal.user}
          onClose={() => setModal(null)}
          onDone={() => done(`User "${modal.user.username}" deleted.`)}
        />
      )}
    </div>
  );
}

// Add (no user) or Edit (user given).
function UserFormModal({ user, onClose, onDone }) {
  const isEdit = Boolean(user);
  const [username, setUsername] = useState(user?.username ?? "");
  const [role, setRole] = useState(user?.role ?? "scanner");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (!isEdit && password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setSaving(true);
    try {
      const data = isEdit
        ? await send(`/api/users/${user.id}`, "PATCH", { username, role, password })
        : await send("/api/users", "POST", { username, role, password });
      onDone(data.user);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <Modal
      title={isEdit ? "Edit User" : "Add User"}
      onClose={onClose}
      maxWidth="max-w-lg"
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            form="user-form"
            className="btn-primary"
            disabled={saving}
          >
            {saving ? "Saving..." : isEdit ? "Save Changes" : "Add User"}
          </button>
        </>
      }
    >
      <form id="user-form" onSubmit={handleSubmit} className="space-y-5">
        {error && <ErrorAlert>{error}</ErrorAlert>}

        <div>
          <label htmlFor="user-username" className={labelClass}>
            Username <span className="text-red-500">*</span>
          </label>
          <input
            id="user-username"
            className="input"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            required
            minLength={3}
            maxLength={32}
            autoFocus
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="user-role" className={labelClass}>
            Role <span className="text-red-500">*</span>
          </label>
          <select
            id="user-role"
            className="input"
            value={role}
            onChange={(e) => setRole(e.target.value)}
          >
            <option value="admin">Admin</option>
            <option value="scanner">Scanner</option>
          </select>
        </div>

        {isEdit ? (
          <div>
            <label htmlFor="user-password" className={labelClass}>
              New Password
            </label>
            <input
              id="user-password"
              type="password"
              className="input"
              autoComplete="new-password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <p className="text-sm text-slate-500 mt-1.5">
              Leave blank to keep the current password.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="user-password" className={labelClass}>
                Password <span className="text-red-500">*</span>
              </label>
              <input
                id="user-password"
                type="password"
                className="input"
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="user-confirm" className={labelClass}>
                Confirm Password <span className="text-red-500">*</span>
              </label>
              <input
                id="user-confirm"
                type="password"
                className="input"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </div>
            <p className="sm:col-span-2 text-sm text-slate-500 -mt-1">
              At least 8 characters.
            </p>
          </div>
        )}
      </form>
    </Modal>
  );
}

function DeleteUserModal({ user, onClose, onDone }) {
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    setError("");
    setDeleting(true);
    try {
      await send(`/api/users/${user.id}`, "DELETE");
      onDone();
    } catch (err) {
      setError(err.message);
      setDeleting(false);
    }
  }

  return (
    <Modal
      title="Delete User"
      onClose={onClose}
      maxWidth="max-w-md"
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-danger"
            onClick={handleDelete}
            disabled={deleting}
          >
            {deleting ? "Deleting..." : "Delete User"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <ErrorAlert>{error}</ErrorAlert>}
        <p className="text-sm text-slate-700">
          Delete the user{" "}
          <span className="font-semibold text-slate-900">{user.username}</span>?
          They will no longer be able to sign in. This can&apos;t be undone.
        </p>
      </div>
    </Modal>
  );
}
