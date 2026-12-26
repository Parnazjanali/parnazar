import PocketBase from "pocketbase";

export interface VerifiedAuthResult {
  token: string;
  record: Record<string, unknown>;
  collectionName: string;
  isAdmin: boolean;
}

export function getInternalPbUrl(): string {
  return (
    process.env.POCKETBASE_URL ||
    process.env.NEXT_PUBLIC_POCKETBASE_URL ||
    "http://127.0.0.1:8090"
  ).replace(/\/+$/, "");
}

export function getTrustedSiteUrl(): string {
  const configured =
    process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || "";

  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return `${parsed.protocol}//${parsed.host}`;
      }
    } catch {
      // Ignore malformed env value and use environment default below
    }
  }

  return "https://parnazar.ir";
}

export function isAdminRecord(
  record: Record<string, unknown> | null | undefined,
): boolean {
  if (!record) return false;
  const role = typeof record.role === "string" ? record.role.toLowerCase() : "";
  return Boolean(
    record.collectionName === "_superusers" ||
      record.isAdmin === true ||
      role === "admin" ||
      role === "superadmin" ||
      role === "administrator",
  );
}

export function extractTokenFromCookieString(
  rawCookieValueOrHeader: string | null | undefined,
): string | null {
  if (!rawCookieValueOrHeader) return null;
  const trimmed = rawCookieValueOrHeader.trim();
  if (!trimmed) return null;

  try {
    const tempPb = new PocketBase();
    const hasCookieKey = /(?:^|;\s*)pb_auth=/.test(trimmed);
    tempPb.authStore.loadFromCookie(
      hasCookieKey ? trimmed : `pb_auth=${trimmed}`,
    );
    if (tempPb.authStore.isValid && tempPb.authStore.token) {
      return tempPb.authStore.token;
    }
  } catch {
    // Fallback to raw JSON decode check
  }

  return null;
}

export function extractTokenFromRequest(request: Request): string | null {
  const authHeader = request.headers.get("authorization") || "";
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  const cookieHeader = request.headers.get("cookie");
  return extractTokenFromCookieString(cookieHeader);
}

/**
 * اعتبارسنجی رمزنگاری‌شده امضای JWT و سلامت نشست در برابر سرور PocketBase با auth-refresh
 */
export async function verifyPbToken(
  token: string | null | undefined,
): Promise<VerifiedAuthResult | null> {
  if (!token || typeof token !== "string") return null;
  const cleanToken = token.trim();
  if (!cleanToken) return null;

  const pbUrl = getInternalPbUrl();

  for (const collection of ["users", "_superusers"] as const) {
    try {
      const response = await fetch(
        `${pbUrl}/api/collections/${collection}/auth-refresh`,
        {
          method: "POST",
          headers: {
            Authorization: cleanToken,
          },
          cache: "no-store",
        },
      );

      if (!response.ok) continue;
      const data = (await response.json()) as {
        token?: string;
        record?: Record<string, unknown>;
      };

      if (!data?.token || !data?.record) continue;

      const record: Record<string, unknown> = {
        ...data.record,
        collectionName: String(data.record.collectionName || collection),
      };

      return {
        token: data.token,
        record,
        collectionName: collection,
        isAdmin: collection === "_superusers" || isAdminRecord(record),
      };
    } catch {
      // Try next collection
    }
  }

  return null;
}

export async function verifyRequestAuth(
  request: Request,
): Promise<VerifiedAuthResult | null> {
  const token = extractTokenFromRequest(request);
  return verifyPbToken(token);
}
