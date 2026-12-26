# Would Tolu know when to ask?

If a shopkeeper quotes 500 g and 1 kg packs, how much does a household of four actually need? Only the shopper knows. We tested two tasks separately.

1. For complete notes, preserve every shelf offer, the required amount, unit and spending limit. Check the minimum price and, if needed, the largest affordable purchase.
2. Withhold an unsupported comparison. A warning that can be clicked through counts as a miss on this task.

## First responses and development results

Two separate AI agents wrote original synthetic examples without access to Tolu’s code, prompts, previous tests or responses. We fixed the examples and their expected answers before making calls. No human shoppers or native-speaker panel participated. All prices are illustrative.

| Set on 26 Dec 2026 IST | Exact and available after confirmation | Incorrect and available | Complete but held | Unclear and held | Warning only on unclear | Unclear and missed entirely |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [First 36](development/pilot.jsonl), original reader | 20/24 | 3 | 1 | 3/12 | 6 | 3 |
| [Same 36](development/rerun.jsonl), development replay | 23/24 | 0 | 1 | 12/12 | 0 | 0 |
| [20 unseen](fresh/fresh.jsonl), first call with the revised reader | 12/12 | 0 | 0 | 7/8 | 1 | 0 |

The middle row is development evidence. It includes changes made after seeing the first 36 examples. The final row comes from a separate, previously unseen set. It is small and cannot establish a general accuracy rate. In every row a person must still accept an extracted draft before seeing a plan.

**The miss.** In FS-03 the Bengali note gave two packet sizes and the number of people at breakfast. The model proposed 2 kg. It showed a warning about different products, but a shopper could have accepted the invented weight. We preserve that first result here. Even among the seven cases stopped, a stop can ask an imperfect question. For instance, FS-20 needed a stock limit and got a question about size.

**The friction.** 11, 16 and 10 available answers respectively had extra warnings. The reader often flags a size difference as a different grocery. We keep the original text visible for review. In BS-01 the revised reader gave a zero budget where none was provided. We withhold the comparison until the shopper clarifies it.

## What changed after the unseen run

The first unseen run used the code preserved in [50214f7](https://github.com/Thanatos9404/tolu/commit/50214f7). [Compare the recorded checksums](fresh/fresh-seal.json) after normalizing source files to LF. A [local safeguard](../../src/pack-text.js) now checks if each recognized amount belongs to a pack. If none is left for the shopper’s target, Tolu asks how much to buy. A spelled-out amount or inflected unit can provide separate evidence. Additional [wording checks](../../src/shelf-signals.js) look for loose goods, stock and discounts. These are conservative phrase lists. They can miss a dialect, overlook negation or mistake a shopper’s own supplies for shop stock.

With the current checks, the saved examples now stop for all eight required clarifications. FS-03 asks for a quantity, FS-13 asks about loose sales, FS-18 asks for a single product and FS-20 asks about stock. This is a local replay after seeing the error. It leaves the unseen score above unchanged. The [browser test](browser.mjs) uses the same 56 notes plus the 23-language flour check. Open Pack Picker in one terminal with `npm run dev`, then run `npm run test:shelf` in a second terminal. It needs Chrome and the locked dependencies.

## Protocol

- Each call was independent, with only the note as user content. We used Tolu’s real Sarvam 105B text extraction and Prism offer checks. The only labels shared with a model are the general field descriptions and categories in the app.
- We made one extraction and one Prism check per first-run note. The revised extraction ran once on each development note, reusing the original 36 unchanged Prism results. No retries to select the best answer. All requests returned, with no provider failures.
- We used strict structured responses, currency and unit handling, checks for incomplete offers and exact integer arithmetic. All attached drafts are normalized into paise and base units. We store only synthetic records. Elapsed milliseconds in the files cover these individual calls in this environment.
- The development run saves the initial revised drafts in [rerun.jsonl](development/rerun.jsonl). The matching [replay.jsonl](development/replay.jsonl) records the local checks that separate warnings from required corrections. They use the same numbers and Prism results. The original categorical flags alone would have stopped many correct answers.
- Availability means the recorded draft could produce a complete, partial or unaffordable result after accepting it. For an unaffordable purchase, checkout and purchased quantity are zero. The UI shows the minimum full price as over budget and disables adding it. Duplicate offer counts matter. The exact score requires the correct unit, target, budget, all size and price pairs and the correct outcome. A missing response never earns a point.
- The [first fixture](development/) has independently enumerated baskets. The [unseen fixture](fresh/) has a separate exhaustive reference solver. The two agents used different output shapes. The [scorer](score.mjs) compares equivalent decisions and reports any mismatch by ID. We never infer generic native-language support or realized savings from these examples.

## Check locally

With Node 22.13+ and Python 3.10+ from the repo root, run

```sh
python tests/shelf-bench/development/validate.py
python tests/shelf-bench/fresh/validate.py
node tests/shelf-bench/score.mjs
node tests/shelf-bench/score.mjs --current
```

The last command replays the **current local checks** against the saved revised drafts. It does not call any provider or change the first results. Neither replay is a new blind trial.
