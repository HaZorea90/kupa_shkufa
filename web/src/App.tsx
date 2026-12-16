import { useEffect, useMemo, useState } from "react";
import { CartBar, NoticeStrip, TopBar } from "./components/Chrome";
import { AboutScreen } from "./features/about/AboutScreen";
import { CartScreen } from "./features/cart/CartScreen";
import { ScanScreen } from "./features/scan/ScanScreen";
import { SearchScreen } from "./features/search/SearchScreen";
import { useCart } from "./lib/cart";
import { loadCatalog, type CatalogState } from "./lib/catalog";
import { computeStoreTotal } from "./lib/pricing";
import { takeScrollTarget, useRoute } from "./lib/route";

function Message({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="px-4 pt-10 text-center">
      <p className="text-h2 font-bold">{title}</p>
      {children && <div className="mt-2 text-body-sm text-ink-muted">{children}</div>}
    </div>
  );
}

export function App() {
  const route = useRoute();
  const lines = useCart();
  const [state, setState] = useState<CatalogState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    loadCatalog().then((next) => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Every screen opens at its top, unless the link asked for a section inside it.
  useEffect(() => {
    const target = takeScrollTarget();
    if (target) document.getElementById(target)?.scrollIntoView({ block: "start" });
    else window.scrollTo({ top: 0 });
  }, [route]);

  const catalog = state.status === "ready" ? state.catalog : null;
  const totals = useMemo(
    () =>
      catalog
        ? {
            stop: computeStoreTotal(catalog, lines, "stop"),
            kolbo: computeStoreTotal(catalog, lines, "kolbo"),
          }
        : null,
    [catalog, lines],
  );

  const showCartBar = (route === "search" || route === "scan") && !!totals;
  const count = totals?.stop.lines.length ?? 0;

  return (
    <div className="min-h-dvh">
      <TopBar route={route} />
      {catalog && <NoticeStrip catalog={catalog} />}
      <main className={`mx-auto max-w-[640px] ${showCartBar && count > 0 ? "pb-28" : "pb-10"}`}>
        {state.status === "loading" && <Message title="טוענים את המחירים..." />}
        {state.status === "missing" && (
          <Message title="עדיין אין קובץ מחירים">
            <p>
              בתיקיית הפרויקט מריצים את הפקודה{" "}
              <code dir="ltr" className="rounded-sm bg-surface-muted px-1">
                npm run prices
              </code>{" "}
              ומרעננים את העמוד.
            </p>
          </Message>
        )}
        {state.status === "error" && (
          <Message title="המחירים לא נטענו">
            <p>כדאי לבדוק את החיבור לאינטרנט ולרענן את העמוד.</p>
          </Message>
        )}
        {catalog && totals && route === "search" && <SearchScreen catalog={catalog} cart={lines} />}
        {catalog && totals && route === "scan" && <ScanScreen catalog={catalog} cart={lines} />}
        {catalog && totals && route === "cart" && (
          <CartScreen catalog={catalog} stop={totals.stop} kolbo={totals.kolbo} />
        )}
        {catalog && route === "about" && <AboutScreen catalog={catalog} />}
      </main>
      {showCartBar && totals && <CartBar stop={totals.stop} count={count} />}
    </div>
  );
}
