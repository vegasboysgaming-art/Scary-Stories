"use client";

import { useSyncExternalStore } from "react";

/** True inside the App Store and Google Play versions, which show this same site in their own window. */
const inStoreApp = () => {
  if (/NovaApp\//.test(navigator.userAgent)) return true;
  // The Android app announces itself on the first page it opens. Remembered for that window only.
  const id = document.documentElement.dataset.androidApp;
  if (id && document.referrer.startsWith(`android-app://${id}`)) sessionStorage.setItem("store-app", "1");
  return sessionStorage.getItem("store-app") === "1";
};
const never = () => () => {};
export const useStoreApp = () => useSyncExternalStore(never, inStoreApp, () => false);

/** Runs on every page, so the first one an app opens is noticed even when it's the sign-in page. */
export function NoticeStoreApp() {
  useStoreApp();
  return null;
}
