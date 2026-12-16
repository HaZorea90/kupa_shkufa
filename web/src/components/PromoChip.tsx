import type { Promo } from "../lib/catalog";
import { formatMoney } from "../lib/format";
import type { OfferStatus } from "../lib/pricing";
import { CheckIcon } from "./Icons";

const STYLES: Record<OfferStatus, string> = {
  applied: "bg-positive-tint text-positive-ink",
  available: "bg-highlight text-ink",
  "needs-total": "bg-highlight text-ink",
  "not-calculated": "bg-surface-warm text-ink",
};

function label(promo: Promo, status: OfferStatus): string {
  // A promotion that depends on the cart total always says so, also before it applies.
  if (promo.mp && status === "available") status = "needs-total";
  switch (status) {
    case "applied":
      return `מבצע בחישוב: ${promo.d}`;
    case "needs-total":
      return `מבצע בקנייה מעל ${formatMoney(promo.mp ?? 0)}: ${promo.d}`;
    case "not-calculated":
      return `מבצע שלא נכלל בחישוב: ${promo.d}`;
    default:
      return `מבצע: ${promo.d}`;
  }
}

/** The promotion's text as the store published it, with its state in the cart. */
export function PromoChip({ promo, status = "available" }: { promo: Promo; status?: OfferStatus }) {
  return (
    <span
      className={`inline-flex items-start gap-1 rounded-sm px-2 py-1 text-caption font-semibold ${STYLES[status]}`}
    >
      {status === "applied" && <CheckIcon width={16} height={16} className="mt-px shrink-0" />}
      <span>{label(promo, status)}</span>
    </span>
  );
}
