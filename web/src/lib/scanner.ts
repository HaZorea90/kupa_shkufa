/**
 * Barcode reading from the camera.
 *
 * Chrome on Android has a built-in BarcodeDetector. Safari on iPhone does not, so the
 * open-source "barcode-detector" package (ZXing compiled to WebAssembly) is loaded
 * only when needed. Its .wasm file is served from this site, not from a CDN, so
 * scanning also works offline after the first visit.
 */
import wasmUrl from "zxing-wasm/reader/zxing_reader.wasm?url";

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e"] as const;

export interface Detector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}

type DetectorClass = {
  new (options: { formats: readonly string[] }): Detector;
  getSupportedFormats?: () => Promise<string[]>;
};

async function nativeDetector(): Promise<Detector | null> {
  const Native = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (!Native) return null;
  try {
    const supported = (await Native.getSupportedFormats?.()) ?? [];
    if (!supported.includes("ean_13")) return null;
    return new Native({ formats: FORMATS });
  } catch {
    return null;
  }
}

export async function createDetector(): Promise<Detector> {
  const native = await nativeDetector();
  if (native) return native;
  const { BarcodeDetector, prepareZXingModule } = await import("barcode-detector/ponyfill");
  prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) =>
        path.endsWith(".wasm") ? wasmUrl : prefix + path,
    },
  });
  return new BarcodeDetector({ formats: [...FORMATS] }) as unknown as Detector;
}

export async function openCamera(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new DOMException("camera API missing", "NotSupportedError");
  }
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
  });
}

export function stopCamera(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop());
}

/** A message a person can act on, for each way the camera can fail. */
export function cameraErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "אין הרשאה למצלמה. אפשר לאשר אותה בהגדרות הדפדפן, או להקליד את הברקוד למטה.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "לא נמצאה מצלמה במכשיר הזה. אפשר להקליד את הברקוד למטה.";
  }
  if (name === "NotSupportedError") {
    return "הדפדפן הזה לא מאפשר שימוש במצלמה כאן. אפשר להקליד את הברקוד למטה.";
  }
  return "המצלמה לא נפתחה. אפשר לנסות שוב, או להקליד את הברקוד למטה.";
}
