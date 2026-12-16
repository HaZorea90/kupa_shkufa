/** The cart: one list, kept on this device only (localStorage). No account, no server. */
import { useSyncExternalStore } from "react";
import { SITE } from "../config";
import type { CartLine } from "./pricing";

const MAX_QTY = 99;
/** Weighed goods: the first tap adds half a kilogram, the amount people buy most often. */
const FIRST_WEIGHT = 0.5;
/** Below one kilogram the buttons move by 100 grams; above it, by half a kilogram. */
const FINE_STEP = 0.1;
const COARSE_STEP = 0.5;

function tidy(qty: number): number {
  return Math.round(qty * 100) / 100;
}

/**
 * The quantity after one tap on plus (direction 1) or minus (direction -1).
 * Returns 0 when the tap removes the product from the cart.
 */
export function nextQty(qty: number, direction: 1 | -1, weighted: boolean): number {
  if (!weighted) return Math.min(MAX_QTY, Math.max(0, Math.round(qty) + direction));
  if (direction === 1) {
    if (qty <= 0) return FIRST_WEIGHT;
    if (qty < 1) return Math.min(1, tidy(qty + FINE_STEP));
    return Math.min(MAX_QTY, tidy(qty + COARSE_STEP));
  }
  if (qty > 1) return Math.max(1, tidy(qty - COARSE_STEP));
  const lower = tidy(qty - FINE_STEP);
  return lower < FINE_STEP ? 0 : lower;
}

type Listener = () => void;

let lines: CartLine[] = read();
const listeners = new Set<Listener>();

function read(): CartLine[] {
  try {
    const raw = globalThis.localStorage?.getItem(SITE.cartStorageKey);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (line): line is CartLine =>
        typeof line?.code === "string" && typeof line?.qty === "number" && line.qty > 0,
    );
  } catch {
    return []; // private browsing, blocked storage or a damaged value: start empty
  }
}

function commit(next: CartLine[]): void {
  lines = next;
  try {
    globalThis.localStorage?.setItem(SITE.cartStorageKey, JSON.stringify(next));
  } catch {
    // The cart still works for this visit; it just will not be remembered.
  }
  for (const listener of listeners) listener();
}

export const cart = {
  get lines(): CartLine[] {
    return lines;
  },
  qtyOf(code: string): number {
    return lines.find((line) => line.code === code)?.qty ?? 0;
  },
  setQty(code: string, qty: number): void {
    const rounded = Math.min(MAX_QTY, Math.round(qty * 100) / 100);
    if (rounded <= 0) {
      commit(lines.filter((line) => line.code !== code));
    } else if (lines.some((line) => line.code === code)) {
      commit(lines.map((line) => (line.code === code ? { code, qty: rounded } : line)));
    } else {
      commit([...lines, { code, qty: rounded }]);
    }
  },
  /** One tap on plus or minus. */
  step(code: string, direction: 1 | -1, weighted: boolean): void {
    cart.setQty(code, nextQty(cart.qtyOf(code), direction, weighted));
  },
  clear(): void {
    commit([]);
  },
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

// Keep two open tabs of the site in step with each other.
globalThis.addEventListener?.("storage", (event: StorageEvent) => {
  if (event.key !== SITE.cartStorageKey) return;
  lines = read();
  for (const listener of listeners) listener();
});

export function useCart(): CartLine[] {
  return useSyncExternalStore(cart.subscribe, () => lines);
}
