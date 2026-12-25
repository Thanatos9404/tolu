# Tolu

**Which packs should I buy? Did I get billed for what I picked?**

Two grocery tools for the [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon), track 03 · Save More Money. A work in progress by Yashvardhan Thanvi.

1. **Pack Picker** finds the cheapest combination of whole packs that covers the amount you need. Set a budget and see how far it goes.
2. **Bill Check** checks a receipt against the planned basket, so you can spot a quantity difference even when the bill adds up correctly.

## Try the example

You need 7 kg of atta and have ₹400. The [shelf](public/assets/shelf.jpg) shows 2 kg at ₹119, 5 kg at ₹278 and 10 kg at ₹501.50. The cheapest price per kilo is on the 10 kg bag. Buying one 5 kg pack and one 2 kg pack costs **₹397** and leaves ₹3. The bigger bag would also include 3 kg more flour.

The [practice bill](public/assets/bill.jpg) totals ₹516. The arithmetic is correct. Check whether you took **two** 2 kg packs, because the plan called for one. That difference is ₹119. The examples use illustrative prices, not live listings.

## Run the core

Use Node 22.12 or later. These commands run offline without credentials.

```sh
node examples/try.mjs
node --test tests/optimizer.test.mjs tests/bill.test.mjs
```

To repeat the live extraction test with your own credits, set `SARVAM_API_KEY` privately in your terminal, then run `node examples/try.mjs --live`. This sends the sample Hindi message to Sarvam 105B Conversations and Prism, and the synthetic receipt to Document AI. Never put an API key in a client file or commit it.

## How it works

* [Exact pack solver](public/lib/optimizer.js) uses dynamic programming in grams, millilitres or pieces, and integer paise. It respects optional stock limits and finds a runner-up.
* [Receipt checker](public/lib/audit.js) checks line totals, adjustments and quantities locally.
* [Server-side Sarvam adapter](src/sarvam.js) turns speech, shelf labels and receipt photos into drafts. The model reads the offers. The calculator picks the packs. Always verify amounts and product equivalence before paying.

The browser experience and demo are in development.
