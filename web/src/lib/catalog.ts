import { normalize } from "./search";

export type StoreId = "stop" | "kolbo";

export interface StoreInfo {
  name: string;
  available: boolean;
  priceFile?: string;
  /** Israel local time, e.g. 2026-12-16T00:10:19 */
  priceFileTime?: string | null;
  promoFile?: string | null;
  promoFileTime?: string | null;
}

/** What a package holds, for the price per unit of measure. */
export interface PackSize {
  /** Grams, millilitres or units, by ``kind``. */
  qty: number;
  kind: "g" | "ml" | "u";
}

export interface Item {
  index: number;
  code: string;
  name: string;
  maker: string;
  /** "540 גרם"; empty for weighed goods and single units */
  size: string;
  /** Sold by weight: quantities are kilograms and the price is per kg. */
  weighted: boolean;
  /** Null for weighed goods, single units and quantities the store did not publish. */
  pack: PackSize | null;
  prices: Record<StoreId, number | null>;
  /** Normalized text for searching. */
  haystack: string;
}

export type PromoKind = "price" | "bundle" | "bxgy" | "info";

/** One promotion as the pipeline writes it. See pipeline/src/kupa_pipeline/build.py. */
export interface Promo {
  id: string;
  /** Description as the store published it. */
  d: string;
  /** Start and end, Israel local time, YYYY-MM-DDTHH:MM */
  s: string;
  e: string;
  k: PromoKind;
  q?: number;
  p?: number;
  /** Minimum purchase in shekels. */
  mp?: number;
  /** Maximum quantity at the promo price. */
  mx?: number;
  /** Maximum redemptions in one purchase. */
  lim?: number;
  /** Item indexes that get the promo price. */
  i: number[];
  /** Item indexes that trigger a bxgy promo, when different from ``i``. */
  t?: number[];
  tq?: number;
}

export interface Catalog {
  generatedAt: string;
  stores: Record<StoreId, StoreInfo>;
  items: Item[];
  byCode: Map<string, Item>;
  promos: Promo[];
  /** Promos by the index of each item that takes part in them. */
  promosByItem: Map<number, Promo[]>;
}

type RawRow = [
  code: string,
  name: string,
  maker: string,
  size: string,
  weighted: number,
  stop: number | null,
  kolbo: number | null,
  // Added in version 2 of the file:
  baseQty?: number | null,
  baseKind?: number,
];

const PACK_KINDS: Record<number, PackSize["kind"]> = { 1: "g", 2: "ml", 3: "u" };

interface RawCatalog {
  version: number;
  generatedAt: string;
  stores: Record<StoreId, StoreInfo>;
  items: RawRow[];
  promos: Promo[];
}

export function decodeCatalog(raw: RawCatalog): Catalog {
  if (raw.version !== 1 && raw.version !== 2) {
    throw new Error(`unsupported prices file version ${raw.version}`);
  }
  const items: Item[] = raw.items.map((row, index) => {
    const [code, name, maker, size, weighted, stop, kolbo, baseQty, baseKind] = row;
    const kind = PACK_KINDS[baseKind ?? 0];
    return {
      index,
      code,
      name,
      maker,
      size,
      weighted: weighted === 1,
      pack: kind && baseQty && baseQty > 0 ? { qty: baseQty, kind } : null,
      prices: { stop: stop ?? null, kolbo: kolbo ?? null },
      haystack: normalize(`${name} ${maker} ${size}`),
    };
  });
  const byCode = new Map(items.map((item) => [item.code, item]));
  const promosByItem = new Map<number, Promo[]>();
  for (const promo of raw.promos) {
    for (const index of new Set([...promo.i, ...(promo.t ?? [])])) {
      const list = promosByItem.get(index);
      if (list) list.push(promo);
      else promosByItem.set(index, [promo]);
    }
  }
  return {
    generatedAt: raw.generatedAt,
    stores: raw.stores,
    items,
    byCode,
    promos: raw.promos,
    promosByItem,
  };
}

export type CatalogState =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "error"; message: string }
  | { status: "ready"; catalog: Catalog };

export async function loadCatalog(): Promise<CatalogState> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}data/prices.json`, {
      cache: "no-cache",
    });
    if (response.status === 404) return { status: "missing" };
    if (!response.ok) return { status: "error", message: `HTTP ${response.status}` };
    const type = response.headers.get("content-type") ?? "";
    if (type.includes("text/html")) return { status: "missing" }; // dev server fallback page
    return { status: "ready", catalog: decodeCatalog(await response.json()) };
  } catch (error) {
    return { status: "error", message: error instanceof Error ? error.message : String(error) };
  }
}
