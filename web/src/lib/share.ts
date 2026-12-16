import type { Catalog } from "./catalog";
import { formatMoney, formatQty, formatUpdateTime, israelNow } from "./format";
import type { StoreTotal } from "./pricing";

/** The cart as plain text, for WhatsApp or for copying. */
export function buildShareText(
  catalog: Catalog,
  stop: StoreTotal,
  kolbo: StoreTotal,
  now = israelNow(),
): string {
  const [year, month, day] = now.slice(0, 10).split("-");
  const out: string[] = [`הסל שלי בקופה שקופה, ${Number(day)}.${Number(month)}.${year}`, ""];

  for (const line of stop.lines) {
    const size = line.item.size ? `, ${line.item.size}` : "";
    const price = line.total === null ? "אין מחיר" : formatMoney(line.total);
    out.push(`• ${formatQty(line.qty, line.item.weighted)} × ${line.item.name}${size}: ${price}`);
  }
  out.push("");

  const stopName = catalog.stores.stop.name;
  const kolboName = catalog.stores.kolbo.name;
  out.push(`סך הכול ב${stopName}: ${formatMoney(stop.total)}`);
  if (stop.savings > 0) out.push(`כולל מבצעים בסך ${formatMoney(stop.savings)}`);
  out.push(
    kolbo.available
      ? `סך הכול ב${kolboName}: ${formatMoney(kolbo.total)}`
      : `${kolboName}: המחירים יתווספו בקרוב`,
  );
  out.push("");
  out.push(
    `המחירים לפי הפרסום של החנויות, עודכנו ${formatUpdateTime(catalog.stores.stop.priceFileTime, now)}. המחיר הקובע הוא המחיר בקופה.`,
  );
  return out.join("\n");
}

export function whatsappUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
