import type { Catalog, StoreId } from "../lib/catalog";
import { formatMoney } from "../lib/format";
import { compareTotals, type StoreTotal } from "../lib/pricing";

function Card({
  name,
  total,
  tone,
  badge,
}: {
  name: string;
  total: StoreTotal;
  tone: "plain" | "cheaper" | "pricier" | "soon";
  badge?: string;
}) {
  const background = {
    plain: "bg-surface-cool",
    cheaper: "bg-positive-tint",
    pricier: "bg-surface-muted",
    soon: "bg-surface-muted",
  }[tone];
  return (
    <div className={`flex min-h-36 min-w-0 flex-col rounded-lg p-3 min-[380px]:p-4 ${background}`}>
      <h3 className="text-label text-ink-muted">{name}</h3>
      {total.available ? (
        <>
          <p className="num mt-1 text-h1 font-bold min-[380px]:text-total">{formatMoney(total.total)}</p>
          {badge && (
            <p
              className={`mt-1 self-start rounded-sm px-2 py-0.5 text-label ${
                tone === "cheaper" ? "bg-surface text-positive-ink" : "bg-diff-tint text-ink"
              }`}
            >
              {badge}
            </p>
          )}
          {total.savings > 0 && (
            <p className="mt-auto pt-2 text-caption text-ink-muted">
              כולל מבצעים בסך <span className="num">{formatMoney(total.savings)}</span>
            </p>
          )}
          {total.missingItems.length > 0 && (
            <p className="mt-auto pt-2 text-caption text-ink-muted">
              {total.missingItems.length === 1
                ? "מוצר אחד מהסל לא נמצא בחנות הזאת"
                : `${total.missingItems.length} מוצרים מהסל לא נמצאו בחנות הזאת`}
            </p>
          )}
        </>
      ) : (
        <>
          <p className="mt-1 text-h1 font-bold text-ink-muted min-[380px]:text-total">בקרוב</p>
          <p className="mt-auto pt-2 text-caption text-ink-muted">המחירים עוד לא זמינים</p>
        </>
      )}
    </div>
  );
}

/** The two totals side by side. A difference appears only when the comparison is fair. */
export function TotalsCompare({
  catalog,
  stop,
  kolbo,
}: {
  catalog: Catalog;
  stop: StoreTotal;
  kolbo: StoreTotal;
}) {
  const comparison = compareTotals(stop, kolbo);
  const tone = (store: StoreId, total: StoreTotal) => {
    if (!total.available) return "soon" as const;
    if (!comparison || comparison.cheaper === null) return "plain" as const;
    return comparison.cheaper === store ? ("cheaper" as const) : ("pricier" as const);
  };
  const badge = (store: StoreId) => {
    if (!comparison) return undefined;
    if (comparison.cheaper === null) return "אותו מחיר";
    return comparison.cheaper === store
      ? "זול יותר"
      : `יותר ב-${formatMoney(comparison.difference)}`;
  };
  return (
    <section aria-label="סך הכול בכל חנות" aria-live="polite" className="grid grid-cols-2 gap-3">
      <Card name={catalog.stores.stop.name} total={stop} tone={tone("stop", stop)} badge={badge("stop")} />
      <Card
        name={catalog.stores.kolbo.name}
        total={kolbo}
        tone={tone("kolbo", kolbo)}
        badge={badge("kolbo")}
      />
    </section>
  );
}
