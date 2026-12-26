import { cookies } from "next/headers";
import { extractTokenFromCookieString, verifyPbToken } from "@/lib/server-auth";
import type { AuthUserData } from "@/types/user";

export async function getServerUser(): Promise<AuthUserData> {
  const cookieStore = await cookies();
  const authCookie = cookieStore.get("pb_auth");

  if (!authCookie?.value) {
    return null;
  }

  const token = extractTokenFromCookieString(authCookie.value);
  if (!token) {
    return null;
  }

  const verified = await verifyPbToken(token);
  if (!verified) {
    return null;
  }

  const record = verified.record;
  return {
    id: String(record.id || ""),
    name: String(record.name || record.username || "کاربر گرامی"),
    phone: record.phone ? String(record.phone) : null,
    email: record.email ? String(record.email) : null,
    role: verified.isAdmin
      ? "admin"
      : (record.role as "admin" | "user") || "user",
    avatar: record.avatar ? String(record.avatar) : null,
  };
}
