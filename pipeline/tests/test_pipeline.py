from datetime import datetime
from pathlib import Path

import pytest

from kupa_pipeline import cli
from kupa_pipeline.build import (
    ISRAEL,
    base_quantity,
    build_payload,
    convert_promotion,
    size_label,
)
from kupa_pipeline.cerberus import RemoteFile, file_timestamp, latest_file
from kupa_pipeline.parse import (
    PriceItem,
    PromoGroup,
    PromoItem,
    Promotion,
    clean_maker,
    clean_name,
    iter_price_items,
    iter_promotions,
    read_header,
)

FIXTURES = Path(__file__).parent / "fixtures"
PRICE_FILE = FIXTURES / "PriceFull7290639000004-001-015-20261216-001019.gz"
PROMO_FILE = FIXTURES / "PromoFull7290639000004-001-015-20261215-214317.gz"
NOW = datetime(2026, 12, 16, 0, 30, tzinfo=ISRAEL)


@pytest.fixture(scope="module")
def items():
    return list(iter_price_items(PRICE_FILE))


@pytest.fixture(scope="module")
def payload(items):
    result, _stats = build_payload(
        items,
        list(iter_promotions(PROMO_FILE)),
        store_name="סטופ מרקט הזורע",
        price_file=PRICE_FILE.name,
        price_file_time=file_timestamp(PRICE_FILE.name),
        promo_file=PROMO_FILE.name,
        promo_file_time=file_timestamp(PROMO_FILE.name),
        now=NOW,
    )
    return result


def promo_by_id(payload, promo_id):
    return next(p for p in payload["promos"] if p["id"] == promo_id)


def index_of(payload, code):
    return next(i for i, row in enumerate(payload["items"]) if row[0] == code)


def test_header_reads_chain_and_store():
    header = read_header(PRICE_FILE)
    assert header.chain_id == "7290639000004"
    assert header.store_id == "015"


def test_items_use_the_full_name_and_skip_zero_prices(items):
    by_code = {item.code: item for item in items}
    assert len(items) == 9  # the item priced 0.00 is dropped
    oat = by_code["8019428007708"]
    assert oat.name == "משקה שבולת שועל אורגני ללא גלוטן/סוכר 1ל"
    assert oat.short_name == "משקה שבולת שועל אורג"
    assert oat.price == 15.90
    assert by_code["2222222222222"].name == "שם קצר בלבד"  # falls back to the short name
    assert by_code["279"].weighted is True


def test_names_and_makers_are_cleaned():
    assert clean_name("חלב 3% קרטון 1 ליטר***") == "חלב 3% קרטון 1 ליטר"
    assert clean_name("שמנת לקצפת 250 מל ***") == "שמנת לקצפת 250 מל"
    assert clean_name("מטליות 40*70 סמ") == "מטליות 40*70 סמ"  # a star inside a size stays
    assert clean_maker(",") == ""
    assert clean_maker("3m") == "3m"
    assert clean_maker("תנובה") == "תנובה"


def test_size_labels(items):
    by_code = {item.code: item for item in items}
    assert size_label(by_code["7290002057383"]) == "540 גרם"
    assert size_label(by_code["8019428007708"]) == "1 ליטר"
    assert size_label(by_code["2222222222222"]) == "750 מ״ל"
    assert size_label(by_code["5941871507661"]) == ""  # a single unit
    assert size_label(by_code["279"]) == ""  # weighed


def test_base_quantity_for_unit_prices(items):
    by_code = {item.code: item for item in items}
    assert base_quantity(by_code["7290002057383"]) == (540, 1)  # 540 grams
    assert base_quantity(by_code["8019428007708"]) == (1000, 2)  # 1 litre
    assert base_quantity(by_code["2222222222222"]) == (750, 2)  # 750 ml
    assert base_quantity(by_code["5941871507661"]) == (None, 0)  # a single unit
    assert base_quantity(by_code["279"]) == (None, 0)  # weighed: priced per kg already
    assert base_quantity(by_code["305"]) == (None, 0)  # unit "Unknown"


def test_base_quantity_guards():
    def item(quantity, unit):
        return PriceItem("1", "name", "name", "", quantity, unit, False, 10.0, "")

    assert base_quantity(item(20, "יחידות")) == (20, 3)  # a pack: price per unit
    assert base_quantity(item(1.5, "קילוגרם")) == (1500, 1)
    assert base_quantity(item(1.98, "ליטר")) == (1980, 2)
    assert base_quantity(item(1, "גרם")) == (None, 0)  # published by mistake as 1 gram
    assert base_quantity(item(None, "גרם")) == (None, 0)
    assert base_quantity(item(3, "מטרים")) == (None, 0)


def test_payload_shape(payload):
    assert payload["version"] == 2
    assert payload["stores"]["stop"]["priceFileTime"] == "2026-12-16T00:10:19"
    assert payload["stores"]["kolbo"]["available"] is False
    row = payload["items"][index_of(payload, "7290002057383")]
    assert row == [
        "7290002057383",
        "מלפפון במלח 18-25 א/2 יבנה",
        "קבוצת יבנה",
        "540 גרם",
        0,
        13.90,
        None,
        540,
        1,
    ]
    names = [row[1] for row in payload["items"]]
    assert names == sorted(names)


def test_bundle_promo_keeps_only_items_in_the_catalog(payload):
    promo = promo_by_id(payload, "0001141300-1")
    assert promo["k"] == "bundle"
    assert (promo["q"], promo["p"]) == (2, 20.0)
    assert promo["i"] == sorted(
        [index_of(payload, "8801073112278"), index_of(payload, "8801073210363")]
    )
    assert promo["s"] == "2025-12-30T00:00"
    assert promo["e"] == "2027-01-03T23:59"


def test_simple_price_promo(payload):
    promo = promo_by_id(payload, "0002000001-1")
    assert (promo["k"], promo["q"], promo["p"]) == ("price", 1, 11.9)
    assert "mp" not in promo


def test_minimum_purchase_promo(payload):
    promo = promo_by_id(payload, "0002000002-1")
    assert (promo["k"], promo["q"], promo["p"], promo["mp"]) == ("bundle", 3, 10.0, 100.0)
    assert promo["i"] == [index_of(payload, "7290014692565")]


def test_one_plus_one(payload):
    promo = promo_by_id(payload, "0002000003-1")
    assert (promo["k"], promo["tq"], promo["q"], promo["p"]) == ("bxgy", 1, 1, 0.0)
    assert promo["lim"] == 1
    assert "t" not in promo  # same items trigger and receive the reward


def test_weighed_promo_is_per_kg_with_a_cap(payload):
    promo = promo_by_id(payload, "0002000004-1")
    assert (promo["k"], promo["p"], promo["mx"]) == ("price", 4.9, 3.0)
    assert promo["q"] == 0.01


def _weighed_promo(min_qty, price, per_kg):
    item = PromoItem("279", "3", min_qty, None, 30.0, price, True, per_kg)
    group = PromoGroup("1", 0.0, (item,))
    promo = Promotion(
        "77", "מבצע שקיל", "2026-01-01T00:00:00.000", "2027-01-01T00:00:00.000",
        "0", False, "", "", "", None, (group,),
    )  # fmt: skip
    return convert_promotion(promo, {"279": 0}, "2026-12-16")[0]


def test_weighed_promo_uses_the_published_price_per_kg():
    # Real case: chicken liver at 9.90 per kg, published as 0.99 for a minimum of 100 grams.
    promo = _weighed_promo(0.1, 0.99, 9.9)
    assert (promo["k"], promo["q"], promo["p"]) == ("price", 0.1, 9.9)
    # Real case: lemons at 4.90 per kg, minimum 10 grams.
    promo = _weighed_promo(0.01, 4.9, 4.9)
    assert (promo["k"], promo["q"], promo["p"]) == ("price", 0.01, 4.9)


def test_weighed_promo_for_a_fixed_weight_is_text_only():
    # Real case: "2 kg for 50". How the register treats 3 kg is not published.
    assert _weighed_promo(2.0, 50.0, 25.0)["k"] == "info"


def test_mix_and_match_stays_one_promo_when_sizes_differ():
    # Same terms, different price per 100 grams because the packages differ in size.
    items = (
        PromoItem("1", "10", 2.0, None, 15.0, 20.0, False, 8.696),
        PromoItem("2", "10", 2.0, None, 15.0, 20.0, False, 6.25),
    )
    promo = Promotion(
        "78", "2 ב-20", "2026-01-01T00:00:00.000", "2027-01-01T00:00:00.000",
        "0", False, "", "", "", None, (PromoGroup("1", 0.0, items),),
    )  # fmt: skip
    converted = convert_promotion(promo, {"1": 0, "2": 1}, "2026-12-16")
    assert len(converted) == 1
    assert converted[0]["i"] == [0, 1]


def test_promo_with_only_its_condition_group_is_left_out():
    # Real case: "cookies for 8.90 when buying above 100". The store does not sell the
    # cookies, so only the list of items that count toward the 100 shekels is published.
    items = tuple(PromoItem(code, "12", None, None, None, None, False) for code in ("1", "2"))
    promo = Promotion(
        "79", "עוגיות ב-8.90 בקנייה מעל 100", "2026-01-01T00:00:00.000",
        "2027-01-01T00:00:00.000", "0", False, "", "", "", None, (PromoGroup("1", 0.0, items),),
    )  # fmt: skip
    assert convert_promotion(promo, {"1": 0, "2": 1}, "2026-12-16") == []


def test_non_public_and_ended_promos_are_left_out(payload):
    ids = {p["id"].split("-")[0] for p in payload["promos"]}
    assert not ids & {"0002000005", "0002000006", "0002000007"}


def test_time_limited_promo_is_text_only(payload):
    assert promo_by_id(payload, "0002000008-1")["k"] == "info"


def test_group_with_two_sets_of_terms_is_split(payload):
    first = promo_by_id(payload, "0002000009-1")
    second = promo_by_id(payload, "0002000009-2")
    assert (first["k"], first["p"]) == ("price", 14.9)
    assert (second["k"], second["q"], second["p"]) == ("bundle", 2, 60.0)


def test_latest_file_picks_the_newest_full_file():
    files = [
        RemoteFile("Price7290639000004-001-015-20261216-070007.gz", 1, ""),
        RemoteFile("PriceFull7290639000004-001-015-20261215-001011.gz", 1, ""),
        RemoteFile("PriceFull7290639000004-001-015-20261216-001019.gz", 1, ""),
        RemoteFile("PriceFull7290639000004-001-016-20261217-001019.gz", 1, ""),
        RemoteFile("PromoFull7290639000004-001-015-20261215-214317.gz", 1, ""),
    ]
    assert latest_file(files, "PriceFull", "015").name.endswith("20261216-001019.gz")
    assert latest_file(files, "Price", "015").name.startswith("Price7290")
    assert latest_file(files, "Stores", "015") is None


def test_cli_build_refuses_a_tiny_file_unless_allowed(tmp_path, capsys):
    out = tmp_path / "prices.json"
    base = ["build", "--raw-dir", str(FIXTURES), "--out", str(out)]
    assert cli.main(base) == 1
    assert not out.exists()
    assert cli.main([*base, "--allow-small"]) == 0
    assert out.exists()
    assert "מוצרים: 9" in capsys.readouterr().out
