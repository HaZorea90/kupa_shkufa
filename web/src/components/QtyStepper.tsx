import { cart, nextQty } from "../lib/cart";
import type { Item } from "../lib/catalog";
import { formatQty } from "../lib/format";
import { MinusIcon, PlusIcon, TrashIcon } from "./Icons";

const ROUND =
  "grid size-12 shrink-0 place-items-center rounded-full transition-[filter] active:brightness-90";

/** A plus button while the product is not in the cart; minus, quantity and plus once it is. */
export function QtyStepper({ item, qty }: { item: Item; qty: number }) {
  if (qty <= 0) {
    return (
      <button
        type="button"
        className={`${ROUND} bg-brand text-on-dark`}
        aria-label={`הוספת ${item.name} לסל`}
        onClick={() => cart.step(item.code, 1, item.weighted)}
      >
        <PlusIcon />
      </button>
    );
  }
  const removes = nextQty(qty, -1, item.weighted) <= 0;
  return (
    <div className="flex items-center gap-1 rounded-full bg-surface" role="group" aria-label="כמות">
      <button
        type="button"
        className={`${ROUND} bg-surface text-ink`}
        aria-label={removes ? `הסרת ${item.name} מהסל` : "הפחתה"}
        onClick={() => cart.step(item.code, -1, item.weighted)}
      >
        {removes ? <TrashIcon /> : <MinusIcon />}
      </button>
      <span className="min-w-16 whitespace-nowrap px-1 text-center text-body font-bold" aria-live="polite">
        {formatQty(qty, item.weighted)}
      </span>
      <button
        type="button"
        className={`${ROUND} bg-brand text-on-dark`}
        aria-label="הוספה"
        onClick={() => cart.step(item.code, 1, item.weighted)}
      >
        <PlusIcon />
      </button>
    </div>
  );
}
