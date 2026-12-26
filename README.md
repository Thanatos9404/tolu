# Tolu · Pick your packs. Check your bill.

You have **₹400** and need **7 kg of atta**. The lowest price per kilo is on a bag that costs ₹501.50. Tolu finds a 5 kg bag and a 2 kg bag for **₹397**.

At checkout the bill says **₹516**. The addition is right. Line 2 says you bought two small bags. Did you take both?

[Watch one shop in 77 seconds](https://tolu.ringback-cloud.workers.dev/demo/) · [Hear a list from home](https://tolu.ringback-cloud.workers.dev/list/?note=voice) · [Try the ₹397 basket](https://tolu.ringback-cloud.workers.dev/packs/?demo=atta) · [Check the ₹516 bill](https://tolu.ringback-cloud.workers.dev/bill/?demo=atta) · [Use your own prices](https://tolu.ringback-cloud.workers.dev/packs/?new=1)

Sarvam reads your voice note or receipt photo. You check what it heard. Your phone works out the pack mix and compares the bill line by line. The cashier sees the counts and a question. Your budget stays off the card.

Built by Yashvardhan Thanvi for **Save More Money**, track 03 at the [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon). [Open Tolu](https://tolu.ringback-cloud.workers.dev/) · [36-second launch](https://youtu.be/7ed3ixH_aPA) · [हिन्दी में देखें](https://tolu.ringback-cloud.workers.dev/assets/launch-hi.mp4)

**Checkpoint 2** · [Watch 15 seconds of the live app](https://tolu.ringback-cloud.workers.dev/assets/checkpoint-2.mp4). A shopper asks “कौन सा लूँ?” (“Which one should I buy?”). Saaras returns the Hindi transcript. After a price check, Pack Picker shows 7 kg for ₹397 with ₹3 left. This is one continuous segment of the 77-second recording, including the service waits. [See how it works](docs/checkpoint-2.md).

[Watch a different trip in Hindi](https://youtube.com/shorts/joyyyJVQTU4). One voice note, three groceries and a ₹5 difference at the till.

## Start locally

Use Node.js 22.13+ and npm. The calculator, list, bill editor, recorded examples and test suite need no Sarvam account.

```sh
npm ci
npm test
npm run dev
```

Open [127.0.0.1:8787](http://127.0.0.1:8787/). With Google Chrome installed, run `npm run test:browser`, `npm run test:dialogs` and `npm run test:demo` in a second terminal. These exercise local flows, narrow screens, keyboard entry, offline use, localization, recovery and video controls without paid requests. `node examples/try.mjs` runs a short command-line example.

**Optional live calls** require your own Sarvam credits. Create a local, ignored `.dev.vars` file containing `SARVAM_API_KEY=your_key` and restart Wrangler. Never include a key in browser code. To run the standalone live example, set `SARVAM_API_KEY` in your server shell and use `node examples/try.mjs --live`. Tests and live calls have separate entry points.

## Where Sarvam helps

| Shopper action | Service and implementation |
| --- | --- |
| Say the sizes, prices and budget | [Saaras v4](src/sarvam.js#L247) transcribes a short voice note. The shopper edits the transcript before extraction. |
| Read out a receipt | [Dictate](src/sarvam.js#L241) keeps line breaks and repeated items for a second look. |
| Turn words into rows | [Sarvam 105B Conversations](src/sarvam.js#L192) produces constrained JSON. A rupee and paise normalizer preserves “501 रुपये 50 पैसे” as ₹501.50. |
| Check for a catch | [Sarvam Prism](src/sarvam.js#L225) looks for conditional prices and mixed goods in pack text. For incomplete or conditional offers, Tolu asks a [specific question](public/lib/questions.js) and keeps the original note available for correction. |
| Photograph the shelf | A separate [Token Factory vision call](src/sarvam.js#L199) reads the pack labels. The shelf only supplies products, sizes and prices. The shopper enters the target and budget. |
| Inspect a receipt | [Document AI Extract](src/sarvam.js#L258) reads quantities, unit prices, fees and discounts. Source coordinates link rows to the photo when available. [Check a saved ₹179 reading](https://tolu.ringback-cloud.workers.dev/bill/?demo=paper) against the original sample. |
| Speak to the cashier | [Mayura and Sarvam Translate](src/sarvam.js#L289) translate fixed questions. All [four questions](public/lib/counter-questions.js) work offline in the 22 scheduled Indian languages and English. |
| Hear the result | [Bulbul](src/sarvam.js#L297) reads a [short summary](public/lib/readout.js) of quantities, shortages, costs and bill differences. The exact 7 kg demonstration uses pre-generated audio. Offline, Tolu looks for a matching voice installed on the phone and keeps a readable caption. |
| Learn how it works in Hindi | [Content Studio dubbing](integrations/studio/) turns the synthetic English narration into a Hindi soundtrack. The landing page lets you switch audio at the same point in the film. This is a production step, so a viewer never triggers a dubbing job. |
| Change your budget mid-conversation | A private [Sarvam Voice Agents test](integrations/voice/) called [Pack Picker](src/mcp.js) twice in Hindi. The same 7 kg request had a different answer at ₹390. |
| Recheck a shelf when stock runs out | [Tolu Pantry Planner in Sarvam Cowork](docs/cowork.md) used the [same tool](src/mcp.js) on each turn of a private Hindi test. Losing one carton changed the affordable quantity from 1 L to 500 ml. |

## Replay both conversations’ calculations

Run `node integrations/verify.mjs` from this checkout with Node 22.13 or later. It works offline without installing packages. The [replay](integrations/verify.mjs) sends the [practice shelf](public/lib/practice.js) examples to the [MCP handler](src/mcp.js) and checks all four decisions. Add `--json` for the inputs and results.

| Private Hindi test | First answer | What changed |
| --- | --- | --- |
| [Sarvam Voice Agents](integrations/voice/) · 7 kg atta | [₹400 budget](integrations/voice/Tolu-voice-400.jpg) buys 2 kg + 5 kg for ₹397. | [₹390 budget](integrations/voice/Tolu-voice-390.jpg) leaves a ₹7 gap. ₹357 buys 6 kg, still 1 kg short. |
| [Sarvam Cowork](docs/cowork.md) · 1 L milk, ₹69 | [Two small cartons](integrations/cowork/Tolu-cowork-first.jpg) cost ₹68. | [Only one left](integrations/cowork/Tolu-cowork-shortfall.jpg). A litre now costs ₹80. ₹34 buys 500 ml, still 500 ml short. |

**Do the Hindi replies match the calculator?** [Check four saved responses](integrations/replies.md) or run `node integrations/check-replies.mjs`. The offline test checks 38 numbers in selected phrases, including repeated quantities and the amounts still needed. It uses transcripts of the screenshots. It does not assess the sound of the speech.

For a live calculator check, add `--public`. It makes six requests to [Tolu’s read-only endpoint](src/worker.js) and stops on any failure. Both modes replay sample numbers only. The screenshots document separate private runs. Voice Agents used a simulator. Cowork used the web app. The optional Managed Agents API attempt returned HTTP 403.

[![A ₹397 basket and a ₹516 bill. Tolu points to the extra 2 kg pack.](public/assets/share.jpg)](https://tolu.ringback-cloud.workers.dev/)

## Try one shop from start to finish

1. In **Pack Picker**, choose **Speak → Try a Hindi voice note → Transcribe**. Correct any misheard numbers, then choose **Read prices** and review the draft. You can also photograph the [shelf](public/assets/shelf.jpg), type prices, or use the prefilled example offline.
2. The 10 kg bag at ₹501.50 has the lowest price per kilo. One 5 kg bag at ₹278 plus one 2 kg bag at ₹119 meets your target for **₹397**, with ₹3 left. Try changing the budget to ₹390. The most you can take home is 6 kg for ₹357. The smaller basket is clearly marked 1 kg short.
3. Return to ₹400. If you edited a sample, check the prices and tick **I checked these numbers.** Choose **Check this basket against a bill**. In **Bill Check**, select **Photo → Try the example → Read bill**. Tap the second line to see it on the [receipt](public/assets/bill.jpg). Accept the draft, check the bill and confirm any suggested name matches yourself.
4. The printed ₹516 adds up. The bill lists **two** 2 kg packs and the plan listed **one**. That explains the ₹119 difference. Check what actually went into the bag before questioning the charge. **Ask the shopkeeper** gives you a polite way to do it in your language.

**Try it with real groceries.** [Start with a blank shelf](https://tolu.ringback-cloud.workers.dev/packs/?new=1). On one [dated retail listing](docs/field-examples.md), two ₹34 cartons held the same litre as one ₹80 carton. [See the ₹12 difference](https://tolu.ringback-cloud.workers.dev/packs/?demo=cartons). Prices vary by shop.

| At the shop | Try it with sample data |
| --- | --- |
| Which bags should I buy? | [Pack Picker](https://tolu.ringback-cloud.workers.dev/packs/?demo=atta) finds 7 kg for ₹397. |
| How much can I spend on tea? | [The 30-second family shop](https://tolu.ringback-cloud.workers.dev/family/?lang=hi) turns a Hindi voice message into three groceries. Try changing ₹64 to ₹69. |
| Can I afford the whole list? | [My list](https://tolu.ringback-cloud.workers.dev/list/?demo=trip) keeps track of flour, milk and soap on a ₹500 budget. |
| Why is the bill ₹119 higher? | [Bill Check](https://tolu.ringback-cloud.workers.dev/bill/?demo=atta) points to a second small bag on the receipt. |
| What changes if a pack sells out? | [Try the shelf](https://tolu.ringback-cloud.workers.dev/practice/?round=milk) with two small cartons, then just one. |

<details>
<summary>Shopping with a list, a budget or a message from home</summary>

**Sold loose too?** [Try the rice shelf](https://tolu.ringback-cloud.workers.dev/packs/?demo=rice). With ₹71, a 1 kg pack and 250 g loose cover dinner for ₹70.50. The shop must confirm its rate and weighing step. Tick the option to combine the two only if both suit you. [See how the comparison works](docs/buy-by-weight.md) and what changes at ₹70.

**Buying more than one thing?** Choose **Add to my list** after a comparison, or open [the ₹493 trip](https://tolu.ringback-cloud.workers.dev/list/?demo=trip). Lower the budget to ₹480. Taking one fewer ₹31 carton would bring the list to ₹462, leaving ₹18. Choose **Reduce to 1** or **Keep 2**. You can undo either choice. The **Keep this quantity** checkbox in the item editor rules out suggestions to buy fewer. Tick items off and check just the ones in your bag. Share the shopping checklist without sending the family budget.

**Noisy counter?** Choose **Show shopkeeper** in [Pack Picker](https://tolu.ringback-cloud.workers.dev/packs/?round=tight&lang=hi). Switch the card to the language the shopkeeper reads. The large print shows just the selected packs, quantity, prices, total and a short question. The question supports 23 languages. For 12 of them, the numbers keep the shopper’s interface labels. It marks a partial purchase. Your budget, balance and any custom text stay off the card. Closing it returns to the full comparison. Keep your phone in your hand.

**Got a list from home?** [Try a saved Hindi voice note](https://tolu.ringback-cloud.workers.dev/list/?note=voice) without a fresh upload. Replay it while editing the item counts. Or [paste the list](https://tolu.ringback-cloud.workers.dev/list/?note=1) with one item per line and choose **Split lines on this device**. Or go to **Speak list → Try a Hindi voice note → Transcribe**. Check the words, then choose **Read with Sarvam**. Confirm the quantities before adding anything. The [voice sample](public/assets/voice/shopping-hi.mp3) asks for two 500 ml milk pouches, one soap and 250 g of tea. The size stays with the name. Add prices at the shop.

**Deciding between packs for an item already on your list?** Leave its price blank, tap **Compare packs** and choose it. For `Atta 7 kg`, Tolu starts with 7 kg and shows your available budget if every other price is known. Check the quantity and unit, enter the shelf prices, then choose **Review changes**. [Replace](docs/field/pick-review.png) swaps the request for the chosen packs. **Keep both** leaves it on the list. You can undo either choice.

For a count, write `3 × साबुन`. If you paste `3 साबुन`, Tolu asks whether the 3 means three soaps or belongs to the name. It checks a short list of common groceries. Always review the quantities.

**Another person is doing the shopping?** Share the checklist from My list. They can paste the whole message into their own list, even in a different interface language. Tolu checks the format locally. It leaves completed or repeated items unselected, clears old prices and keeps the recipient’s own budget. Review up to 12 items at once. One Undo reverses the import. A weighed checklist can be read at the shop. The recipient must confirm the weighing rules in Pack Picker to create their own order.

**Shopping before you know all the prices?** [Try this list](https://tolu.ringback-cloud.workers.dev/list/?demo=tea) in a fresh tab or enter ₹160, two milk pouches at ₹31 each, soap at ₹34, and tea with its price blank. The known subtotal is ₹96. That leaves [up to ₹64 for tea](docs/field/tea-hi.png). Tick tea to enter its shelf price. A blank means unknown. Enter ₹0 only for a free item.

**Only have the printed total?** Choose **Use my planned items** and type the amount. Tolu compares totals. A matching amount can still hide a missing item and an extra one. Review each line against the receipt and tick the confirmation before checking individual changes. Editing a line clears that confirmation.

**Showing a bill at the counter?** Open [the ₹516 receipt](https://tolu.ringback-cloud.workers.dev/bill/?demo=atta), then **Show cashier**. It shows just line 2, the planned and billed counts, and the ₹119 line difference. Choose a polite question in any of 22 scheduled Indian languages or English, even without connectivity after first load. If the match is ambiguous, the card stays hidden.

**Three for ₹100?** [Open a saved Document AI example](https://tolu.ringback-cloud.workers.dev/bill/?demo=paper). The three biscuit packets stay at ₹100. The soap row shows ₹42 each and ₹77 after a discount. Pick the ₹77 line, then check the bill. The ₹2.45 fee and −₹0.45 round-off give **₹179**. [See why a Hindi reading needed a correction](docs/verification.md#when-a-price-applies-to-the-whole-line).

**Even a matching total can hide a change.** [Check this ₹62 receipt](https://tolu.ringback-cloud.workers.dev/bill/?demo=milk). Two milk pouches were planned at ₹31 each. One rings up at ₹25 and the other at ₹37. The total is still ₹62. Tolu shows both prices for review. There is no extra charge in this example.

**Changed your mind?** Add the [₹397 plan](https://tolu.ringback-cloud.workers.dev/packs/?round=atta) to your list. Go back to Pack Picker, lower the budget to ₹390 and add the revised plan. The list shows **Replace · ₹357** and **Keep both · ₹754** before you decide. Undo brings back the previous list. A ticked pack stays put until you untick it.

**Try a change of plan.** [Pick the packs yourself](https://tolu.ringback-cloud.workers.dev/practice/) in Hindi or English. Tap the large bag and see how the lowest rate per kilo can cost more than you have. Try ₹390, then see what changes when the last small carton of milk sells out. These four practice situations work offline once cached.

These are fictional shelf and till examples. [Dated retail examples](docs/field-examples.md) show when small packs win, when bulk wins, and what changes if a store runs out. The [₹40 masala test](docs/field-examples.md#is-40-enough-for-a-50-g-recipe) follows a shopper-reported pair of prices through an offline checkout. See [what we tested](docs/verification.md) for live service evidence, offline checks and limits.

</details>

## Languages and checks

The [home page](https://tolu.ringback-cloud.workers.dev/?lang=hi), three shopping tools and answer audio cover **Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, Telugu and English**. The speech input selector and shopkeeper questions offer all 22 scheduled languages and English. Recognition and translation quality can vary. Fluent speakers have yet to check every translation. The [language tests](tests/languages.test.mjs) check script, menu, labels, captions and audio coverage.

**[Try a shelf note in 23 languages](https://tolu.ringback-cloud.workers.dev/packs/?note=te&lang=en).** Choose a script and check an earlier Sarvam reading, including any cautions, with **Review saved example**. The calculation works offline once loaded. For a new reading, edit the note and choose **Read this note**. Only that action sends it to Sarvam. The saved result disappears as soon as the text changes.

**At the counter.** In Pack Picker, expand **Ask the shopkeeper** to check a price or whether it requires a coupon. In Bill Check you can check quantities or the total. The original question stays alongside the translation. [See the cards and language checks](docs/verification.md#four-questions-in-23-languages).

**What went wrong in Telugu?** In a [23-language text check](tests/language-bench/), one 2 kg bag came back as 1 kg. After standardizing units, all 23 specific examples produced the right quantities, offers and ₹397 plan. We kept both sets of results. The review screen lets you compare against the original note, and a size inconsistent with a fully specified list of weights needs to be filled in by hand.

**What if the shopper never said how much?** In [20 unseen synthetic notes](tests/shelf-bench/), the revised reader preserved all 12 complete requests and held 7 of 8 unclear ones. The miss was breakfast for four people. The reader assumed 2 kg. Tolu now asks for the amount when every recognized measure is already accounted for by a pack. [Replay all 79 recorded responses](docs/verification.md) locally, including the original failure and its correction.

The [launch film](https://youtu.be/7ed3ixH_aPA) uses Sarvam’s latest TTS model for its original narration. We used stock voices. The film audio is already rendered and separate from the app’s readout requests.

## How the numbers hold up

- The [optimizer](public/lib/optimizer.js) runs locally. It finds the least expensive combination of whole packs using integer paise and whole grams, millilitres or pieces. It accounts for stock, excess and ties. [Tests](tests/optimizer.test.mjs) compare the results with exhaustive enumeration.
- The [list](public/lib/list.js) uses the same line rounding as the bill. If the trip is over budget, it looks for the smallest one-unit change that would fit. It skips items already picked, fractional quantities and the last unit of each grocery.
- The [bill engine](public/lib/audit.js) calculates charges, adjustments and totals separately from differences with the plan. It keeps repeated lines and asks before joining different names. [Similar labels](docs/verification.md#similar-labels-at-the-till) show why a shared weight or price is insufficient. [Receipt tests](tests/bill.test.mjs) cover fractional amounts, rounding and scripts.
- **Limits** are six offers for one interchangeable grocery (up to five sealed sizes plus one loose option when weighing), up to 100 kg, 100 L or 100,000 pieces, 12 items per shopping note, 24 extracted receipt rows or 100 manually entered rows. Check brand, item, offer conditions and net quantity. A price calculator cannot tell which products are interchangeable.

## Privacy, hosting and cost controls

[Privacy and clear-data controls](https://tolu.ringback-cloud.workers.dev/privacy/) · [Worker](src/worker.js) · [Quota rules](src/quota.js)

Manual entry stays in the tab. After the first successful load of the app and offline cache, manual calculations work without data. Speech, photo and text assistance send only the selected input to Sarvam via a Worker. Crop sensitive details before sending. The app keeps no copy of uploads on its server. [Provider retention](https://docs.sarvam.ai/api/platform/data-retention) depends on workspace settings.

The server validates content type, byte length, audio format, photo dimensions, allowed actions and origin. It uses fixed models and bounded outputs. A SQLite Durable Object reserves capacity before dispatch. It limits concurrent calls, uses rotating network identifiers and enforces per-minute, daily, document and whole-demo caps. Limits reduce abuse and can also affect shoppers sharing a network. The weights measure relative load. Actual billing depends on provider usage.

To host your own version, update `name`, `PUBLIC_ORIGIN` and the finite `ASSIST_UNTIL` date in [wrangler.jsonc](wrangler.jsonc). Set conservative quotas for your account. Log in with `npx wrangler login`, run `npm run deploy`, then use `npx wrangler secret put SARVAM_API_KEY` and `npx wrangler secret put METER_SALT` with a new random server-only salt. Confirm the public origin and `/api/status`. The hosted hackathon demo is configured to stop paid assistance at midnight IST on 3 January 2027. The manual tools continue working.
