"""Offline integrity, schema and exhaustive arithmetic checks. Python 3.9+."""
import hashlib
import itertools
import json
from pathlib import Path
from collections import Counter


def check(test, message):
    if not test:
        raise ValueError(message)


def integer(value, floor=1):
    return type(value) is int and value >= floor


def enumerate_baskets(row):
    need, budget = row["need"], row["budget"]
    sizes = [p["size"] for p in row["offers"]]
    prices = [p["price"] for p in row["offers"]]
    # More than ceil(need / size) of any single pack cannot be optimal.
    # Dropping one such pack still covers the target at a strictly lower price.
    # Every partial purchase also lies strictly below this upper bound.
    ranges = [range((need + size - 1) // size + 1) for size in sizes]
    total = []
    for counts in itertools.product(*ranges):
        cost = sum(n * p for n, p in zip(counts, prices))
        quantity = sum(n * s for n, s in zip(counts, sizes))
        total.append((cost, quantity))
    full = [(c, q) for c, q in total if q >= need]
    minimum, bought = min(full)
    # Avoid hidden tie-breaking requirements in the test set.
    check(sum(c == minimum for c, q in full) == 1, f'{row["id"]} ambiguous best full basket')
    if budget is None or minimum <= budget:
        spend, status = minimum, "full"
    else:
        possible = [(c, q) for c, q in total if c <= budget]
        bought = max(q for c, q in possible)
        prices_at_max = [c for c, q in possible if q == bought]
        check(len(prices_at_max) == 1, f'{row["id"]} ambiguous best affordable basket')
        spend = min(prices_at_max)
        status = "partial" if bought else "none"
    return dict(minimumCost=minimum, checkout=spend, quantity=bought, status=status), len(total)


def main():
    path = Path(__file__).with_name("cases.json")
    raw = path.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    seal = path.with_suffix(".sha256")
    check(seal.read_text("ascii").strip() == digest + "  cases.json", "Frozen file differs from its seal")
    rows = json.loads(raw.decode("utf-8"))
    fields = set("id lang text kind reason unit need budget offers expected".split())
    check(type(rows) is list and len(rows) == 36, "Unexpected row count")
    check(len(set(r["text"].strip() for r in rows)) == len(rows), "Duplicate text")
    enumerated = 0
    for index, row in enumerate(rows, 1):
        key = f"BS-{index:02d}"
        check(set(row) == fields and row["id"] == key, f"{key} schema")
        check(all(isinstance(row[k], str) and row[k].strip() for k in ("text","reason","lang")), f"{key} strings")
        check(row["unit"] in ("g","ml","pcs",None), f"{key} unit")
        check(row["need"] is None or integer(row["need"]), f"{key} target")
        check(row["budget"] is None or integer(row["budget"],0), f"{key} budget")
        check(row["kind"] in ("answer","review"), f"{key} kind")
        check(type(row["offers"]) is list, f"{key} offers")
        for pack in row["offers"]:
            check(set(pack) in ({"size","price"},{"size","price","limit"}), f"{key} pack fields")
            check(integer(pack["size"]) and integer(pack["price"]), f"{key} pack quantities")
            if "limit" in pack:
                check(row["kind"] == "review" and integer(pack["limit"],0), f"{key} stock")
        data = row["expected"]
        if row["kind"] == "review":
            check(data is None, f"{key} review expectation")
            continue
        check(row["unit"] and row["need"] and len(row["offers"]) >= 2, f"{key} incomplete")
        check(all(integer(data[k],0) for k in ("minimumCost", "checkout", "quantity")), f"{key} field types")
        oracle, count = enumerate_baskets(row)
        enumerated += count
        check(data == oracle, f"{key} labelled {data} but computed {oracle}")
    kinds = Counter(r["kind"] for r in rows)
    check(kinds == {"review":12,"answer":24}, "Incorrect composition")
    print("SHA-256", digest)
    print("Cases", len(rows), dict(kinds), "| Baskets evaluated", enumerated)
    print("Languages", dict(Counter(r["lang"] for r in rows)))
    print("Units", dict(Counter(r["unit"] for r in rows if r["expected"])))
    print("Outcomes", dict(Counter(r["expected"]["status"] for r in rows if r["expected"])))
    print("Answer cases without budget", sum(r["budget"] is None and r["kind"]=="answer" for r in rows))
    print("Integrity sealed and verified")


if __name__ == "__main__":
    main()
