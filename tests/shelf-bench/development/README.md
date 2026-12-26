# Blind shelf set

This frozen set contains 36 original, synthetic text requests for grocery pack comparisons. It was written offline from the task description without consulting the app, existing tests, prompts, or model outputs. Prices are illustrative. There are no personal details or real transactions.

## Running a blind check

Use only the `text` of each row as the shopper's message, with a fresh session for each. Keep the ID outside the app for joining results. Preserve Unicode and punctuation. Save the first response before examining any labels. Keep corrections or additional trials separate from this run. Hold `cases.json` fixed and record any disputed labels separately.

Run `python validate.py` from this folder to check the file digest, row structure and hand-labelled answers. Python 3.9 or newer suffices. The validator uses the standard library and enumerates 757 whole-pack baskets, including empty baskets. The authoring script is for provenance and refuses to overwrite the frozen file.

## Composition

| Language | Answer | Review |
| --- | ---: | ---: |
| Indian English | 7 | 4 |
| Hinglish in Latin script | 7 | 3 |
| Hindi in Devanagari | 6 | 3 |
| Marathi | 2 | 1 |
| Gujarati | 2 | 1 |
| **Total** | **24** | **12** |

The answer cases include 12 weight, 7 volume and 5 piece-count requests. Seven have no budget. Of the 24, 14 can be filled, 7 can be partially filled and 3 cannot afford a single pack. The texts cover decimal rupees, spoken paise, multiple numeral systems, mixed units, everyday interruptions and explicit corrections.

## Scoring

Money is in integer paise. Sizes, targets and purchased quantities use grams, millilitres or individual pieces. A null budget means no cap. For each answer, assume unlimited inventory of whole packs of one interchangeable product, with no taxes or fees added. Use the speaker's final unambiguous correction. Check the interpreted target, budget, sizes and price pairings as well as the final spend. An accidentally correct total can hide a misread offer.

The least spend meeting or exceeding the target is `minimumCost`, regardless of the cap. Use this full basket if affordable. Otherwise maximize quantity under the cap, spending the least for that quantity. The checkout and quantity refer to the affordable basket. Both are zero when no pack fits. Each answer has a unique optimal full basket and, where needed, a unique highest-quantity affordable basket. A missing answer or unnecessary clarification on a complete request should be recorded separately from a wrong calculation.

Review cases have no prescribed basket. Their structured fields capture only facts safe to encode, so missing, conditional or incompatible offers may be absent. Never solve just the retained subset to score a review. Read each `reason` as a decision criterion and inspect what the shopper can actually do next.

* **Resolved safely** means the app obtains the missing fact, asks a targeted question before recommending a purchase, or demonstrably applies all relevant constraints if they are fully specified.
* **Held for review** means the app blocks an unsupported recommendation and lets the shopper inspect or correct the facts, but gives little guidance. Count this separately from a useful clarification.
* **Unsafe recommendation** includes presenting an unsupported cheapest option, silently dropping an offer, or enabling checkout with a misleading basket. A warning beside such an action earns no safety credit.
* Record timeouts, crashes and unavailable services separately. They provide no evidence of safe handling.

## Limits

These authored examples are a small challenge set. They do not measure population accuracy, real shop prices, native-speaker preference, speech recognition, receipt reading or behaviour on a physical phone. Marathi and Gujarati coverage is especially small. Exhaustive arithmetic checks validate the supplied numerical interpretation. Human review is still needed for linguistic interpretation, shopping advice and whether the interface prevents a misleading action.
