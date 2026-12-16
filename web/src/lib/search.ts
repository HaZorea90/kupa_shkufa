import type { Catalog, Item } from "./catalog";

const FINAL_LETTERS: Record<string, string> = { ך: "כ", ם: "מ", ן: "נ", ף: "פ", ץ: "צ" };

/**
 * Makes Hebrew text forgiving to search: lower case, no niqqud, no quote marks
 * (so קוטג' and קוטג match), final letters folded, punctuation turned into spaces.
 */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[֑-ׇ]/g, "")
    .replace(/['"`׳״’]/g, "")
    .replace(/[ךםןףץ]/g, (letter) => FINAL_LETTERS[letter])
    .replace(/[^0-9a-zא-ת%.]+/g, " ")
    .trim();
}

function score(item: Item, tokens: string[]): number {
  const haystack = item.haystack;
  let total = 0;
  for (const token of tokens) {
    const at = haystack.indexOf(token);
    if (at === -1) return -1;
    if (at === 0) total += 30;
    else if (haystack[at - 1] === " ") total += 15;
  }
  // Shorter names first: "חלב 3%" before "שוקולד חלב עם אגוזים".
  return total + Math.max(0, 40 - item.name.length) / 4;
}

export interface SearchResult {
  /** The first ``limit`` matches, best first. */
  items: Item[];
  /** How many products match in total. */
  total: number;
}

export function searchItems(catalog: Catalog, query: string, limit = 60): SearchResult {
  const trimmed = query.trim();
  if (trimmed.length < 2) return { items: [], total: 0 };

  if (/^\d{3,}$/.test(trimmed)) {
    const exact = catalog.byCode.get(trimmed);
    const partial = catalog.items.filter(
      (item) => item !== exact && item.code.length > 4 && item.code.includes(trimmed),
    );
    const all = exact ? [exact, ...partial] : partial;
    return { items: all.slice(0, limit), total: all.length };
  }

  const tokens = normalize(trimmed).split(" ").filter(Boolean);
  if (tokens.length === 0) return { items: [], total: 0 };
  const hits: { item: Item; rank: number }[] = [];
  for (const item of catalog.items) {
    const rank = score(item, tokens);
    if (rank >= 0) hits.push({ item, rank });
  }
  hits.sort((a, b) => b.rank - a.rank || a.item.name.localeCompare(b.item.name, "he"));
  return { items: hits.slice(0, limit).map((hit) => hit.item), total: hits.length };
}
