# Does the big bag always win?

**For 7 kg of atta, the mix costs ₹348. For 9 kg, the 10 kg bag wins.** You can reproduce both results in Pack Picker by changing a single field.

## Try it in under a minute

1. Open [the flour example](https://tolu.ringback-cloud.workers.dev/packs/?demo=flour), or choose **Start over** and enter **Atta**, **7 kg** and a budget of **₹450**.
2. Enter a 1 kg bag for ₹54 and a 5 kg bag for ₹240. Choose **Add a pack** and enter 10 kg for ₹444. Use **Compare packs**.
3. One 5 kg bag and two 1 kg bags cost **₹348**. Seven 1 kg bags weigh exactly the same and cost ₹378. The mix cuts **₹30** from the price of the same quantity. Try lowering the budget to ₹350 and check the ₹2 left.
4. With the original ₹450 budget, change the target to **9 kg**. A 5 kg bag and four 1 kg bags cost ₹456. The **10 kg bag at ₹444** fits the budget, with 1 kg extra. Decide whether you can use the extra kilo.

The prices come from a [BigBasket listing for Fortune Chakki Fresh Atta](https://www.bigbasket.com/pd/40120174/fortune-chakki-fresh-atta-100-atta-0-maida-5-kg/?nc=l3category&t_pos_item=6&t_pos_sec=1&t_s=Chakki%2520Fresh%2520Atta%252FGodihittu).

## A litre of milk on two different shelves

| Listing | Pack prices | Lowest price for 1 L |
| --- | --- | --- |
| [BigBasket · Amul Taaza cartons](https://www.bigbasket.com/pd/40041431/amul-taaza-fresh-toned-milk-500-ml-carton/) | 200 ml ₹15, 500 ml ₹34, 1 L ₹80 | Two 500 ml cartons for **₹68** |
| [Blinkit · Amul Taaza fresh milk](https://blinkit.com/prn/amul-taaza-toned-fresh-milk/prid/561270) | 500 ml ₹31, 1 L ₹61 | One litre pack for **₹61** |

[Try the carton example](https://tolu.ringback-cloud.workers.dev/packs/?demo=cartons). Each row is its own calculation. Keep fresh milk and cartons separate. On the carton listing we used the priced 1 L option and skipped a second unavailable one.

Try **Stock limits** with the cartons, 1 L needed and ₹70 to spend. Set only the 500 ml stock to **1**. A half-litre carton and two 200 ml cartons cost **₹64** for 900 ml. The cheapest full litre costs ₹75 for five 200 ml cartons. You're 100 ml short on the first plan and ₹5 short of the second.

## Can a bill add up and still be wrong for your basket?

The [BigBasket Eggoz Brown Eggs listing](https://bbnow.bigbasket.com/pd/40211593/eggoz-brown-farm-fresh-eggs-high-bio-available-protein-with-no-ddgs-hormone-steroids-6-pcs/) shows six eggs for ₹78.96 and ten for ₹121.82. Compare just these two packs. A target of 16 eggs costs **₹200.78**. With ₹200 you can buy at most 12 for ₹157.92.

With ₹201, choose **Check this basket against a bill**. Select **Use my planned items**, change the quantity of 6-packs to **2** and enter **₹279.74** as the printed total. Verify the copied rows against this simulated receipt, mark the confirmation and select **Check bill**. That simulated receipt adds up. Bill Check flags **one extra 6-pack worth ₹78.96** against the plan. Check what actually went into the bag before asking for a correction.

## Is ₹40 enough for a 50 g recipe?

A [shopper on r/Frugal_Ind](https://www.reddit.com/r/Frugal_Ind/comments/1epkfqg/smaller_packets_are_more_vfm_is_it_just_me/) reported two garam masala prices in August 2024. A 12 g packet was ₹10, and a 50 g pack was ₹60. These are anecdotal prices. The recipe, budgets and receipt below are our own test scenario.

Open [a blank shelf](https://tolu.ringback-cloud.workers.dev/packs/?new&lang=en), choose grams, enter 50 as your target and add the two prices above.

| ₹40 available | ₹50 available | ₹60 on a sample receipt |
| --- | --- | --- |
| Four packets weigh 48 g. Still 2 g short. | Five weigh 60 g. The 10 g extra costs less than the big pack. | The receipt adds up. Its sixth small packet explains the ₹10 gap. |
| <img src="field/masala-short.png" width="230" alt="Four 12 gram packets cost 40 rupees and leave a 2 gram shortfall."> | <img src="field/masala-enough.png" width="230" alt="Five packets cost 50 rupees and supply 60 grams."> | <img src="field/masala-counter.png" width="230" alt="A sixth packet explains the difference of ten rupees."> |

Send the ₹50 mix to Bill Check, copy your planned items and type ₹60 as the printed total. The app compares those two amounts. It can't verify quantities from a copied list. For this simulated receipt, enter six 12 g packets on the first line. Confirm the quantities and prices once you have checked each against the receipt. The [private checkout view](field/masala-private.png) shows only the line number, planned and billed count, price difference and a polite request. Custom grocery names stay off this view.

These [four screens](../tests/field-browser.mjs) were captured in a 375 px Chrome viewport with the network disabled after loading the app. The same test ran at 1,250 px.

## How to verify

Run `node --test tests/field.test.mjs` from the project directory. Start `npm run dev`, then run `npm run test:field` from a second terminal to check the masala flow in Chrome. The [six regression tests](../tests/field.test.mjs) use fixed inputs and work offline.

We also ran these examples through the local app in Chrome using Playwright at a 375 × 812 viewport. The results matched the calculations above. Splitting the two 6-packs into rows labelled “Eggs 6 pcs” and “Eggs ६pcs” kept the ₹78.96 difference and added a repeated-line warning.

We read the public listings on **26 December 2026 IST**. Prices can vary with date, postcode, stock and offers. These examples use the displayed selling prices, exclude checkout fees and assume the listed price applies to every copy. The budgets, targets, stock limits and receipt are hypothetical. We did not place orders or measure shopper savings. The standard atta and milk demos use separate sample prices. The links on this page load the dated examples.
