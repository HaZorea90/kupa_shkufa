export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** 5.4 -> "5.40 ₪". Always two decimals, as decided for the site. */
export function formatMoney(value: number): string {
  return `${roundMoney(value).toFixed(2)} ₪`;
}

const PER_LABEL = { g: "ל-100 גרם", ml: "ל-100 מ״ל", u: "ליחידה" } as const;

/**
 * Price per unit of measure, for comparing packages of different sizes:
 * per 100 grams, per 100 ml, or per unit in a pack. Null when it cannot be worked out.
 */
export function unitPrice(
  price: number | null,
  pack: { qty: number; kind: "g" | "ml" | "u" } | null,
): { value: number; per: string } | null {
  if (price === null || !pack || pack.qty <= 0) return null;
  const value = pack.kind === "u" ? price / pack.qty : (price / pack.qty) * 100;
  return { value: roundMoney(value), per: PER_LABEL[pack.kind] };
}

/** Units as a plain number; weights as "300 גרם" below one kilogram and "1.5 ק״ג" from it up. */
export function formatQty(qty: number, weighted: boolean): string {
  if (!weighted) return String(qty);
  if (qty < 1) return `${Math.round(qty * 1000)} גרם`;
  return `${Number(qty.toFixed(2))} ק״ג`;
}

/** Current Israel time as YYYY-MM-DDTHH:MM, comparable as text with promo dates. */
export function israelNow(date = new Date()): string {
  const text = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Jerusalem",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return text.replace(" ", "T");
}

/**
 * "2026-12-16T00:10:19" -> "היום ב-00:10", "אתמול ב-21:43" or "14.12 ב-00:10".
 * ``now`` is Israel time in the same text form.
 */
export function formatUpdateTime(stamp: string | null | undefined, now = israelNow()): string {
  if (!stamp) return "לא ידוע";
  const [day, time = ""] = stamp.split("T");
  const clock = time.slice(0, 5);
  const today = now.slice(0, 10);
  if (day === today) return `היום ב-${clock}`;
  const yesterday = new Date(`${today}T12:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  if (day === yesterday.toISOString().slice(0, 10)) return `אתמול ב-${clock}`;
  const [, month, dayOfMonth] = day.split("-");
  return `${Number(dayOfMonth)}.${Number(month)} ב-${clock}`;
}

/** Whole days between the price file and now; used to warn about stale prices. */
export function daysOld(stamp: string | null | undefined, now = israelNow()): number | null {
  if (!stamp) return null;
  const from = Date.parse(`${stamp.slice(0, 10)}T00:00:00Z`);
  const to = Date.parse(`${now.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return null;
  return Math.round((to - from) / 86_400_000);
}
