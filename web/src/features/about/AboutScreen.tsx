import type { ReactNode } from "react";
import { LinkButton } from "../../components/Button";
import { SITE } from "../../config";
import type { Catalog } from "../../lib/catalog";
import { formatUpdateTime } from "../../lib/format";
import { detectPlatform } from "../../lib/install";

function Section({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section id={id} className="mt-3 scroll-mt-20 rounded-lg bg-surface-muted p-4">
      <h2 className="text-h2 font-bold">{title}</h2>
      <div className="mt-2 space-y-2 text-body-sm">{children}</div>
    </section>
  );
}

const INSTALL_STEPS = {
  ios: {
    title: "באייפון",
    steps: [
      "פותחים את האתר בדפדפן Safari.",
      "לוחצים על כפתור השיתוף: ריבוע עם חץ שפונה למעלה.",
      "גוללים ברשימה ובוחרים ״הוסף למסך הבית״.",
      "לוחצים על ״הוסף״.",
    ],
  },
  android: {
    title: "באנדרואיד",
    steps: [
      "פותחים את האתר בדפדפן Chrome.",
      "לוחצים על שלוש הנקודות בפינה העליונה.",
      "בוחרים ״הוספה למסך הבית״ או ״התקנת האפליקציה״.",
      "מאשרים.",
    ],
  },
};

export function AboutScreen({ catalog }: { catalog: Catalog }) {
  const { stop, kolbo } = catalog.stores;
  // The phone's own instructions come first.
  const installOrder =
    detectPlatform() === "android" ? (["android", "ios"] as const) : (["ios", "android"] as const);

  return (
    <div className="px-4 pt-6">
      <h1 className="text-h1 font-bold">על המחירים</h1>
      <p className="mt-1 text-body-sm text-ink-muted">
        {SITE.name} מציגה כמה עולה סל קניות בכל אחת מהחנויות בקיבוץ, בלי המלצות ובלי פרסומות.
      </p>

      <Section title="מאיפה המחירים">
        <p>
          <strong>{stop.name}:</strong> המחירים והמבצעים נלקחים מהקבצים שהרשת מפרסמת בכל יום לפי חוק
          שקיפות המחירים. עדכון אחרון של המחירים: {formatUpdateTime(stop.priceFileTime)}. עדכון
          אחרון של המבצעים: {formatUpdateTime(stop.promoFileTime)}.
        </p>
        <p>
          <strong>{kolbo.name}:</strong>{" "}
          {kolbo.available
            ? "המחירים מתקבלים ממערכת הקופות של הכלבו."
            : "המחירים עוד לא זמינים באתר. הם יתווספו כשיתקבלו מהכלבו, ואז הסכומים יוצגו זה לצד זה."}
        </p>
      </Section>

      <Section title="איך מחושב הסכום">
        <p>הסכום הוא מחיר המדף של כל מוצר כפול הכמות, פחות המבצעים שהאתר יודע לחשב.</p>
        <p>
          מבצע בקנייה מעל סכום מסוים נכלל רק כשהסל עובר את הסכום הזה. מבצעים למחזיקי קופון, לעובדים
          או לשעות מסוימות לא נכללים, ומבצע שלא נכלל מסומן ליד המוצר.
        </p>
        <p>
          המחיר ל-100 גרם, ל-100 מ״ל או ליחידה מחושב לפי גודל האריזה שהחנות מפרסמת, ונועד להשוואה בין
          אריזות בגדלים שונים.
        </p>
        <p>
          מוצרים שנמכרים לפי משקל מחושבים לפי קילוגרם. אפשר לבחור כמות מ-100 גרם, והמשקל בפועל נקבע
          בשקילה בחנות.
        </p>
        <p>
          שני מוצרים מוצגים זה מול זה רק כשהברקוד שלהם זהה בשתי החנויות. מוצר שנמכר רק באחת מהן
          מסומן כך.
        </p>
      </Section>

      <Section title="הוספה למסך הבית" id="install">
        <p>אפשר להוסיף את האתר למסך הבית של הטלפון, ולפתוח אותו בלחיצה אחת כמו אפליקציה.</p>
        {installOrder.map((key) => (
          <div key={key}>
            <h3 className="mt-3 font-bold">{INSTALL_STEPS[key].title}</h3>
            <ol className="mt-1 list-decimal space-y-1 ps-6">
              {INSTALL_STEPS[key].steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        ))}
      </Section>

      <Section title="חשוב לדעת">
        <p>
          המחירים מתעדכנים פעם ביום, ובמהלך היום החנות יכולה לשנות מחיר. הסכום שמוצג כאן הוא הערכה,
          והמחיר הקובע הוא המחיר בקופה.
        </p>
        <p>הסל נשמר במכשיר שלכם בלבד. האתר לא אוסף פרטים אישיים ולא דורש הרשמה.</p>
      </Section>

      <Section title="מי עומד מאחורי האתר">
        <p>
          האתר הוא יוזמה פרטית של תושב הקיבוץ, ללא מטרת רווח. הוא לא שייך לכלבו, לקיבוץ או לסטופ
          מרקט, ולא פועל מטעמם.
        </p>
        {SITE.repoUrl && (
          <p>
            הקוד של האתר פתוח לעיון:{" "}
            <a href={SITE.repoUrl} className="font-bold text-brand underline" dir="ltr">
              {SITE.repoUrl.replace(/^https?:\/\//, "")}
            </a>
          </p>
        )}
        {SITE.contactUrl && (
          <LinkButton href={SITE.contactUrl} variant="primary" size="md" className="mt-2">
            יצירת קשר
          </LinkButton>
        )}
      </Section>
    </div>
  );
}
