import { useState } from "react";
import { detectPlatform, isInstalled, promptInstall, useCanPromptInstall } from "../lib/install";
import { getFlag, setFlag } from "../lib/prefs";
import { go } from "../lib/route";
import { Button } from "./Button";
import { CloseIcon } from "./Icons";

const DISMISSED = "installHintDismissed";

/**
 * A card on phones that offers to put the site on the home screen. It is not shown
 * on computers, when the site already runs from the home screen, or after "not now".
 */
export function InstallHint() {
  const canPrompt = useCanPromptInstall();
  const [hidden, setHidden] = useState(
    () => getFlag(DISMISSED) || isInstalled() || detectPlatform() === "other",
  );
  if (hidden) return null;

  const dismiss = () => {
    setFlag(DISMISSED, true);
    setHidden(true);
  };

  return (
    <aside className="relative mt-3 rounded-lg bg-surface-warm p-4 pe-14" aria-label="הוספה למסך הבית">
      <button
        type="button"
        aria-label="לא עכשיו"
        onClick={dismiss}
        className="absolute end-1 top-1 grid size-12 place-items-center rounded-full text-ink-muted"
      >
        <CloseIcon />
      </button>
      <p className="text-body font-bold">קופה שקופה על מסך הבית</p>
      <p className="mt-1 text-body-sm text-ink-muted">
        אפשר להוסיף את האתר למסך הבית של הטלפון ולפתוח אותו בלחיצה אחת, כמו אפליקציה.
      </p>
      {canPrompt ? (
        <Button
          size="md"
          className="mt-3"
          onClick={async () => {
            if (await promptInstall()) setHidden(true);
          }}
        >
          הוספה למסך הבית
        </Button>
      ) : (
        <Button variant="secondary" size="md" className="mt-3 bg-surface" onClick={() => go("about", "install")}>
          איך מוסיפים?
        </Button>
      )}
    </aside>
  );
}
