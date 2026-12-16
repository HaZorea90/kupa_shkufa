"""Parsers for the price-transparency XML files (PriceFull and PromoFull).

Field names follow the files Stop Market publishes for store 015 (checked 16.12.2026).
The files are gzip-compressed UTF-8 XML with a BOM; values often carry stray spaces.
"""

from __future__ import annotations

import gzip
import re
import xml.etree.ElementTree as ET
from collections.abc import Iterator
from dataclasses import dataclass, field
from pathlib import Path
from typing import IO


@dataclass(frozen=True)
class PriceItem:
    code: str
    name: str  # full name (ManufactureItemDescription), falls back to the short name
    short_name: str  # ItemName, cut by the chain at 20 characters
    maker: str
    quantity: float | None
    unit: str  # unit of ``quantity``: גרם, מיליליטר, ליטר, קילוגרם, יחידות...
    weighted: bool
    price: float
    updated: str


@dataclass(frozen=True)
class PromoItem:
    code: str
    reward_type: str
    min_qty: float | None
    max_qty: float | None
    rate: float | None
    price: float | None
    weighted: bool
    # DiscountedPricePerMida: the promo price per unit of measure. For weighed goods
    # this is the price per kg, whatever quantity ``price`` itself refers to.
    price_per_measure: float | None = None


@dataclass(frozen=True)
class PromoGroup:
    group_id: str
    min_purchase: float
    items: tuple[PromoItem, ...]


@dataclass(frozen=True)
class Promotion:
    promo_id: str
    description: str
    start: str
    end: str
    club_id: str
    is_coupon: bool
    days: str
    start_hour: str
    end_hour: str
    redemption_limit: int | None
    groups: tuple[PromoGroup, ...] = field(default_factory=tuple)


@dataclass(frozen=True)
class FileHeader:
    chain_id: str
    store_id: str


def open_maybe_gzip(path: Path) -> IO[bytes]:
    with path.open("rb") as probe:
        magic = probe.read(2)
    if magic == b"\x1f\x8b":
        return gzip.open(path, "rb")
    return path.open("rb")


def _text(element: ET.Element, tag: str) -> str:
    child = element.find(tag)
    if child is None or child.text is None:
        return ""
    return " ".join(child.text.split())


def _number(element: ET.Element, tag: str) -> float | None:
    raw = _text(element, tag)
    if not raw:
        return None
    try:
        return float(raw)
    except ValueError:
        return None


_TRAILING_STARS = re.compile(r"\s*\*+$")


def clean_name(name: str) -> str:
    """Drops the ``***`` the chain appends to some names (apparently price-controlled goods)."""
    return _TRAILING_STARS.sub("", name)


def clean_maker(maker: str) -> str:
    """Many products carry "," as the manufacturer; a name without letters is no name."""
    return maker if any(char.isalnum() for char in maker) else ""


def read_header(path: Path) -> FileHeader:
    chain_id = store_id = ""
    with open_maybe_gzip(path) as stream:
        for _event, element in ET.iterparse(stream, events=("end",)):
            if element.tag == "ChainID":
                chain_id = (element.text or "").strip()
            elif element.tag == "StoreID":
                store_id = (element.text or "").strip()
            if chain_id and store_id:
                break
            if element.tag in ("Item", "Promotion"):
                break
    return FileHeader(chain_id=chain_id, store_id=store_id)


def iter_price_items(path: Path) -> Iterator[PriceItem]:
    with open_maybe_gzip(path) as stream:
        for _event, element in ET.iterparse(stream, events=("end",)):
            if element.tag != "Item":
                continue
            code = _text(element, "ItemCode")
            price = _number(element, "ItemPrice")
            short_name = clean_name(_text(element, "ItemName"))
            name = clean_name(_text(element, "ManufactureItemDescription")) or short_name
            if code and name and price is not None and price > 0:
                yield PriceItem(
                    code=code,
                    name=name,
                    short_name=short_name,
                    maker=clean_maker(_text(element, "ManufactureName")),
                    quantity=_number(element, "Quantity"),
                    unit=_text(element, "UnitQty"),
                    weighted=_text(element, "bIsWeighted") == "1",
                    price=price,
                    updated=_text(element, "PriceUpdateTime"),
                )
            element.clear()


def _parse_group(group: ET.Element) -> PromoGroup:
    items = tuple(
        PromoItem(
            code=_text(item, "ItemCode"),
            reward_type=_text(item, "RewardType"),
            min_qty=_number(item, "MinQty"),
            max_qty=_number(item, "MaxQty"),
            rate=_number(item, "DiscountRate"),
            price=_number(item, "DiscountedPrice"),
            weighted=_text(item, "bIsWeighted") == "1",
            price_per_measure=_number(item, "DiscountedPricePerMida"),
        )
        for item in group.iter("PromotionItem")
    )
    return PromoGroup(
        group_id=_text(group, "GroupID"),
        min_purchase=_number(group, "MinPurchaseAmount") or 0.0,
        items=items,
    )


def iter_promotions(path: Path) -> Iterator[Promotion]:
    with open_maybe_gzip(path) as stream:
        for _event, element in ET.iterparse(stream, events=("end",)):
            if element.tag != "Promotion":
                continue
            limit = _number(element, "RedemptionLimit")
            yield Promotion(
                promo_id=_text(element, "PromotionID"),
                description=_text(element, "PromotionDescription"),
                start=_text(element, "PromotionStartDateTime"),
                end=_text(element, "PromotionEndDateTime"),
                club_id=_text(element, "ClubID"),
                is_coupon=_text(element, "AdditionalIsCoupon") == "1",
                days=_text(element, "PromotionDays"),
                start_hour=_text(element, "PromotionStartHour"),
                end_hour=_text(element, "PromotionEndHour"),
                redemption_limit=int(limit) if limit and limit > 0 else None,
                groups=tuple(_parse_group(group) for group in element.iter("Group")),
            )
            element.clear()
