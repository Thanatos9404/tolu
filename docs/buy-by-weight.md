# One bag and a scoop

A shopper needs **1.25 kg of rice** and has **₹71**. The 1 kg bag costs ₹55. A half-kilo pack costs ₹30. The shop will also weigh rice at ₹62/kg in steps of 50 g. These are invented prices for a reproducible example.

1. [Open the rice shelf](https://tolu.ringback-cloud.workers.dev/packs/?demo=rice). The best option that fits is 1.1 kg loose for ₹68.20. You still need 150 g.
2. Check that the grain and quality match. If both work for you, tick **I can use the packed and loose goods together**. One bag plus 250 g loose comes to **₹70.50**. That buys the full amount and leaves 50 paise.
3. Tap **Show shopkeeper**. The card shows only the chosen quantities, prices and total with a question in the language you choose. The shopper’s budget and custom grocery name stay off the card.
4. Change the budget to ₹70. You can now have 1.2 kg for ₹67.40. The app asks you to accept the 50 g shortfall before sending that choice to My list or Bill Check. To try the handoff with an example, leave the prices unchanged and use **Add to my list**. For a real trip, check every amount and price first.

| What the shop can sell | Amount that meets the target | Cost | Fits ₹71 |
| --- | --- | --- | --- |
| Sealed only | One 1 kg bag and one 500 g bag | ₹85 | No |
| Loose only | 1.25 kg | ₹77.50 | No |
| Both together | One 1 kg bag and 250 g loose | ₹70.50 | Yes |

The mixed order costs **₹7 less** than the same amount bought loose at this rate. Comparing with the sealed-only option would also change the amount you bring home.

## How to use a real shelf

**Ask what the shop will weigh.** A 50 g step allows 50, 100, 150 g and so on. Enter 1 for any whole gram. A 200 g minimum at that step permits 200, 250, 300 g and so on. Enter stock in grams. Zero means sold out. Leave the stock blank if unknown, then confirm availability. If the seller uses a different starting point or another fee, check the actual charge before buying.

Two examples checked on 26 December 2026 illustrate why the step can’t be guessed.

* [BigBasket green capsicum](https://www.bigbasket.com/pd/10000068/fresho-capsicum-green-250-g/) showed ₹8.50 for 250 g and ₹17 for 500 g. The printed ₹3.40 per 100 g is a comparison. For 750 g, the two sizes together cost ₹25.50. Leave **Also sold loose?** off unless the seller confirms that option.
* [Nainji singhada](https://nainji.in/product/singhada-loose-item-per-kg/) listed loose goods at ₹280/kg and a 250 g pack at ₹70. At that rate, exactly 250 g would cost the same. We could not confirm the minimum, step, local stock or whether grades matched.

These are page observations before fees. Actual shop prices and stock vary. No purchase or realised household savings are claimed.

## How to verify the result

The [calculator](../public/lib/loose.js) works offline. It compares up to five sealed options with one weight offer. Costs use whole paise, weights use whole grams up to a 100 kg target, and the loose line rounds once, half up. At ₹62.30 per kg, 250 g costs ₹15.575 before rounding and **₹15.58** on the planned bill. Check the actual weight, rate and rounded charge at the till.

The [handoff](../public/lib/weigh-order.js) rechecks the order and the current list before saving. A checked row stays protected. For a changed weighed order, the review shows both versions before replacement. If an existing Pack Picker entry would conflict with an order by weight, check My list before trying again. Weighed prices and quantities stay fixed in My list so the budget tool can’t recommend a quantity the seller won’t weigh. Compare again to change the order.

Run from the repo with dependencies installed.

```sh
npm run test:weight-math
npm run test:loose-counter
# With the local app running on port 8787
npm run test:weight-trip
npm run test:weigh-bridge
```

* [Independent enumeration](../tests/weight-oracle.mjs) checks the selected basket, runner-up, single-source alternatives and best partial quantity against a separate search using integer arithmetic.
* [Boundary checks](../tests/weight-boundaries.mjs) cover numeral systems, all 100,000 whole-gram values and half-paisa rounding.
* [Browser tests](../tests/weight-trip.mjs) run the controls offline with 11 interface languages, 23 fixed shopkeeper questions, price edits, insufficient stock, locked items, cancellation, a changing budget and a smaller target than the family originally requested.
* [Bill tests](../tests/weigh-browser.mjs) check changes in actual price and loose quantity at the till. The shopkeeper questions are saved for offline use. Twelve additional translations came from Sarvam Translate using the fixed question alone. These checks don’t establish fluency or a native-speaker review.
