import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Button, LinkButton } from "../../components/Button";
import { ProductRow } from "../../components/ProductRow";
import type { Catalog, Item } from "../../lib/catalog";
import type { CartLine } from "../../lib/pricing";
import { activePromosFor } from "../../lib/pricing";
import { href } from "../../lib/route";
import {
  cameraErrorMessage,
  createDetector,
  openCamera,
  stopCamera,
  type Detector,
} from "../../lib/scanner";

type State =
  | { step: "starting" }
  | { step: "scanning" }
  | { step: "found"; item: Item }
  | { step: "not-found"; code: string }
  | { step: "error"; message: string };

const SCAN_EVERY_MS = 200;

/** A scanned code can differ from the published one by leading zeros (UPC against EAN). */
export function findByBarcode(catalog: Catalog, raw: string): Item | undefined {
  const code = raw.replace(/\D/g, "");
  if (!code) return undefined;
  const stripped = code.replace(/^0+/, "");
  for (const candidate of [code, `0${code}`, stripped, stripped.padStart(13, "0")]) {
    const item = catalog.byCode.get(candidate);
    if (item) return item;
  }
  return undefined;
}

export function ScanScreen({ catalog, cart }: { catalog: Catalog; cart: CartLine[] }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<State>({ step: "starting" });
  const [manual, setManual] = useState("");
  const scanning = state.step === "starting" || state.step === "scanning";

  const lookup = useCallback(
    (code: string) => {
      const item = findByBarcode(catalog, code);
      navigator.vibrate?.(60);
      setState(item ? { step: "found", item } : { step: "not-found", code });
    },
    [catalog],
  );

  useEffect(() => {
    if (!scanning) return;
    let stream: MediaStream | null = null;
    let detector: Detector | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const tick = async () => {
      if (cancelled) return;
      const video = videoRef.current;
      if (video && detector && video.readyState >= 2) {
        try {
          const [hit] = await detector.detect(video);
          if (hit?.rawValue && !cancelled) return lookup(hit.rawValue);
        } catch {
          // A frame that could not be read is not an error; the next one is tried.
        }
      }
      timer = setTimeout(tick, SCAN_EVERY_MS);
    };

    (async () => {
      try {
        [stream, detector] = await Promise.all([openCamera(), createDetector()]);
        if (cancelled) return stopCamera(stream);
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
        }
        setState((current) => (current.step === "starting" ? { step: "scanning" } : current));
        tick();
      } catch (error) {
        stopCamera(stream);
        if (!cancelled) setState({ step: "error", message: cameraErrorMessage(error) });
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      stopCamera(stream);
    };
  }, [scanning, lookup]);

  const submitManual = (event: FormEvent) => {
    event.preventDefault();
    if (manual.trim()) lookup(manual);
  };
  const again = () => {
    setManual("");
    setState({ step: "starting" });
  };
  const qtyOf = (item: Item) => cart.find((line) => line.code === item.code)?.qty ?? 0;

  return (
    <div className="px-4 pt-6">
      <h1 className="text-h1 font-bold">סריקת ברקוד</h1>

      {scanning && (
        <>
          <p className="mt-1 text-body-sm text-ink-muted" role="status" aria-live="polite">
            {state.step === "starting"
              ? "פותחים את המצלמה..."
              : "מכוונים את המצלמה אל הברקוד שעל המוצר."}
          </p>
          <div className="relative mt-4 aspect-[4/3] overflow-hidden rounded-lg bg-ink">
            <video ref={videoRef} playsInline muted className="size-full object-cover" />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-8 top-1/2 h-28 -translate-y-1/2 rounded-lg border-4 border-on-dark/90"
            />
          </div>
        </>
      )}

      {state.step === "error" && (
        <p className="mt-4 rounded-lg bg-surface-warm p-4 text-body-sm" role="alert">
          {state.message}
        </p>
      )}

      {state.step === "found" && (
        <div className="mt-4">
          <p className="text-body-sm text-ink-muted" role="status">
            המוצר נמצא:
          </p>
          <ul className="mt-2">
            <ProductRow
              catalog={catalog}
              item={state.item}
              qty={qtyOf(state.item)}
              offers={activePromosFor(catalog, state.item).map((promo) => ({
                promo,
                status: promo.k === "info" ? "not-calculated" : "available",
              }))}
            />
          </ul>
        </div>
      )}

      {state.step === "not-found" && (
        <div className="mt-4 rounded-lg bg-surface-warm p-4 text-body-sm" role="status">
          <p className="font-bold">
            הברקוד <span className="num">{state.code}</span> לא נמצא ברשימת המחירים.
          </p>
          <p className="mt-1">
            ייתכן שהמוצר לא נמכר בסטופ מרקט הזורע, או שהוא נמכר לפי משקל ואין לו ברקוד של יצרן.
          </p>
        </div>
      )}

      {!scanning && (
        <div className="mt-4 grid gap-2">
          <Button variant="cta" block onClick={again}>
            {state.step === "error" ? "ניסיון נוסף" : "סריקת מוצר נוסף"}
          </Button>
          <LinkButton variant="secondary" href={href("cart")} block>
            לסל שלי
          </LinkButton>
        </div>
      )}

      <form onSubmit={submitManual} className="mt-6">
        <label htmlFor="manual-barcode" className="text-label text-ink-muted">
          אפשר גם להקליד את המספר שמתחת לברקוד
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="manual-barcode"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            dir="ltr"
            value={manual}
            onChange={(event) => setManual(event.target.value.replace(/\D/g, ""))}
            placeholder="7290000000000"
            className="h-14 min-w-0 flex-1 rounded-md bg-surface-muted px-4 text-body placeholder:text-border-strong"
          />
          <Button type="submit" variant="primary" disabled={!manual.trim()}>
            בדיקה
          </Button>
        </div>
      </form>
    </div>
  );
}
