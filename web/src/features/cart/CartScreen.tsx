import { useEffect, useState } from "react";
import { Button, LinkButton } from "../../components/Button";
import { CheckIcon, CopyIcon, ShareIcon, TrashIcon } from "../../components/Icons";
import { ProductRow } from "../../components/ProductRow";
import { TotalsCompare } from "../../components/TotalsCompare";
import { cart } from "../../lib/cart";
import type { Catalog } from "../../lib/catalog";
import { formatMoney } from "../../lib/format";
import type { StoreTotal } from "../../lib/pricing";
import { href } from "../../lib/route";
import { buildShareText, copyText, whatsappUrl } from "../../lib/share";

export function CartScreen({
  catalog,
  stop,
  kolbo,
}: {
  catalog: Catalog;
  stop: StoreTotal;
  kolbo: StoreTotal;
}) {
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (copied === "idle") return;
    const timer = setTimeout(() => setCopied("idle"), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  if (stop.lines.length === 0) {
    return (
      <div className="px-4 pt-6">
        <h1 className="text-h1 font-bold">הסל שלי</h1>
        <div className="mt-4 rounded-lg bg-surface-cool p-6 text-center">
          <p className="text-body font-bold">הסל ריק</p>
          <p className="mt-1 text-body-sm text-ink-muted">
            מוסיפים מוצרים מהחיפוש או מסריקת ברקוד, והסכום מתעדכן כאן.
          </p>
          <LinkButton href={href("search")} className="mt-4">
            לחיפוש מוצרים
          </LinkButton>
        </div>
      </div>
    );
  }

  const shareText = buildShareText(catalog, stop, kolbo);

  return (
    <div className="px-4 pt-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-h1 font-bold">הסל שלי</h1>
        {confirmClear ? (
          <span className="flex items-center gap-1">
            <Button
              variant="cta"
              size="md"
              onClick={() => {
                cart.clear();
                setConfirmClear(false);
              }}
            >
              כן, לרוקן
            </Button>
            <Button variant="secondary" size="md" onClick={() => setConfirmClear(false)}>
              ביטול
            </Button>
          </span>
        ) : (
          <Button variant="secondary" size="md" onClick={() => setConfirmClear(true)}>
            <TrashIcon width={20} height={20} />
            ריקון הסל
          </Button>
        )}
      </div>

      <div className="mt-4">
        <TotalsCompare catalog={catalog} stop={stop} kolbo={kolbo} />
      </div>

      {stop.pending.map(({ promo, missing }) => (
        <p key={promo.id} className="mt-3 rounded-lg bg-highlight p-3 text-body-sm">
          חסרים <strong className="num">{formatMoney(missing)}</strong> כדי לקבל בסטופ מרקט את המבצע:{" "}
          {promo.d}
        </p>
      ))}

      <h2 className="mt-6 text-h2 font-bold">
        {stop.lines.length === 1 ? "מוצר אחד בסל" : `${stop.lines.length} מוצרים בסל`}
      </h2>
      <ul className="mt-3 space-y-2">
        {stop.lines.map((line) => (
          <ProductRow
            key={line.item.code}
            catalog={catalog}
            item={line.item}
            qty={line.qty}
            offers={line.offers}
            line={line}
          />
        ))}
      </ul>

      <div className="mt-6 grid gap-2">
        <LinkButton href={whatsappUrl(shareText)} target="_blank" rel="noopener noreferrer" block>
          <ShareIcon />
          שיתוף הסל בוואטסאפ
        </LinkButton>
        <Button
          variant="secondary"
          block
          onClick={async () => setCopied((await copyText(shareText)) ? "done" : "failed")}
        >
          {copied === "done" ? <CheckIcon /> : <CopyIcon />}
          {copied === "done" ? "הסל הועתק" : "העתקת הסל כטקסט"}
        </Button>
        <p className="min-h-5 text-center text-caption text-ink-muted" role="status" aria-live="polite">
          {copied === "failed" && "ההעתקה לא הצליחה בדפדפן הזה. אפשר לשתף בוואטסאפ במקום."}
        </p>
      </div>

      <p className="mt-4 rounded-lg bg-surface-muted p-4 text-caption text-ink-muted">
        המחירים והמבצעים מוצגים לפי הפרסום היומי של החנויות, והסכום הוא הערכה. המחיר הקובע הוא המחיר
        בקופה. <a href={href("about")} className="font-bold text-brand underline">איך מחושב הסכום</a>
      </p>
    </div>
  );
}
