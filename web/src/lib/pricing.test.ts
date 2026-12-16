import { describe, expect, it } from "vitest";
import { decodeCatalog, type Promo } from "./catalog";
import { formatMoney, formatUpdateTime, unitPrice } from "./format";
import { compareTotals, computeStoreTotal } from "./pricing";
import { normalize, searchItems } from "./search";
import { buildShareText } from "./share";

const NOW = "2026-12-16T10:00";
const YEAR = { s: "2026-01-01T00:00", e: "2026-12-31T23:59" };

// index: 0 noodles A, 1 noodles B, 2 cottage, 3 corn, 4 candy, 5 lemons (weighed), 6 only in Stop
function catalog(promos: Promo[], kolboAvailable = false) {
  return decodeCatalog({
    version: 1,
    generatedAt: "2026-12-16T00:30:00+02:00",
    stores: {
      stop: { name: "סטופ מרקט הזורע", available: true, priceFileTime: "2026-12-16T00:10:19" },
      kolbo: { name: "כלבו הזורע", available: kolboAvailable },
    },
    items: [
      ["1001", "נודלס ראמן חריף", "ט.אבן", "120 גרם", 0, 11.9, 12.5],
      ["1002", "נודלס ראמן עוף", "ט.אבן", "120 גרם", 0, 11.9, 12.5],
      ["1003", "קוטג' 5%", "תנובה", "250 גרם", 0, 6.3, 6.9, 250, 1],
      ["1004", "תירס מתוק", "", "320 גרם", 0, 5.9, 5.5],
      ["1005", "סוכריות כיפי", "וונדרס", "", 0, 9.9, 10.9],
      ["279", "לימון ברשת", "", "", 1, 5.9, 6.9],
      ["1007", "מוצר שיש רק בסטופ", "", "", 0, 20, null],
    ],
    promos,
  });
}

const bundle: Promo = { id: "b", d: "נודלס 2 ב-20", ...YEAR, k: "bundle", q: 2, p: 20, i: [0, 1] };

describe("store totals", () => {
  it("adds shelf prices when there are no promotions", () => {
    const total = computeStoreTotal(
      catalog([]),
      [
        { code: "1003", qty: 2 },
        { code: "279", qty: 1.5 },
      ],
      "stop",
      NOW,
    );
    expect(total.total).toBe(21.45); // 2 × 6.30 + 1.5 × 5.90
    expect(total.savings).toBe(0);
  });

  it("applies a mix-and-match bundle once per full set", () => {
    const total = computeStoreTotal(
      catalog([bundle]),
      [
        { code: "1001", qty: 2 },
        { code: "1002", qty: 1 },
      ],
      "stop",
      NOW,
    );
    expect(total.base).toBe(35.7);
    expect(total.total).toBe(31.9); // one set for 20 + one unit at 11.90
    expect(total.lines[0].offers[0].status).toBe("applied");
  });

  it("shows a bundle as available when the cart holds too few units", () => {
    const total = computeStoreTotal(catalog([bundle]), [{ code: "1001", qty: 1 }], "stop", NOW);
    expect(total.total).toBe(11.9);
    expect(total.lines[0].offers[0].status).toBe("available");
  });

  it("ignores promotions that have not started or have ended", () => {
    const ended = { ...bundle, e: "2026-12-15T23:59" };
    const future = { ...bundle, id: "f", s: "2026-12-17T00:00" };
    const total = computeStoreTotal(
      catalog([ended, future]),
      [{ code: "1001", qty: 2 }],
      "stop",
      NOW,
    );
    expect(total.total).toBe(23.8);
    expect(total.lines[0].offers).toHaveLength(0);
  });

  it("applies a sale price and never raises the price", () => {
    const sale: Promo = { id: "s", d: "במבצע 4.90", ...YEAR, k: "price", q: 1, p: 4.9, i: [2] };
    const worse: Promo = { id: "w", d: "מחיר גבוה", ...YEAR, k: "price", q: 1, p: 9, i: [2] };
    const total = computeStoreTotal(
      catalog([sale, worse]),
      [{ code: "1003", qty: 3 }],
      "stop",
      NOW,
    );
    expect(total.total).toBe(14.7);
    expect(total.savings).toBe(4.2);
  });

  it("uses a unit in one promotion only, the one that saves more", () => {
    const sale: Promo = { id: "s", d: "במבצע 11", ...YEAR, k: "price", q: 1, p: 11, i: [0] };
    const total = computeStoreTotal(catalog([bundle, sale]), [{ code: "1001", qty: 2 }], "stop", NOW);
    expect(total.total).toBe(20); // the bundle saves 3.80, the sale price only 1.80
  });

  it("keeps a minimum-purchase promotion for carts above the minimum", () => {
    const corn: Promo = {
      id: "c",
      d: "תירס 3 ב-10 בקנייה מעל 100",
      ...YEAR,
      k: "bundle",
      q: 3,
      p: 10,
      mp: 100,
      i: [3],
    };
    const small = computeStoreTotal(catalog([corn]), [{ code: "1004", qty: 3 }], "stop", NOW);
    expect(small.total).toBe(17.7);
    expect(small.pending).toHaveLength(1);
    expect(small.pending[0].missing).toBe(82.3);
    expect(small.lines[0].offers[0].status).toBe("needs-total");

    const big = computeStoreTotal(
      catalog([corn]),
      [
        { code: "1004", qty: 3 },
        { code: "1007", qty: 5 },
      ],
      "stop",
      NOW,
    );
    expect(big.total).toBe(110); // 100 + 10
    expect(big.pending).toHaveLength(0);
  });

  it("handles 1+1 with a redemption limit", () => {
    const onePlusOne: Promo = {
      id: "o",
      d: "1+1",
      ...YEAR,
      k: "bxgy",
      q: 1,
      tq: 1,
      p: 0,
      lim: 1,
      i: [4],
    };
    const total = computeStoreTotal(catalog([onePlusOne]), [{ code: "1005", qty: 4 }], "stop", NOW);
    expect(total.total).toBe(29.7); // one free unit only, because of the limit
  });

  it("handles a weighed product with a minimum and a maximum quantity", () => {
    const lemons: Promo = {
      id: "l",
      d: "לימון 4.90 לק״ג",
      ...YEAR,
      k: "price",
      q: 0.01,
      p: 4.9,
      mx: 3,
      i: [5],
    };
    const total = computeStoreTotal(catalog([lemons]), [{ code: "279", qty: 4 }], "stop", NOW);
    expect(total.total).toBe(20.6); // 3 kg at 4.90 + 1 kg at 5.90
  });

  it("never applies text-only promotions, but lists them", () => {
    const info: Promo = { id: "i", d: "רק בסופי שבוע", ...YEAR, k: "info", i: [2] };
    const total = computeStoreTotal(catalog([info]), [{ code: "1003", qty: 1 }], "stop", NOW);
    expect(total.total).toBe(6.3);
    expect(total.lines[0].offers[0].status).toBe("not-calculated");
  });

  it("skips unknown barcodes left in an old cart", () => {
    const total = computeStoreTotal(catalog([]), [{ code: "nope", qty: 1 }], "stop", NOW);
    expect(total.lines).toHaveLength(0);
    expect(total.total).toBe(0);
  });
});

describe("comparison between the stores", () => {
  const cartLines = [
    { code: "1003", qty: 2 },
    { code: "1004", qty: 1 },
  ];

  it("is not shown while a store has no prices", () => {
    const data = catalog([]);
    const stop = computeStoreTotal(data, cartLines, "stop", NOW);
    const kolbo = computeStoreTotal(data, cartLines, "kolbo", NOW);
    expect(compareTotals(stop, kolbo)).toBeNull();
  });

  it("reports the cheaper store and the difference in shekels", () => {
    const data = catalog([], true);
    const stop = computeStoreTotal(data, cartLines, "stop", NOW);
    const kolbo = computeStoreTotal(data, cartLines, "kolbo", NOW);
    expect(stop.total).toBe(18.5);
    expect(kolbo.total).toBe(19.3);
    expect(compareTotals(stop, kolbo)).toEqual({ cheaper: "stop", difference: 0.8 });
  });

  it("is not shown when one store lacks a product from the cart", () => {
    const data = catalog([], true);
    const lines = [...cartLines, { code: "1007", qty: 1 }];
    const stop = computeStoreTotal(data, lines, "stop", NOW);
    const kolbo = computeStoreTotal(data, lines, "kolbo", NOW);
    expect(kolbo.missingItems.map((item) => item.code)).toEqual(["1007"]);
    expect(compareTotals(stop, kolbo)).toBeNull();
  });
});

describe("search", () => {
  const data = catalog([]);

  it("ignores quote marks and final letters", () => {
    expect(normalize("קוטג' 5%")).toBe("קוטג 5%");
    expect(normalize("לימון")).toBe(normalize("לימונ"));
    expect(searchItems(data, "קוטג").items[0].code).toBe("1003");
  });

  it("needs every word, in any order", () => {
    expect(searchItems(data, "עוף נודלס").items.map((item) => item.code)).toEqual(["1002"]);
    expect(searchItems(data, "נודלס").total).toBe(2);
    expect(searchItems(data, "נודלס שוקולד").total).toBe(0);
  });

  it("finds by maker and by barcode", () => {
    expect(searchItems(data, "תנובה").items[0].code).toBe("1003");
    expect(searchItems(data, "1005").items[0].code).toBe("1005");
    expect(searchItems(data, "279").items[0].code).toBe("279");
  });

  it("waits for two characters", () => {
    expect(searchItems(data, "נ").total).toBe(0);
  });
});

describe("price per unit of measure", () => {
  const data = catalog([]);

  it("is per 100 grams for a package sold by weight content", () => {
    const cottage = data.byCode.get("1003")!;
    expect(cottage.pack).toEqual({ qty: 250, kind: "g" });
    expect(unitPrice(cottage.prices.stop, cottage.pack)).toEqual({ value: 2.52, per: "ל-100 גרם" });
    expect(unitPrice(cottage.prices.kolbo, cottage.pack)).toEqual({ value: 2.76, per: "ל-100 גרם" });
  });

  it("is per 100 ml for liquids and per unit for packs", () => {
    expect(unitPrice(12.9, { qty: 1500, kind: "ml" })).toEqual({ value: 0.86, per: "ל-100 מ״ל" });
    expect(unitPrice(25.9, { qty: 20, kind: "u" })).toEqual({ value: 1.3, per: "ליחידה" });
  });

  it("is absent when the size or the price is unknown", () => {
    expect(data.byCode.get("1001")!.pack).toBeNull(); // a row from version 1 of the file
    expect(unitPrice(null, { qty: 250, kind: "g" })).toBeNull();
    expect(unitPrice(6.3, null)).toBeNull();
  });
});

describe("text", () => {
  it("formats money with two decimals", () => {
    expect(formatMoney(5.4)).toBe("5.40 ₪");
    expect(formatMoney(1.005)).toBe("1.01 ₪");
  });

  it("describes the update time relative to today", () => {
    expect(formatUpdateTime("2026-12-16T00:10:19", NOW)).toBe("היום ב-00:10");
    expect(formatUpdateTime("2026-12-15T21:43:17", NOW)).toBe("אתמול ב-21:43");
    expect(formatUpdateTime("2026-12-01T08:05:00", NOW)).toBe("1.12 ב-08:05");
  });

  it("builds the share text", () => {
    const data = catalog([bundle]);
    const lines = [
      { code: "1001", qty: 2 },
      { code: "279", qty: 1.5 },
    ];
    const text = buildShareText(
      data,
      computeStoreTotal(data, lines, "stop", NOW),
      computeStoreTotal(data, lines, "kolbo", NOW),
      NOW,
    );
    expect(text).toContain("הסל שלי בקופה שקופה, 16.12.2026");
    expect(text).toContain("• 2 × נודלס ראמן חריף, 120 גרם: 20.00 ₪");
    expect(text).toContain("• 1.5 ק״ג × לימון ברשת: 8.85 ₪");
    expect(text).toContain("סך הכול בסטופ מרקט הזורע: 28.85 ₪");
    expect(text).toContain("כלבו הזורע: המחירים יתווספו בקרוב");
  });
});
