"use client";

import { useEffect } from "react";
import { pb } from "@/lib/pocketbase";

export function AuthUpdater() {
  useEffect(() => {
    const syncCookie = (token: string | null) => {
      if (!token) {
        document.cookie =
          "pb_auth=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
        return;
      }

      document.cookie = pb.authStore.exportToCookie({
        httpOnly: false,
        secure:
          typeof window !== "undefined" &&
          window.location.protocol === "https:",
        sameSite: "Lax",
        path: "/",
      });
    };

    syncCookie(pb.authStore.token || null);
    const unsubscribe = pb.authStore.onChange((token) => {
      syncCookie(token || null);
    }, true);

    return () => {
      unsubscribe();
    };
  }, []);

  return null;
}
