# Tolu · Pick your packs. Check your bill.

**You have ₹400 and need 7 kg of atta. Which bags go in the basket?**

[Open Tolu](https://tolu.ringback-cloud.workers.dev/) · [Watch the 36-second demo](https://tolu.ringback-cloud.workers.dev/assets/launch.mp4) · [Pick packs](https://tolu.ringback-cloud.workers.dev/packs/?demo=atta) · [Check a bill](https://tolu.ringback-cloud.workers.dev/bill/?demo=atta)

[![A ₹397 basket and a ₹516 bill. Tolu points to the extra 2 kg pack.](public/assets/share.jpg)](https://tolu.ringback-cloud.workers.dev/)

Two mobile web tools for people shopping on a budget. No account, bank connection or app download. Built by Yashvardhan Thanvi for **Save More Money**, track 03 at the [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon).

## Try one shop from start to finish

1. In **Pack Picker**, choose **Speak → Try a Hindi voice note → Transcribe**. Correct any misheard numbers, then choose **Read prices** and review the draft. You can also photograph the [shelf](public/assets/shelf.jpg), type prices, or use the prefilled example offline.
2. The 10 kg bag at ₹501.50 has the lowest price per kilo. One 5 kg bag at ₹278 plus one 2 kg bag at ₹119 meets your target for **₹397**, with ₹3 left. Try changing the budget to ₹390. The most you can take home is 6 kg for ₹357. The smaller basket is clearly marked 1 kg short.
3. Return to ₹400 and choose **Check this basket against a bill**. In **Bill Check**, select **Photo → Try the example → Read bill**. Tap the second line to see it on the [receipt](public/assets/bill.jpg). Accept the draft, check the bill and confirm any suggested name matches yourself.
4. The printed ₹516 adds up. The bill lists **two** 2 kg packs and the plan listed **one**. That explains the ₹119 difference. Check what actually went into the bag before questioning the charge. **Ask the shopkeeper** gives you a polite way to do it in your language.

These are fictional shelf and till examples. [Three dated retail examples](docs/field-examples.md) show when small packs win, when bulk wins, and what changes if a store runs out.

## Start locally

Use Node.js 22.12+ and npm. The calculator, bill editor, recorded examples and test suite need no Sarvam account.

```sh
npm ci
npm test
npm run dev
```

Open [127.0.0.1:8787](http://127.0.0.1:8787/). In a second terminal run `npm run test:browser` with Google Chrome installed. The Playwright tests block all paid requests and exercise local flows, narrow screens, keyboard entry, offline use, localization and recovery. `node examples/try.mjs` runs a short command-line example.

**Optional live calls** require your own Sarvam credits. Create a local, ignored `.dev.vars` file containing `SARVAM_API_KEY=your_key` and restart Wrangler. Never include a key in browser code. To run the standalone live example, set `SARVAM_API_KEY` in your server shell and use `node examples/try.mjs --live`. Tests and live calls have separate entry points.

## Where Sarvam helps

| Shopper action | Service and implementation |
| --- | --- |
| Say the sizes, prices and budget | [Saaras v4](src/sarvam.js) transcribes a short voice note. The shopper edits the transcript before extraction. |
| Read out a receipt | [Dictate](src/sarvam.js) keeps line breaks and repeated items for a second look. |
| Turn words into rows | [Sarvam 105B Conversations](src/sarvam.js) produces constrained JSON. A rupee and paise normalizer preserves “501 रुपये 50 पैसे” as ₹501.50. |
| Check for a catch | [Sarvam Prism](src/sarvam.js) looks for conditional prices and mixed goods in pack text. Inspect the offer before comparing. |
| Photograph the shelf | A separate [Token Factory vision call](src/sarvam.js) reads the pack labels. Tolu asks for the required amount if it is missing. |
| Inspect a receipt | [Document AI Extract](src/sarvam.js) reads quantities, unit prices, fees and discounts. Source coordinates link results to the photo. |
| Speak to the cashier | [Mayura and Sarvam Translate](src/sarvam.js) translate fixed questions. One quantity question is [available offline](public/assets/cashier.json) in all 22 scheduled Indian languages plus English. |
| Hear the result | [Bulbul](src/speech.js) reads a limited sentence made from the calculated numbers. The example clips are pre-generated. |

The core interfaces and answer audio cover **Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, Telugu and English**. The speech input selector and shopkeeper questions offer all 22 scheduled languages and English. Recognition and translation quality can vary. This is not a claim of native-speaker validation in every language. The [language tests](tests/languages.test.mjs) check script, menu, labels, captions and audio coverage.

A [read-only MCP tool](docs/cowork.md) also exposes the exact pack calculation for clients such as Sarvam Cowork. The public endpoint has passed two MCP protocol versions. The managed connector requires separate workspace access.

## How the numbers hold up

- The [optimizer](public/lib/optimizer.js) runs locally. It finds the least expensive combination of whole packs using integer paise and whole grams, millilitres or pieces. It accounts for stock, excess and ties. [Tests](tests/optimizer.test.mjs) compare the results with exhaustive enumeration.
- The [bill engine](public/lib/audit.js) calculates charges, adjustments and totals separately from differences with the plan. It keeps repeated lines and asks before joining different names. [Receipt tests](tests/bill.test.mjs) cover fractional amounts, rounding and scripts.
- **Limits** are six offers for one interchangeable grocery, up to 100 kg, 100 L or 100,000 pieces, and 24 receipt rows. Check brand, item, offer conditions and net quantity. A price calculator cannot tell which products are interchangeable.

## Privacy, hosting and cost controls

[Privacy and clear-data controls](https://tolu.ringback-cloud.workers.dev/privacy/) · [Worker](src/worker.js) · [Quota rules](src/quota.js)

Manual entry stays in the tab. After the first successful load of the app and offline cache, manual calculations work without data. Speech, photo and text assistance send only the selected input to Sarvam via a Worker. Crop sensitive details before sending. The app keeps no copy of uploads on its server. [Provider retention](https://docs.sarvam.ai/api/platform/data-retention) depends on workspace settings.

The server validates content type, byte length, audio format, photo dimensions, allowed actions and origin. It uses fixed models and bounded outputs. A SQLite Durable Object reserves capacity before dispatch. It limits concurrent calls, uses rotating network identifiers and enforces per-minute, daily, document and whole-demo caps. Limits reduce abuse and can also affect shoppers sharing a network. Weight units are internal controls, not a billing guarantee.

To host your own version, update `name`, `PUBLIC_ORIGIN` and the finite `ASSIST_UNTIL` date in [wrangler.jsonc](wrangler.jsonc). Set conservative quotas for your account. Log in with `npx wrangler login`, run `npm run deploy`, then use `npx wrangler secret put SARVAM_API_KEY` and `npx wrangler secret put METER_SALT` with a new random server-only salt. Confirm the public origin and `/api/status`. The hosted hackathon demo is configured to stop paid assistance at midnight IST on 3 January 2027. The manual tools continue working.
