"""Unit tests for PartExtractor.extract_listings (no network).

Fixtures mimic RockAuto catalog listing blocks (tbody.listing-inner) as
verified against live markup 2026-12-11. Regression context: the deployed
service installed rockauto-api==1.0.0 from PyPI, which lacks
extract_listings, so listings fragmented into price-only / number-only
rows and only 27/319 Pilot brake rows carried a price (2026-12-13).
"""

from bs4 import BeautifulSoup

from rockauto_api.utils.parsers import PartExtractor


def _listing(brand="CENTRIC", number="150.123", body="$18.49", note="Front; FWD"):
    return f"""
    <tbody class="listing-inner"><tr>
      <td><span class="listing-final-manufacturer">{brand}</span>
          <span class="listing-final-partnumber">{number}</span></td>
      <td class="listing-text-row">{note}</td>
      <td>{body}</td>
      <td><a href="/en/moreinfo.php?pk=1">Info</a></td>
    </tr></tbody>"""


def _parse(*blocks):
    soup = BeautifulSoup("<table>" + "".join(blocks) + "</table>", "html.parser")
    return PartExtractor.extract_listings(soup)


def test_priced_listing_brand_number_price_together():
    (part,) = _parse(_listing())
    assert part.brand == "CENTRIC"
    assert part.part_number == "150.123"
    assert part.price == "$18.49"
    assert "Front" in part.name


def test_core_charge_not_taken_as_price():
    # Each price first, then core charge and line total.
    (part,) = _parse(_listing(body="$44.69 Core $10.00 Total $54.69"))
    assert part.price == "$44.69"


def test_core_only_block_has_no_price():
    # Out of stock: only a core amount is shown; never invent a price.
    (part,) = _parse(_listing(body="Out of Stock Core $10.00"))
    assert part.price is None


def test_out_of_stock_no_amounts():
    (part,) = _parse(_listing(body="Out of Stock Notify Me"))
    assert part.price is None
    assert part.part_number == "150.123"


def test_price_range_takes_low_end():
    (part,) = _parse(_listing(body="$12.34 - $15.67"))
    assert part.price == "$12.34"


def test_unknown_brand_and_blank_note_cleaned():
    (part,) = _parse(_listing(brand="Unknown", note="Intentionally blank"))
    assert part.brand is None
    assert "Intentionally blank" not in part.name
    assert "Unknown" not in part.name


def test_junk_blocks_skipped():
    parts = _parse(
        _listing(number="Unknown"),
        _listing(number="Add to Cart"),
        _listing(number="512519", brand="MOOG", body="$86.79"),
    )
    assert [p.part_number for p in parts] == ["512519"]
    assert parts[0].price == "$86.79"


def test_coverage_on_319_row_fixture():
    """319 purchasable listings -> every priced block keeps its price.

    Mirrors the live Pilot Brake & Wheel Hub count (319 cleaned rows,
    27 priced before the fix). Here 292 blocks carry an each-price and
    27 are out of stock, so coverage must be 292/319, not 27/319.
    """
    blocks = [
        _listing(brand=f"BRAND{i % 9}", number=f"PN{i:04d}", body=f"${10 + i}.99")
        for i in range(292)
    ] + [
        _listing(brand="ACDELCO", number=f"OOS{i:03d}", body="Out of Stock")
        for i in range(27)
    ]
    parts = _parse(*blocks)
    assert len(parts) == 319
    priced = [p for p in parts if p.price]
    assert len(priced) == 292
    assert all(p.brand for p in parts)
    assert all(p.part_number != "Unknown" for p in parts)
