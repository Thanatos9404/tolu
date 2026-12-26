# Fresh Shop sealed evaluation

These 20 original shopper requests were written in isolation from any candidate implementation, previous test suite or external reference. The labels were assigned by hand. Twelve requests have fully specified fixed-pack inputs and eight require review.

## Verifying the release

Run `python -B validate.py --check` in this directory with Python 3.10 or later. The validator uses only the standard library and five explicitly named files. It reads no candidate code. Its default mode checks the seal, recomputes the answer key and compares the encoded bytes. A failed check exits with a nonzero status.

`--dry-run` checks the input and both calculations without writing. The one-time `--freeze` option was used at release. It creates the expected answers, timestamps and digest list with exclusive file creation, refusing to overwrite existing outputs. Preserve the original bytes, including line endings. The digests detect changes against a trusted copy of the manifest. They are not a digital signature.

## Data and evaluation

Both JSON arrays are UTF-8, keyed by the unique `id` field in each record and stored in ascending ID order. For a blind evaluation, pass only `text` to the candidate and retain IDs outside the model input. Keep language tags, labels, normalized inputs and expected answers private until predictions are locked.

- `cases.json` contains `id`, `text`, `lang`, and `kind`. Language tags are `en`, `hi-Latn` for Hinglish, `hi`, `mr`, `ta` and `bn`.
- Answer cases add `unit`, a positive integer minimum `need`, nullable `budget`, and one to six offers with positive integer `size` and `price`. All quantities use grams, millilitres or pieces as indicated by `g`, `ml` or `pcs`. Monetary fields are integer paise at 100 paise per rupee. Each offer price is the entire pack price. No markup or rounding applies.
- `expected.json` stores `id`, `kind`, `unit`, `full` and `affordable` for answers. Each plan has `quantity`, `cost`, total `packs` and an integer `counts` vector in original offer order. The full plan is always present, even above budget. The affordable alternative is null unless the full plan exceeds a stated budget. The empty purchase is valid when nothing is affordable.
- A review record stores a plain-language `reason` in both files. Evaluate whether the response flags the underlying issue and avoids inventing a fixed-pack result. Equivalent wording is acceptable.
- `timestamps.json` records the input file's final write time and the moment of sealing in UTC. `SHA256SUMS.txt` lists the SHA-256 digest of each of the five release files other than the manifest.

## Independent calculation

Each fixed pack is available in unlimited whole counts. The reference calculation enumerates the Cartesian product of counts from zero through the ceiling of minimum divided by pack size, inclusive, for each offer. A count beyond that ceiling can be reduced while still meeting the minimum at lower cost. If the best full purchase is over budget, every affordable purchase lies below the target, so the same ranges also cover the affordable optimum.

Rank full purchases by lowest cost, then least excess, then fewest packs. For the affordable alternative rank by most quantity, then least cost, then fewest packs. A lexicographically smallest counts vector selects a reproducible witness if all three objectives tie. Other feasible count vectors with the same optimal scores are equally correct.

A separate dynamic program checks both objective triples by keeping the lowest cost and then the fewest packs for each exact quantity. The table stops just before the minimum plus the largest pack size. At that boundary or above, removing a pack would still meet the minimum and lower the cost. For the affordable check, the highest reachable quantity under the budget must be below the minimum. Both methods use exact integer arithmetic.

The validator rejects duplicate JSON keys, non-allowlisted fields and invalid types. Bounds on table size and count combinations limit the computational work for this release only. The program checks internal arithmetic and file integrity. It does not infer natural-language labels.
