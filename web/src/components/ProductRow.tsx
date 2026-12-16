import type { Catalog, Item, StoreId } from "../lib/catalog";
import { formatMoney, unitPrice } from "../lib/format";
import type { LineOffer, LineResult } from "../lib/pricing";
import { PromoChip } from "./PromoChip";
import { QtyStepper } from "./QtyStepper";

const SHORT_NAMES: Record<StoreId, string> = { stop: "סטופ מרקט", kolbo: "כלבו" };

function StorePrice({ catalog, item, store }: { catalog: Catalog; item: Item; store: StoreId }) {
  const info = catalog.stores[store];
  const price = item.prices[store];
  let value = <span className="text-body-sm text-ink-muted">בקרוב</span>;
  if (info.available) {
    value =
      price === null ? (
        <span className="text-body-sm text-ink-muted">אין בחנות</span>
      ) : (
        <span className="whitespace-nowrap text-body font-bold">
          <span className="num">{formatMoney(price)}</span>
          {item.weighted && <span className="text-caption font-normal"> לק״ג</span>}
        </span>
      );
  }
  const perUnit = info.available ? unitPrice(price, item.pack) : null;
  return (
    <div className="flex flex-col">
      <span className="text-caption text-ink-muted">{SHORT_NAMES[store]}</span>
      {value}
      {perUnit && (
        <span className="text-caption text-ink-muted">
          <span className="num">{formatMoney(perUnit.value)}</span> {perUnit.per}
        </span>
      )}
    </div>
  );
}

interface Props {
  catalog: Catalog;
  item: Item;
  qty: number;
  offers: LineOffer[];
  /** In the cart: the line as calculated, to show its total. */
  line?: LineResult;
}

export function ProductRow({ catalog, item, qty, offers, line }: Props) {
  const meta = [item.maker, item.size].filter(Boolean).join(" · ");
  return (
    <li className="rounded-lg bg-surface-muted p-4">
      <h3 className="text-body font-bold leading-6">{item.name}</h3>
      {meta && <p className="mt-0.5 text-caption text-ink-muted">{meta}</p>}

      {offers.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {offers.slice(0, 3).map((offer) => (
            <PromoChip key={offer.promo.id} promo={offer.promo} status={offer.status} />
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex gap-5">
          <StorePrice catalog={catalog} item={item} store="stop" />
          <StorePrice catalog={catalog} item={item} store="kolbo" />
        </div>
        <div className="ms-auto">
          <QtyStepper item={item} qty={qty} />
        </div>
      </div>

      {line && line.total !== null && (
        <p className="mt-3 flex items-baseline justify-between gap-3 text-body-sm">
          <span className="text-ink-muted">סך הכול לשורה</span>
          <span className="inline-flex items-baseline gap-2 whitespace-nowrap">
            {line.saving > 0 && line.base !== null && (
              <s className="num text-ink-muted">{formatMoney(line.base)}</s>
            )}
            <strong className="num text-body">{formatMoney(line.total)}</strong>
          </span>
        </p>
      )}
    </li>
  );
}
