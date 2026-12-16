/**
 * "Add to home screen".
 *
 * Chrome on Android fires `beforeinstallprompt`, which lets the site offer a button
 * that opens the browser's own install dialog. Safari on iPhone has no such event:
 * there the person adds the site from the share menu, so the site only explains how.
 */
import { useSyncExternalStore } from "react";

export type Platform = "ios" | "android" | "other";

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function detectPlatform(userAgent = navigator.userAgent, touchPoints = navigator.maxTouchPoints): Platform {
  if (/android/i.test(userAgent)) return "android";
  // iPadOS reports itself as a Mac; a Mac with a touch screen is an iPad.
  if (/iphone|ipad|ipod/i.test(userAgent) || (/macintosh/i.test(userAgent) && touchPoints > 1)) {
    return "ios";
  }
  return "other";
}

/** True when the site was opened from the home screen icon. */
export function isInstalled(): boolean {
  const standalone = (navigator as { standalone?: boolean }).standalone === true;
  return standalone || window.matchMedia?.("(display-mode: standalone)").matches === true;
}

let pending: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault(); // keep the browser's own banner away; the site shows its card
    pending = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    pending = null;
    notify();
  });
}

/** Opens the browser's install dialog. Returns true when the person accepted. */
export async function promptInstall(): Promise<boolean> {
  const event = pending;
  if (!event) return false;
  pending = null;
  notify();
  await event.prompt();
  return (await event.userChoice).outcome === "accepted";
}

/** Whether the browser is ready to show its install dialog right now. */
export function useCanPromptInstall(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => pending !== null,
  );
}
