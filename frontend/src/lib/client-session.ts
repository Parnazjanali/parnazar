import Cookies from "js-cookie";
import pb from "@/lib/pocketbase";

const CART_AND_CHECKOUT_KEYS = [
  "cart-items-v2",
  "cart-items-v1",
  "sarvin_gold_cart",
  "parnazar_gold_cart",
  "checkout_selected_shipping_info",
  "checkout_shipping_information",
];

/**
 * پاکسازی کامل کلیدهای سبد خرید و اطلاعات موقت فرآیند خرید از مرورگر
 */
export function clearCartAndCheckoutStorage(): void {
  if (typeof window === "undefined") return;

  try {
    for (const key of CART_AND_CHECKOUT_KEYS) {
      window.localStorage.removeItem(key);
    }

    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith("checkout_shipping_information_")) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }

    const sessionKeysToRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const key = window.sessionStorage.key(i);
      if (key && key.startsWith("parnazar_due_dismissed_")) {
        sessionKeysToRemove.push(key);
      }
    }
    for (const key of sessionKeysToRemove) {
      window.sessionStorage.removeItem(key);
    }
  } catch (error) {
    console.error("Failed to clear browser cart/checkout storage:", error);
  }
}

/**
 * خروج امن و کامل کاربر: پاک کردن توکن PocketBase، کوکی‌ها، سبد خرید و داده‌های موقت Checkout
 */
export function performClientLogout(): void {
  pb.authStore.clear();
  Cookies.remove("pb_auth", { path: "/" });
  Cookies.remove("pb_auth");
  Cookies.remove("token", { path: "/" });
  Cookies.remove("user_role", { path: "/" });

  clearCartAndCheckoutStorage();

  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("parnazar:logout"));
    window.dispatchEvent(new Event("cart_cleared"));
  }
}
