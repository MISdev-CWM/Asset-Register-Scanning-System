import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { users } from "@/lib/collections";
import { toPublicUser } from "@/lib/users";
import UsersManager from "./UsersManager";

export const metadata = {
  title: "User Management | CWM Asset Register",
};

export default async function UsersPage() {
  // getSession() reads cookies, so this page renders live on every request.
  const session = await getSession();
  if (!session || session.role !== "admin") redirect("/login");

  const col = await users();
  const list = await col
    .find({}, { projection: { passwordHash: 0 } })
    .sort({ username: 1 })
    .toArray();

  return (
    <div className="max-w-6xl mx-auto">
      <UsersManager
        users={list.map(toPublicUser)}
        currentUserId={session.userId}
      />
    </div>
  );
}
