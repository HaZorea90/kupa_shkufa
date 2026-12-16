"""Command line for the pipeline.

    kupa-pipeline fetch    download the newest full price and promo files into data/raw
    kupa-pipeline build    build web/public/data/prices.json from the files in data/raw
    kupa-pipeline run      fetch, then build

Run it from the repository root (the Makefile does).
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from kupa_pipeline.build import build_payload, write_payload
from kupa_pipeline.cerberus import CerberusClient, CerberusError, file_timestamp, latest_file
from kupa_pipeline.parse import iter_price_items, iter_promotions, read_header

DEFAULT_USERNAME = "Stop_Market"
DEFAULT_STORE_ID = "015"
DEFAULT_STORE_NAME = "סטופ מרקט הזורע"
DEFAULT_RAW_DIR = Path("data/raw")
DEFAULT_OUT = Path("web/public/data/prices.json")
MIN_EXPECTED_ITEMS = 1000  # a full file for the store holds about 10,000 products


def _newest_local(raw_dir: Path, prefix: str, store_id: str) -> Path | None:
    candidates = sorted(raw_dir.glob(f"{prefix}[0-9]*-{store_id}-*.gz"))
    return candidates[-1] if candidates else None


def cmd_fetch(args: argparse.Namespace) -> int:
    client = CerberusClient(username=args.username)
    print(f"מתחבר לפורטל המחירים בשם {args.username}...")
    client.login()
    files = client.list_files(search=f"-{args.store}-")
    print(f"נמצאו {len(files)} קבצים לסניף {args.store}.")
    downloaded = 0
    for prefix in ("PriceFull", "PromoFull"):
        remote = latest_file(files, prefix, args.store)
        if remote is None:
            print(f"לא נמצא קובץ {prefix} לסניף {args.store}.", file=sys.stderr)
            continue
        if (args.raw_dir / remote.name).exists():
            print(f"כבר קיים: {remote.name}")
        else:
            path = client.download(remote.name, args.raw_dir)
            print(f"ירד: {path.name} ({path.stat().st_size / 1024:.0f} KB)")
        downloaded += 1
    return 0 if downloaded else 1


def cmd_build(args: argparse.Namespace) -> int:
    price_path = _newest_local(args.raw_dir, "PriceFull", args.store)
    if price_path is None:
        print(
            f"אין קובץ מחירים מלא בתיקייה {args.raw_dir}. הריצו קודם: kupa-pipeline fetch",
            file=sys.stderr,
        )
        return 1
    promo_path = _newest_local(args.raw_dir, "PromoFull", args.store)

    header = read_header(price_path)
    if header.store_id and header.store_id.lstrip("0") != args.store.lstrip("0"):
        print(f"הקובץ {price_path.name} שייך לסניף {header.store_id}.", file=sys.stderr)
        return 1

    items = list(iter_price_items(price_path))
    if len(items) < MIN_EXPECTED_ITEMS and not args.allow_small:
        print(
            f"בקובץ רק {len(items)} מוצרים, פחות מהצפוי. הקובץ הקיים באתר לא הוחלף.",
            file=sys.stderr,
        )
        return 1
    promotions = list(iter_promotions(promo_path)) if promo_path else []

    payload, stats = build_payload(
        items,
        promotions,
        store_name=args.store_name,
        price_file=price_path.name,
        price_file_time=file_timestamp(price_path.name),
        promo_file=promo_path.name if promo_path else None,
        promo_file_time=file_timestamp(promo_path.name) if promo_path else None,
    )
    size = write_payload(payload, args.out)

    print(f"קובץ מחירים: {price_path.name}")
    print(f"קובץ מבצעים: {promo_path.name if promo_path else 'אין'}")
    print(f"מוצרים: {stats.items:,} (מהם {stats.weighted_items:,} לפי משקל)")
    print(f"מבצעים בקובץ: {stats.promos_read:,}")
    for kind, count in sorted(stats.promos_by_kind.items()):
        print(f"  {kind}: {count:,}")
    skipped = sum(stats.promos_skipped.values())
    print(f"  לא נכללו (מוצרים שלא נמכרים בסניף, עובדים, קופון, הסתיימו): {skipped:,}")
    print(f"נכתב: {args.out} ({size / 1024:.0f} KB)")
    return 0


def cmd_run(args: argparse.Namespace) -> int:
    code = cmd_fetch(args)
    return code or cmd_build(args)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="kupa-pipeline", description=__doc__.split("\n")[0])
    parser.add_argument("command", choices=["fetch", "build", "run"])
    parser.add_argument("--username", default=DEFAULT_USERNAME, help="portal user name")
    parser.add_argument("--store", default=DEFAULT_STORE_ID, help="store id, three digits")
    parser.add_argument("--store-name", default=DEFAULT_STORE_NAME)
    parser.add_argument("--raw-dir", type=Path, default=DEFAULT_RAW_DIR)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument(
        "--allow-small", action="store_true", help="build even from a very small price file"
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    handler = {"fetch": cmd_fetch, "build": cmd_build, "run": cmd_run}[args.command]
    try:
        return handler(args)
    except CerberusError as error:
        print(f"שגיאה מול פורטל המחירים: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
