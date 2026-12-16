import { useDeferredValue, useMemo, useState } from "react";
import { BarcodeIcon, CloseIcon, SearchIcon } from "../../components/Icons";
import { InstallHint } from "../../components/InstallHint";
import { ProductRow } from "../../components/ProductRow";
import type { CartLine } from "../../lib/pricing";
import { activePromosFor } from "../../lib/pricing";
import type { Catalog } from "../../lib/catalog";
import { href } from "../../lib/route";
import { searchItems } from "../../lib/search";

const PAGE = 30;

// The search text survives a visit to the cart or to the scanner and back.
let lastQuery = "";

export function SearchScreen({ catalog, cart }: { catalog: Catalog; cart: CartLine[] }) {
  const [query, setQueryState] = useState(lastQuery);
  const [shown, setShown] = useState(PAGE);
  const deferred = useDeferredValue(query);
  const result = useMemo(() => searchItems(catalog, deferred, 300), [catalog, deferred]);
  const qtyByCode = useMemo(() => new Map(cart.map((line) => [line.code, line.qty])), [cart]);

  const setQuery = (value: string) => {
    lastQuery = value;
    setQueryState(value);
    setShown(PAGE);
  };
  const searching = deferred.trim().length >= 2;

  return (
    <div className="px-4 pt-6">
      <h1 className="text-h1 font-bold">כמה עולה הסל שלכם?</h1>
      <p className="mt-1 text-body-sm text-ink-muted">
        מחפשים או סורקים מוצרים, ורואים כמה הסל עולה בכל חנות.
      </p>

      <form role="search" className="mt-4 flex gap-2" onSubmit={(event) => event.preventDefault()}>
        <div className="relative min-w-0 flex-1">
          <SearchIcon className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="מוצר או ברקוד"
            aria-label="חיפוש מוצר לפי שם, יצרן או ברקוד"
            className="h-14 w-full rounded-md bg-surface-muted ps-12 pe-12 text-body text-ink placeholder:text-ink-muted [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              aria-label="ניקוי החיפוש"
              onClick={() => setQuery("")}
              className="absolute end-1 top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-full text-ink-muted"
            >
              <CloseIcon />
            </button>
          )}
        </div>
        <a
          href={href("scan")}
          className="on-dark flex h-14 shrink-0 items-center gap-2 rounded-md bg-cta px-4 font-bold text-on-dark"
        >
          <BarcodeIcon />
          סריקה
        </a>
      </form>

      <p className="mt-4 text-label text-ink-muted" role="status" aria-live="polite">
        {searching
          ? result.total === 0
            ? "לא נמצאו מוצרים"
            : result.total === 1
              ? "נמצא מוצר אחד"
              : `נמצאו ${result.total.toLocaleString("he-IL")} מוצרים`
          : `${catalog.items.length.toLocaleString("he-IL")} מוצרים מ${catalog.stores.stop.name}`}
      </p>

      {searching && result.total === 0 && (
        <div className="mt-3 rounded-lg bg-surface-warm p-4 text-body-sm">
          <p className="font-bold">לא מצאנו מוצר שמתאים לחיפוש הזה.</p>
          <p className="mt-1">אפשר לנסות מילה אחת בלבד, שם של יצרן, או לסרוק את הברקוד שעל המוצר.</p>
        </div>
      )}

      {!searching && (
        <ol className="mt-3 space-y-2 text-body-sm">
          {[
            "מקלידים שם של מוצר, או סורקים את הברקוד שעליו.",
            "מוסיפים לסל את מה שמתכננים לקנות.",
            "רואים כמה הסל עולה בכל חנות, ואפשר לשתף אותו.",
          ].map((step, index) => (
            <li key={step} className="flex items-start gap-3 rounded-lg bg-surface-cool p-4">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-label text-on-dark">
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      )}
      {!searching && <InstallHint />}

      <ul className="mt-3 space-y-2">
        {result.items.slice(0, shown).map((item) => (
          <ProductRow
            key={item.code}
            catalog={catalog}
            item={item}
            qty={qtyByCode.get(item.code) ?? 0}
            offers={activePromosFor(catalog, item).map((promo) => ({
              promo,
              status: promo.k === "info" ? "not-calculated" : "available",
            }))}
          />
        ))}
      </ul>

      {result.items.length > shown && (
        <button
          type="button"
          onClick={() => setShown(shown + PAGE)}
          className="mt-3 min-h-12 w-full rounded-md bg-surface-muted text-body-sm font-bold"
        >
          הצגת מוצרים נוספים
        </button>
      )}
      {result.total > result.items.length && shown >= result.items.length && (
        <p className="mt-3 text-center text-caption text-ink-muted">
          מוצגים {result.items.length} המוצרים הראשונים. מילה נוספת בחיפוש תצמצם את הרשימה.
        </p>
      )}
    </div>
  );
}
