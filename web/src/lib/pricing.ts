/**
 * Cart totals per store, including the promotions the site knows how to calculate.
 *
 * The result is an estimate of what the register will charge. Rules used here:
 * - A unit of a product takes part in one promotion at most.
 * - Promotions are applied greedily, the biggest saving first.
 * - "Buy above X ₪" promotions are checked against the cart total after the other
 *   promotions, and are applied last.
 * - Promotions of kind "info" (weekend-only and other special terms) are never
 *   applied; the cart shows them as text.
 * Promotions in the prices file belong to Stop Market only.
 */
import type { Catalog, Item, Promo, StoreId } from "./catalog";
import { israelNow, roundMoney } from "./format";

export interface CartLine {
  code: string;
  qty: number;
}

export type OfferStatus = "applied" | "available" | "needs-total" | "not-calculated";

export interface LineOffer {
  promo: Promo;
  status: OfferStatus;
}

export interface LineResult {
  item: Item;
  qty: number;
  /** Shelf price of one unit (or one kg); null when the store does not carry the item. */
  shelf: number | null;
  /** qty × shelf, before promotions. */
  base: number | null;
  saving: number;
  total: number | null;
  offers: LineOffer[];
}

export interface PendingPromo {
  promo: Promo;
  /** How many shekels are missing to reach the minimum purchase. */
  missing: number;
}

export interface StoreTotal {
  store: StoreId;
  available: boolean;
  lines: LineResult[];
  base: number;
  savings: number;
  total: number;
  /** Cart items this store has no price for. */
  missingItems: Item[];
  pending: PendingPromo[];
}

interface Evaluation {
  saving: number;
  /** Per item index: quantity taken by the promotion and the saving on it. */
  perItem: Map<number, { qty: number; saving: number }>;
}

interface Unit {
  index: number;
  shelf: number;
}

const PROMO_STORE: StoreId = "stop";
const EPSILON = 0.004;

export function isActive(promo: Promo, now: string): boolean {
  return (!promo.s || promo.s <= now) && (!promo.e || now <= promo.e);
}

export function activePromosFor(catalog: Catalog, item: Item, now = israelNow()): Promo[] {
  return (catalog.promosByItem.get(item.index) ?? []).filter(
    (promo) => promo.i.includes(item.index) && isActive(promo, now),
  );
}

/** Whole units still free for a promotion, most expensive first. Weighed goods are skipped. */
function unitsOf(indexes: number[], avail: Map<number, number>, catalog: Catalog): Unit[] {
  const units: Unit[] = [];
  for (const index of indexes) {
    const item = catalog.items[index];
    const shelf = item.prices[PROMO_STORE];
    const free = Math.floor(avail.get(index) ?? 0);
    if (item.weighted || shelf === null || free <= 0) continue;
    for (let n = 0; n < free; n++) units.push({ index, shelf });
  }
  return units.sort((a, b) => b.shelf - a.shelf);
}

function addTo(perItem: Evaluation["perItem"], index: number, qty: number, saving: number): void {
  const current = perItem.get(index) ?? { qty: 0, saving: 0 };
  perItem.set(index, { qty: current.qty + qty, saving: current.saving + saving });
}

function finish(perItem: Evaluation["perItem"]): Evaluation | null {
  let saving = 0;
  for (const entry of perItem.values()) saving += entry.saving;
  return saving > EPSILON ? { saving, perItem } : null;
}

function evaluatePrice(promo: Promo, avail: Map<number, number>, catalog: Catalog) {
  const price = promo.p ?? 0;
  let capLeft = promo.mx ?? Infinity;
  let redemptionsLeft = promo.lim ?? Infinity;
  const perItem: Evaluation["perItem"] = new Map();
  for (const index of promo.i) {
    const item = catalog.items[index];
    const shelf = item.prices[PROMO_STORE];
    const free = avail.get(index) ?? 0;
    if (shelf === null || free <= 0 || price >= shelf) continue;
    let eligible = Math.min(free, capLeft);
    if (item.weighted) {
      if (free < (promo.q ?? 0)) continue;
    } else {
      eligible = Math.min(Math.floor(eligible), redemptionsLeft);
      redemptionsLeft -= eligible;
    }
    if (eligible <= 0) continue;
    capLeft -= eligible;
    addTo(perItem, index, eligible, (shelf - price) * eligible);
  }
  return finish(perItem);
}

function evaluateBundle(promo: Promo, avail: Map<number, number>, catalog: Catalog) {
  const size = promo.q ?? 0;
  if (size < 2) return null;
  const units = unitsOf(promo.i, avail, catalog);
  const byCap = promo.mx ? Math.floor(promo.mx / size) : Infinity;
  const bundles = Math.min(Math.floor(units.length / size), promo.lim ?? Infinity, byCap);
  if (bundles <= 0) return null;
  const chosen = units.slice(0, bundles * size);
  const shelfSum = chosen.reduce((sum, unit) => sum + unit.shelf, 0);
  const saving = shelfSum - bundles * (promo.p ?? 0);
  if (saving <= EPSILON) return null;
  const perItem: Evaluation["perItem"] = new Map();
  for (const unit of chosen) addTo(perItem, unit.index, 1, (unit.shelf / shelfSum) * saving);
  return finish(perItem);
}

function evaluateBuyGet(promo: Promo, avail: Map<number, number>, catalog: Catalog) {
  const rewardQty = promo.q ?? 1;
  const triggerQty = promo.tq ?? 1;
  const price = promo.p ?? 0;
  const perItem: Evaluation["perItem"] = new Map();
  const limit = promo.lim ?? Infinity;

  if (!promo.t) {
    // Same products trigger and receive the reward ("1+1"): the cheapest units are discounted.
    const group = triggerQty + rewardQty;
    const units = unitsOf(promo.i, avail, catalog);
    const groups = Math.min(Math.floor(units.length / group), limit);
    if (groups <= 0) return null;
    const chosen = units.slice(0, groups * group);
    const firstReward = chosen.length - groups * rewardQty;
    chosen.forEach((unit, position) => {
      const saving = position >= firstReward ? Math.max(0, unit.shelf - price) : 0;
      addTo(perItem, unit.index, 1, saving);
    });
    return finish(perItem);
  }

  const triggers = unitsOf(promo.t, avail, catalog);
  const rewards = unitsOf(promo.i, avail, catalog);
  const groups = Math.min(
    Math.floor(triggers.length / triggerQty),
    Math.floor(rewards.length / rewardQty),
    limit,
  );
  if (groups <= 0) return null;
  for (const unit of triggers.slice(0, groups * triggerQty)) addTo(perItem, unit.index, 1, 0);
  for (const unit of rewards.slice(0, groups * rewardQty)) {
    addTo(perItem, unit.index, 1, Math.max(0, unit.shelf - price));
  }
  return finish(perItem);
}

function evaluate(promo: Promo, avail: Map<number, number>, catalog: Catalog): Evaluation | null {
  switch (promo.k) {
    case "price":
      return evaluatePrice(promo, avail, catalog);
    case "bundle":
      return evaluateBundle(promo, avail, catalog);
    case "bxgy":
      return evaluateBuyGet(promo, avail, catalog);
    default:
      return null;
  }
}

/** Applies the best promotion again and again until none of them saves money. */
function applyGreedy(
  candidates: Promo[],
  avail: Map<number, number>,
  catalog: Catalog,
  savingByItem: Map<number, number>,
  applied: Set<Promo>,
): number {
  let total = 0;
  const open = new Set(candidates);
  while (open.size > 0) {
    let best: { promo: Promo; result: Evaluation } | null = null;
    for (const promo of open) {
      const result = evaluate(promo, avail, catalog);
      if (!result) continue;
      if (!best || result.saving > best.result.saving) best = { promo, result };
    }
    if (!best) break;
    for (const [index, entry] of best.result.perItem) {
      avail.set(index, (avail.get(index) ?? 0) - entry.qty);
      savingByItem.set(index, (savingByItem.get(index) ?? 0) + entry.saving);
    }
    total += best.result.saving;
    applied.add(best.promo);
    open.delete(best.promo);
  }
  return total;
}

export function computeStoreTotal(
  catalog: Catalog,
  cart: CartLine[],
  store: StoreId,
  now = israelNow(),
): StoreTotal {
  const available = catalog.stores[store]?.available === true;
  const entries = cart
    .map((line) => ({ item: catalog.byCode.get(line.code), qty: line.qty }))
    .filter((entry): entry is { item: Item; qty: number } => !!entry.item && entry.qty > 0);

  const missingItems: Item[] = [];
  const avail = new Map<number, number>();
  let base = 0;
  for (const { item, qty } of entries) {
    const shelf = item.prices[store];
    if (shelf === null) {
      missingItems.push(item);
      continue;
    }
    avail.set(item.index, qty);
    base += shelf * qty;
  }

  const savingByItem = new Map<number, number>();
  const applied = new Set<Promo>();
  const pending: PendingPromo[] = [];
  const relevant = new Set<Promo>();
  let savings = 0;

  if (available && store === PROMO_STORE) {
    for (const index of avail.keys()) {
      for (const promo of catalog.promosByItem.get(index) ?? []) {
        if (isActive(promo, now)) relevant.add(promo);
      }
    }
    const regular = [...relevant].filter((promo) => promo.k !== "info" && !promo.mp);
    const threshold = [...relevant].filter((promo) => promo.k !== "info" && !!promo.mp);

    savings += applyGreedy(regular, avail, catalog, savingByItem, applied);
    const subtotal = roundMoney(base - savings);
    const reached = threshold.filter((promo) => subtotal >= (promo.mp ?? 0));
    savings += applyGreedy(reached, avail, catalog, savingByItem, applied);
    for (const promo of threshold) {
      if (subtotal < (promo.mp ?? 0) && evaluate(promo, avail, catalog)) {
        pending.push({ promo, missing: roundMoney((promo.mp ?? 0) - subtotal) });
      }
    }
  }

  const pendingPromos = new Set(pending.map((entry) => entry.promo));
  const lines: LineResult[] = entries.map(({ item, qty }) => {
    const shelf = item.prices[store];
    const lineBase = shelf === null ? null : shelf * qty;
    const saving = savingByItem.get(item.index) ?? 0;
    const offers: LineOffer[] = [];
    if (shelf !== null) {
      for (const promo of relevant) {
        if (!promo.i.includes(item.index)) continue;
        let status: OfferStatus = "available";
        if (promo.k === "info") status = "not-calculated";
        else if (applied.has(promo) && saving > EPSILON) status = "applied";
        else if (pendingPromos.has(promo)) status = "needs-total";
        offers.push({ promo, status });
      }
      const order: OfferStatus[] = ["applied", "needs-total", "available", "not-calculated"];
      offers.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
    }
    return {
      item,
      qty,
      shelf,
      base: lineBase === null ? null : roundMoney(lineBase),
      saving: roundMoney(saving),
      total: lineBase === null ? null : roundMoney(lineBase - saving),
      offers,
    };
  });

  return {
    store,
    available,
    lines,
    base: roundMoney(base),
    savings: roundMoney(savings),
    total: roundMoney(base - savings),
    missingItems,
    pending,
  };
}

export interface Comparison {
  /** The store with the lower total, or null for a tie. */
  cheaper: StoreId | null;
  /** Difference in shekels, always positive. */
  difference: number;
}

/**
 * Compares two totals. Returns null when a comparison would mislead: a store without
 * prices, an empty cart, or products that one of the stores does not carry.
 */
export function compareTotals(a: StoreTotal, b: StoreTotal): Comparison | null {
  if (!a.available || !b.available) return null;
  if (a.lines.length === 0 || a.missingItems.length > 0 || b.missingItems.length > 0) return null;
  const difference = roundMoney(Math.abs(a.total - b.total));
  if (difference < 0.005) return { cheaper: null, difference: 0 };
  return { cheaper: a.total < b.total ? a.store : b.store, difference };
}
