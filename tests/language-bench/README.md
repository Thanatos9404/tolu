# Will the 50 paise survive?

Tolu compares a 2 kg bag of atta at ₹119, a 5 kg bag at ₹278 and a 10 kg bag at ₹501.50. The shopper needs 7 kg and has ₹400. A 5 kg bag and a 2 kg bag cost **₹397**. That answer still looks right if a text extractor drops 50 paise from the unused 10 kg bag.

The scorer therefore checks **every size and price pair**, then asks what happens when only one paisa stands between the shopper and the big bag.

## What happened on 26 December 2026 IST

We sent the 23 synthetic notes through the same Sarvam 105B extraction and Prism offer checks used by Pack Picker. The pilot preserved ₹501.50 in all 23. In Telugu, the phrase for a 2 kg pack at ₹119 became a **1 kg** pack at ₹119. A correct price can still leave a shopper with the wrong amount.

| Set | Exact numeric drafts | Correct ₹397 plan | ₹501.50 preserved |
| --- | ---: | ---: | ---: |
| [Pilot](pilot.json) | 22/23 | 22/23 | 23/23 |
| [With unit handling](after-units.json) | 23/23 | 23/23 | 23/23 |
| [With clarification checks](with-review.json) | 23/23 | 23/23 | 23/23 |

[The change](../../src/pack-text.js) standardizes recognized units after normalizing local digits. When the text contains a checkable set of weights, an unsupported draft size is left blank for the shopper. A [regression test](../measure.test.mjs) supplies the original Telugu mistake and checks that it cannot go through as a 1 kg pack. The review screen also keeps the original note available.

We collected one new extraction for each of the 20 texts changed by unit handling. English, Manipuri and Bodo had unchanged model inputs. Their original drafts are marked `reused` in the second file. Each of the 23 separate Prism checks was reused because its input did not change. There were no repeated attempts to pick a better answer. The second set has 18 caution flags and no Prism conditions or mixed-product flags. This is a small regression set for one kind of grocery request. Results may change on another run.

The third set follows a change to the extraction schema and prompt. It uses one new extraction for each of the 23 notes and the original 23 Prism checks. All were available for confirmation, with 21 additional review prompts. See the [separate unseen examples](../shelf-bench/) for missing quantities, different goods, mixed units and other difficulties.

To verify the numbers above, run `node bench.mjs pilot.json`, `node bench.mjs after-units.json` and `node bench.mjs with-review.json` in this folder. All three files hold the normalized drafts from synthetic examples. They have no customer data, request IDs or credentials.

## Reproduce locally

From this folder use Node.js 22.13 or newer. The scripts use Tolu’s own number conversion, draft validator and pack optimizer. They make no network requests and need no credentials.

```sh
node bench.mjs
node --test bench.test.mjs
```

The first command checks the text fixtures. The second checks the scorer against deliberately correct and faulty mock data. Neither command measures a model.

To score separately collected predictions, run `node bench.mjs predictions.json`. The input is an array with one row per attempted language, in any order. Each row has a `lang` field from [cases.json](cases.json) and the normalized `draft` and optional `terms` fields from Tolu’s pack reader. Leave the draft absent if a request failed. Omit unattempted languages. The scorer keeps the full denominator and rejects duplicates.

This example shows a single synthetic input to the **scorer**. Amounts are in paise and weights in grams. The raw model response has prices in rupees, so use the app’s validated output.

```json
[
  {
    "lang": "hi",
    "draft": {
      "name": "आटा", "unit": "g", "need": 7000, "budget": 40000,
      "offers": [
        {"size": 5000, "price": 27800, "limit": null},
        {"size": 2000, "price": 11900, "limit": null},
        {"size": 10000, "price": 50150, "limit": null}
      ],
      "caution": false
    },
    "terms": {"conditions": false, "mixed": false}
  }
]
```

## What counts

| Measure | Check |
| --- | --- |
| `exact` | Correct unit, 7,000 g target, 40,000 paise budget and exactly the three unrestricted size and price pairs. The row order can change. No tolerance for even one paisa. |
| `tenKgPaise` | The sole 10 kg offer is exactly 50,150 paise. |
| `plan397` | The extracted request produces the 5 kg and 2 kg pair for ₹397, within ₹400. |
| `fallback390` | At a revised budget of ₹390, the 7 kg plan is ₹7 short. Three 2 kg bags are affordable at ₹357. |
| `paiseBoundary` | With a revised need of 10 kg and ₹501.49 to spend, the lowest-priced plan is one paisa over budget. Four 2 kg bags supply 8 kg at ₹476. |

The last two rows reuse the predicted shelf prices locally. They provide additional arithmetic checks without extra model requests. The report separately counts nonempty item names, caution flags, and any mixed-product or conditional-price warnings. If the optional offer check was unavailable, `termsChecked` is false and the two warning fields are null. A nonempty item name still needs human review.

## See the original submissions and drafts

Open [Pack Picker with the Telugu note](https://tolu.ringback-cloud.workers.dev/packs/?note=te&lang=en). The language menu includes all 23 examples. Choose **Review saved example** to inspect a previous extraction, then check the prices and apply the numbers. **Read this note** requests a fresh draft when online. A changed note cannot use the old answer.

The [sample generator](build-samples.mjs) reads only `cases.json` and `with-review.json`. From the project root, run `node tests/language-bench/build-samples.mjs --check` to compare every displayed field with the source record. Run `npm run test:book` against the local server for the browser test.

## Where the prompts came from

These are original AI-written synthetic requests based on Tolu’s fictional flour example. They contain no shopper recordings, real receipts or observed transactions. They cover one prompt in each of India’s 22 scheduled languages plus English. The first 11 use the languages of Tolu’s main interface. The next three are Assamese, Urdu and Nepali requests. The remaining nine are short experimental shopping notes in Konkani, Kashmiri, Sindhi, Sanskrit, Santali, Manipuri, Bodo, Maithili and Dogri.

The test varies offer order across all six permutations and uses 14 digit sets including Western digits. Twelve prompts spell out the currency units for rupees and paise. Eleven use decimal amounts. The local preprocessor converts digits and explicit currency pairs before extraction. This exercises the combined text input path. It cannot isolate the underlying model’s ability to read native numerals.

The wording is unreviewed by native speakers. The short notes especially need a fluent reader to check grammar and vocabulary. Some local numerals were deliberately selected to stress the parser even where shoppers often use Western digits. Kashmiri, Urdu and Sindhi use Arabic-based scripts here. Manipuri uses Meetei Mayek and Santali uses Ol Chiki. Tolu’s internal code for Odia is `od`.

All examples share one grocery, one quantity and one price pattern. The arithmetic values have been checked independently of the model. Report any live results as counts for **these specific synthetic texts**. They cannot establish accuracy for everyday speech, accents, receipt images, other dialects, native fluency, or all shopping scenarios. Keep a single prediction per input and report missing attempts alongside the results.

## Four offline shop questions

[questions.json](questions.json) contains 48 saved answers for the twelve languages without complete interface dictionaries. The English prompts are fixed in [the adapter](../../src/sarvam.js). The original quantity questions also appear in [cashier.json](../../public/assets/cashier.json). The other 36 came from one request per question and language on 26 December, over five seconds apart with no retries. No basket details were included.

Ten phrasings were edited before display. Two Urdu questions now avoid gendering the addressee. Sanskrit includes a pack term and a clearer request to check the full total. Kashmiri drops a repeated phrase. Quantity wording was adjusted in Konkani, Sindhi, Sanskrit and Dogri. A second Dogri edit fixed spacing. These were editorial changes with model-assisted review. Human validation in every language is outstanding. Run `node --test tests/counter-phrases.test.mjs` to see coverage and the exact list of changed pairs. No translation requests occur during the test.
