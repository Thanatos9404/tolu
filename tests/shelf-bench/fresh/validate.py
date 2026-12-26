"""Offline validation and one-time sealing of the local UTF-8 evaluation."""

import argparse
import hashlib
import itertools
import json
import math
from datetime import datetime, timezone
from pathlib import Path


ROOT = Path(__file__).resolve().parent
FILES = ("cases.json", "expected.json", "validate.py", "README.md", "timestamps.json")
LOCK = "SHA256SUMS.txt"
BASE = {"id", "text", "lang", "kind"}
LANGUAGES = {"en", "hi-Latn", "hi", "mr", "ta", "bn"}
EXTRA = {"answer": {"unit", "need", "budget", "offers"}, "review": {"reason"}}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def unique_dict(pairs):
    data = dict(pairs)
    require(len(data) == len(pairs), "Duplicate JSON key")
    return data


def read_json(name):
    require(name in FILES and name.endswith(".json"), "Unknown JSON input")
    return json.loads((ROOT / name).read_text(encoding="utf-8"), object_pairs_hook=unique_dict)


def encode_json(value):
    return (json.dumps(value, indent=2, ensure_ascii=False, allow_nan=False) + "\n").encode("utf-8")


def integral(value, low=1):
    return type(value) is int and value >= low


def check_schema(cases):
    require(type(cases) is list and len(cases) == 20, "Expected 20 cases")
    seen = set()
    for i, c in enumerate(cases, 1):
        key = f"FS-{i:02d}"
        require(type(c) is dict and c.get("id") == key, f"Invalid ID or order at {key}")
        k = c.get("kind")
        require(type(k) is str and k in EXTRA and set(c) == BASE | EXTRA[k], f"{key} keys")
        require(type(c["lang"]) is str and c["lang"] in LANGUAGES, f"{key} language")
        text = c["text"]
        require(type(text) is str and text.strip() and text not in seen, f"{key} prompt")
        seen.add(text)
        if k == "review":
            require(type(c["reason"]) is str and c["reason"].strip(), f"{key} reason")
            continue
        require(c["unit"] in ("g", "ml", "pcs") and integral(c["need"]), f"{key} target")
        require(c["budget"] is None or integral(c["budget"], 0), f"{key} budget")
        offers = c["offers"]
        require(type(offers) is list and 1 <= len(offers) <= 6, f"{key} offers")
        for offer in offers:
            require(type(offer) is dict and set(offer) == {"size", "price"}, f"{key} offer keys")
            require(all(integral(x) for x in offer.values()), f"{key} offer values")
        # Local resource limits for exhaustive checking of this small fixed corpus.
        require(c["need"] + max(o["size"] for o in offers) <= 100000, f"{key} table size")
        require(math.prod(count_limits(c)) <= 1000000, f"{key} enumeration size")
    require(sum(c["kind"] == "answer" for c in cases) == 12, "Incorrect kind split")


def count_limits(c):
    return [1 + (c["need"] + o["size"] - 1) // o["size"] for o in c["offers"]]


def brute(c):
    best = alternate = None
    need, budget = c["need"], c["budget"]
    for counts in itertools.product(*(range(n) for n in count_limits(c))):
        quantity = sum(n * o["size"] for n, o in zip(counts, c["offers"]))
        cost = sum(n * o["price"] for n, o in zip(counts, c["offers"]))
        if quantity >= need:
            key = (cost, quantity - need, sum(counts), counts)
            if best is None or key < best:
                best = key
        if budget is not None and cost <= budget:
            key = (-quantity, cost, sum(counts), counts)
            if alternate is None or key < alternate:
                alternate = key
    full = dict(quantity=need + best[1], cost=best[0], packs=best[2], counts=list(best[3]))
    affordable = None
    if budget is not None and best[0] > budget:
        affordable = dict(quantity=-alternate[0], cost=alternate[1],
                          packs=alternate[2], counts=list(alternate[3]))
    return full, affordable


def cross_check(c, full, affordable):
    # A separate unbounded dynamic program retains only (cost, packs) at each quantity.
    goal = c["need"]
    limit = goal + max(o["size"] for o in c["offers"])
    table = [None] * limit
    table[0] = (0, 0)
    for q in range(1, limit):
        for o in c["offers"]:
            previous = q - o["size"]
            if previous < 0 or table[previous] is None:
                continue
            price, count = table[previous]
            candidate = (price + o["price"], count + 1)
            if table[q] is None or candidate < table[q]:
                table[q] = candidate
    optimum = min((table[q][0], q, table[q][1]) for q in range(goal, limit) if table[q])
    require(optimum == (full["cost"], full["quantity"], full["packs"]), c["id"] + " full")
    ceiling = c["budget"]
    if ceiling is None or optimum[0] <= ceiling:
        require(affordable is None, c["id"] + " unexpected alternative")
    else:
        q = max(q for q in range(goal) if table[q] and table[q][0] <= ceiling)
        require(affordable and affordable["quantity"] == q and
                table[q] == (affordable["cost"], affordable["packs"]), c["id"] + " alternative")


def derive():
    cases = read_json("cases.json")
    check_schema(cases)
    answers = []
    for c in cases:
        record = {"id": c["id"], "kind": c["kind"]}
        if c["kind"] == "review":
            record["reason"] = c["reason"]
        else:
            full, affordable = brute(c)
            cross_check(c, full, affordable)
            record.update(unit=c["unit"], full=full, affordable=affordable)
        answers.append(record)
    return encode_json(answers)


def manifest():
    return "".join(f"{hashlib.sha256((ROOT / name).read_bytes()).hexdigest()}  {name}\n"
                   for name in FILES).encode("ascii")


def utc_stamp(instant):
    return instant.isoformat(timespec="seconds").replace("+00:00", "Z")


def freeze(expected):
    targets = ("expected.json", "timestamps.json", LOCK)
    require(all(not (ROOT / name).exists() for name in targets), "Existing seal or output")
    require(all((ROOT / name).is_file() for name in ("cases.json", "validate.py", "README.md")),
            "Missing source")
    timestamps = {
        "cases_written_utc": utc_stamp(datetime.fromtimestamp((ROOT / "cases.json").stat().st_mtime,
                                                               timezone.utc)),
        "frozen_utc": utc_stamp(datetime.now(timezone.utc)),
    }
    for name, data in zip(targets[:2], (expected, encode_json(timestamps))):
        with (ROOT / name).open("xb") as stream:
            stream.write(data)
    with (ROOT / LOCK).open("xb") as stream:
        stream.write(manifest())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    actions = parser.add_mutually_exclusive_group()
    actions.add_argument("--freeze", action="store_true", help="seal an unsealed directory once")
    actions.add_argument("--dry-run", action="store_true", help="check labels and compute without writing")
    actions.add_argument("--check", action="store_true", help="verify sealed files (default)")
    args = parser.parse_args()
    expected = derive()
    if args.dry_run:
        print("Validated 20 cases without writing.")
        return
    if args.freeze:
        freeze(expected)
    require((ROOT / LOCK).read_bytes() == manifest(), "SHA-256 mismatch")
    require((ROOT / "expected.json").read_bytes() == expected, "Answer key mismatch")
    stamps = read_json("timestamps.json")
    require(set(stamps) == {"cases_written_utc", "frozen_utc"}, "Malformed timestamps")
    times = [datetime.strptime(stamps[k], "%Y-%m-%dT%H:%M:%SZ")
             for k in ("cases_written_utc", "frozen_utc")]
    require(times[0] <= times[1], "Invalid time order")
    print("Verified 20 sealed cases at", stamps["frozen_utc"])


if __name__ == "__main__":
    main()
