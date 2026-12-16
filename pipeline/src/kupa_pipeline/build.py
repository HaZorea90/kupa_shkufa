"""Turns parsed price and promotion files into the single JSON file the website loads.

Output format (version 2), kept compact because phones download it:

    {
      "version": 2,
      "generatedAt": "2026-12-16T00:30:00+02:00",
      "stores": {"stop": {...}, "kolbo": {...}},
      "items": [[code, name, maker, size, weighted, stopPrice, kolboPrice,
                 baseQty, baseKind], ...],
      "promos": [{"id", "d", "s", "e", "k", "q", "p", "i", ...}, ...]
    }

``baseQty`` and ``baseKind`` let the website show a price per unit of measure for any
store: the content of the package in grams (kind 1), millilitres (kind 2) or units
(kind 3). Both are ``null`` / 0 when the published quantity is missing or not usable.

Promotion kinds (``k``):

- ``price``   one unit costs ``p`` (for weighed goods: per kg, from ``q`` kg and up)
- ``bundle``  every ``q`` units together cost ``p`` ("2 for 20")
- ``bxgy``    buy ``tq`` units from ``t``, get ``q`` units from ``i`` for ``p`` each ("1+1")
- ``info``    a public promotion the site does not know how to calculate; shown as text only

Optional keys: ``mp`` minimum purchase in shekels, ``mx`` maximum quantity at the promo
price, ``lim`` maximum number of redemptions in one purchase.
"""

from __future__ import annotations

import json
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from kupa_pipeline.parse import PriceItem, PromoGroup, PromoItem, Promotion

FORMAT_VERSION = 2
ISRAEL = ZoneInfo("Asia/Jerusalem")

UNIT_LABELS = {
    "גרם": "גרם",
    "מיליליטר": "מ״ל",
    "ליטר": "ליטר",
    "קילוגרם": "ק״ג",
    "יחידות": "יח׳",
    "מטרים": "מ׳",
}


# Published unit -> (kind written to the file, how many base units one of it holds).
KIND_GRAMS, KIND_MILLILITRES, KIND_UNITS = 1, 2, 3
BASE_UNITS = {
    "גרם": (KIND_GRAMS, 1.0),
    "קילוגרם": (KIND_GRAMS, 1000.0),
    "מיליליטר": (KIND_MILLILITRES, 1.0),
    "ליטר": (KIND_MILLILITRES, 1000.0),
    "יחידות": (KIND_UNITS, 1.0),
}
# Reward types that mark the items a promotion depends on (what must be bought, or
# what counts toward a minimum purchase), not the items that get the benefit.
CONDITION_REWARD_TYPES = {"0", "12"}

# A few products are published with a quantity of 1 gram or 1 ml; a price per
# 100 grams built on that would be nonsense, so such quantities are ignored.
MIN_MEASURED_QUANTITY = 5.0


@dataclass
class BuildStats:
    items: int = 0
    weighted_items: int = 0
    promos_read: int = 0
    promos_by_kind: Counter = field(default_factory=Counter)
    promos_skipped: Counter = field(default_factory=Counter)


def size_label(item: PriceItem) -> str:
    """``540 גרם``, ``1.5 ליטר``; empty for weighed goods and for single units."""
    if item.weighted or item.quantity is None or item.quantity <= 0:
        return ""
    label = UNIT_LABELS.get(item.unit)
    if not label:
        return ""
    if item.unit == "יחידות" and item.quantity == 1:
        return ""
    quantity = f"{item.quantity:.2f}".rstrip("0").rstrip(".")
    return f"{quantity} {label}"


def base_quantity(item: PriceItem) -> tuple[float | int | None, int]:
    """Package content in base units and its kind, for the price per unit of measure.

    ``(540, 1)`` = 540 grams, ``(1500, 2)`` = 1.5 litres, ``(20, 3)`` = 20 units.
    ``(None, 0)`` for weighed goods (their price is per kg already), single units,
    and quantities that are missing or too small to be true.
    """
    if item.weighted or item.quantity is None or item.unit not in BASE_UNITS:
        return None, 0
    kind, factor = BASE_UNITS[item.unit]
    quantity = round(item.quantity * factor, 2)
    if kind == KIND_UNITS:
        if quantity < 2:
            return None, 0
    elif quantity < MIN_MEASURED_QUANTITY:
        return None, 0
    return (int(quantity) if quantity == int(quantity) else quantity), kind


def _minute(stamp: str) -> str:
    """``2026-11-30T00:00:00.000`` -> ``2026-11-30T00:00``."""
    return stamp[:16]


def _has_time_limits(promo: Promotion) -> bool:
    def trivial(hour: str) -> bool:
        return hour in ("", "00:00:00.000", "00:00:00", "00:00")

    return bool(promo.days) or not (trivial(promo.start_hour) and trivial(promo.end_hour))


def _signature(item: PromoItem) -> tuple:
    return (
        item.reward_type,
        item.min_qty,
        item.max_qty,
        item.rate,
        item.price,
        # Per 100 grams this differs between package sizes inside one mix-and-match
        # promotion, so it counts as part of the terms for weighed goods only.
        item.price_per_measure if item.weighted else None,
        item.weighted,
    )


def _split_by_signature(group: PromoGroup) -> list[list[PromoItem]]:
    """One promotion can hold items with different terms; each set of terms is its own offer."""
    buckets: dict[tuple, list[PromoItem]] = defaultdict(list)
    for item in group.items:
        buckets[_signature(item)].append(item)
    return list(buckets.values())


def _classify_reward(sample: PromoItem) -> dict | None:
    """Terms for a reward group, or None when the site cannot calculate this promotion."""
    quantity = sample.min_qty if sample.min_qty is not None else 1.0
    price = sample.price
    terms: dict = {}
    if sample.max_qty and sample.max_qty > 0:
        terms["mx"] = sample.max_qty
    if sample.weighted:
        # "2 kg for 50" on weighed goods is left as text: the files do not say how the
        # register treats a weight that is not an exact multiple.
        if sample.reward_type != "3" or quantity > 1:
            return None
        # The published price can refer to the minimum quantity (0.99 for 100 grams),
        # so the price per kg comes from DiscountedPricePerMida whenever it is there.
        per_kg = sample.price_per_measure if sample.price_per_measure else price
        if not per_kg or per_kg <= 0:
            return None
        return {"k": "price", "q": quantity if quantity < 1 else 0, "p": per_kg, **terms}
    if quantity == 1:
        if price and price > 0:
            return {"k": "price", "q": 1, "p": price, **terms}
        return None
    if quantity > 1 and quantity == int(quantity) and price and price > 0:
        return {"k": "bundle", "q": int(quantity), "p": price, **terms}
    return None


def _classify_bxgy(trigger: PromoGroup, reward: list[PromoItem]) -> dict | None:
    sample = reward[0]
    trigger_sample = trigger.items[0]
    if sample.weighted or trigger_sample.weighted:
        return None
    reward_qty = sample.min_qty or 1.0
    trigger_qty = trigger_sample.min_qty or 1.0
    if reward_qty != int(reward_qty) or trigger_qty != int(trigger_qty):
        return None
    if sample.rate is None or sample.price is None or sample.price < 0:
        return None
    if any(item.min_qty != trigger_sample.min_qty for item in trigger.items):
        return None
    return {"k": "bxgy", "q": int(reward_qty), "p": sample.price, "tq": int(trigger_qty)}


def convert_promotion(promo: Promotion, index_by_code: dict[str, int], today: str) -> list[dict]:
    """Zero or more website promos from one published promotion.

    Returns an empty list for promotions that are not public offers (employee and
    club discounts, coupons) or that have already ended. ``today`` is ``YYYY-MM-DD``.
    """
    if promo.club_id not in ("", "0") or promo.is_coupon:
        return []
    if promo.end and promo.end[:10] < today:
        return []
    groups = [group for group in promo.groups if group.items]
    if not groups or len(groups) > 2:
        return []

    base = {"d": promo.description, "s": _minute(promo.start), "e": _minute(promo.end)}
    if promo.redemption_limit:
        base["lim"] = promo.redemption_limit

    trigger: PromoGroup | None = None
    reward_group = groups[-1]
    if len(groups) == 2:
        first = groups[0]
        if first.min_purchase > 0:
            base["mp"] = first.min_purchase
        elif all(item.reward_type in CONDITION_REWARD_TYPES for item in first.items):
            trigger = first
        else:
            return []

    results: list[dict] = []
    for number, reward in enumerate(_split_by_signature(reward_group), start=1):
        sample = reward[0]
        if sample.reward_type in CONDITION_REWARD_TYPES:
            continue  # a condition without a benefit in this store, or a stamp card
        indexes = sorted({index_by_code[i.code] for i in reward if i.code in index_by_code})
        if not indexes:
            continue
        entry = {"id": f"{promo.promo_id}-{number}", **base, "i": indexes}
        terms: dict | None
        if trigger is not None:
            terms = _classify_bxgy(trigger, reward)
            if terms is not None:
                trigger_indexes = sorted(
                    {index_by_code[i.code] for i in trigger.items if i.code in index_by_code}
                )
                same = trigger_indexes == indexes
                disjoint = not set(trigger_indexes) & set(indexes)
                if not trigger_indexes or not (same or disjoint):
                    terms = None
                elif not same:
                    terms["t"] = trigger_indexes
        else:
            terms = _classify_reward(sample)
        if terms is None or _has_time_limits(promo):
            terms = {"k": "info"}
        results.append({**entry, **terms})
    return results


def build_payload(
    items: list[PriceItem],
    promotions: list[Promotion],
    *,
    store_name: str,
    price_file: str,
    price_file_time: str | None,
    promo_file: str | None,
    promo_file_time: str | None,
    now: datetime | None = None,
) -> tuple[dict, BuildStats]:
    now = now or datetime.now(ISRAEL)
    stats = BuildStats()

    unique: dict[str, PriceItem] = {}
    for item in items:
        unique.setdefault(item.code, item)
    ordered = sorted(unique.values(), key=lambda item: (item.name, item.code))
    index_by_code = {item.code: index for index, item in enumerate(ordered)}
    stats.items = len(ordered)
    stats.weighted_items = sum(1 for item in ordered if item.weighted)

    rows = [
        [
            item.code,
            item.name,
            item.maker,
            size_label(item),
            int(item.weighted),
            item.price,
            None,
            *base_quantity(item),
        ]
        for item in ordered
    ]

    promos: list[dict] = []
    today = now.strftime("%Y-%m-%d")
    for promotion in promotions:
        stats.promos_read += 1
        converted = convert_promotion(promotion, index_by_code, today)
        if not converted:
            stats.promos_skipped["no product of this store, not public, or ended"] += 1
        for promo in converted:
            stats.promos_by_kind[promo["k"]] += 1
            promos.append(promo)

    payload = {
        "version": FORMAT_VERSION,
        "generatedAt": now.isoformat(timespec="seconds"),
        "stores": {
            "stop": {
                "name": store_name,
                "available": True,
                "priceFile": price_file,
                "priceFileTime": price_file_time,
                "promoFile": promo_file,
                "promoFileTime": promo_file_time,
            },
            "kolbo": {"name": "כלבו הזורע", "available": False},
        },
        "items": rows,
        "promos": promos,
    }
    return payload, stats


def write_payload(payload: dict, out_path: Path) -> int:
    """Write the JSON atomically; returns the size in bytes."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    temp = out_path.with_suffix(out_path.suffix + ".tmp")
    temp.write_text(text, encoding="utf-8")
    temp.replace(out_path)
    return len(text.encode("utf-8"))
