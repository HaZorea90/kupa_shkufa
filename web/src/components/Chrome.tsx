import type { Catalog } from "../lib/catalog";
import { daysOld, formatMoney, formatUpdateTime } from "../lib/format";
import type { StoreTotal } from "../lib/pricing";
import { href, type Route } from "../lib/route";
import { SITE } from "../config";
import { BackIcon, BasketIcon, InfoIcon } from "./Icons";

export function TopBar({ route }: { route: Route }) {
  return (
    <header className="on-dark sticky top-0 z-20 bg-brand text-on-dark">
      <div className="mx-auto flex h-14 max-w-[640px] items-center justify-between px-2">
        {route === "search" ? (
          <a href={href("search")} className="px-2 text-h2 font-bold">
            {SITE.name}
          </a>
        ) : (
          <a
            href={href("search")}
            className="flex min-h-12 items-center gap-2 rounded-md px-2 text-body-sm font-bold"
          >
            <BackIcon />
            חזרה לחיפוש
          </a>
        )}
        {route !== "about" && (
          <a
            href={href("about")}
            className="flex min-h-12 items-center gap-2 rounded-md px-2 text-body-sm"
          >
            <InfoIcon />
            על המחירים
          </a>
        )}
      </div>
    </header>
  );
}

/** The yellow strip under the top bar: when the prices were updated. */
export function NoticeStrip({ catalog }: { catalog: Catalog }) {
  const stamp = catalog.stores.stop.priceFileTime;
  const age = daysOld(stamp);
  const stale = age !== null && age >= 2;
  return (
    <p className="bg-highlight px-4 py-2 text-center text-label text-ink" role="status">
      {stale
        ? `שימו לב: המחירים עודכנו לאחרונה לפני ${age} ימים`
        : `מחירי סטופ מרקט עודכנו ${formatUpdateTime(stamp)}`}
      {!catalog.stores.kolbo.available && " · מחירי הכלבו יתווספו בקרוב"}
    </p>
  );
}

/** Fixed bar at the bottom of the search and scan screens, leading to the cart. */
export function CartBar({ stop, count }: { stop: StoreTotal; count: number }) {
  if (count === 0) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 bg-surface pb-[env(safe-area-inset-bottom)] shadow-raised">
      <div className="mx-auto max-w-[640px] p-3">
        <a
          href={href("cart")}
          className="on-dark flex min-h-14 items-center justify-between gap-3 rounded-md bg-brand px-4 font-bold text-on-dark"
        >
          <span className="flex items-center gap-2">
            <BasketIcon />
            הסל שלי · {count === 1 ? "מוצר אחד" : `${count} מוצרים`}
          </span>
          <span className="num">{formatMoney(stop.total)}</span>
        </a>
      </div>
    </div>
  );
}
