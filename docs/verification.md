# What works on the shop floor?

The first check is whether someone can get the right groceries with the money they have. The second is whether someone looking at a bill can tell what to ask about. Here are repeatable checks, including cases where Tolu should say it cannot meet the request.

## Public demo, 26 December 2026 IST

[Watch the 77-second walkthrough](https://tolu.ringback-cloud.workers.dev/demo/). One continuous recording uses the deployed site in Chrome. The voice note and receipt are synthetic. The browser uses the same endpoints a visitor uses. Captions, cursor emphasis, camera framing and music were added afterwards. There are no inserted screens or skipped waiting periods.

| In this take | What happened | HTTP response time to headers |
| --- | --- | ---: |
| Speak in Hindi | Saaras transcribed a request for 7 kg of atta under ₹400. | 200 in 1.448 s |
| Read prices | The draft preserved the 10 kg price of ₹501.50. A 5 kg and a 2 kg pack cost ₹397. | 200 in 0.630 s |
| Read the bill | Document AI returned a reviewable receipt. Selecting a row highlighted it in the photo. | 200 in 4.451 s |

These timings describe one recording. They are not service benchmarks. The shopper confirmed both Hindi and English item matches before Tolu attributed the difference to a second 2 kg pack. The fixed quantity question came from the bundled translation. No further service request was needed.

A separate pass used a spoken bill, shelf image, answer audio and a sample receipt. [The Hindi dub](../integrations/studio/) uses a preset voice. It is generated once during production.

Two private Sarvam applications also used the deployed MCP endpoint. [One Hindi Voice Agents simulation](../integrations/voice/) confirmed the price twice at different budgets. [A two-turn Hindi Cowork conversation](cowork.md) changed the stock mid-shop. Both used synthetic inputs. We checked tool activity, successful HTTP responses and actual outputs against the expected pack counts. The [interactive practice shelf](https://tolu.ringback-cloud.workers.dev/practice/) runs these cases without calling either service.

The [multilingual text check](../tests/language-bench/) records the pilot error and the effect of the unit normalization change. Both predictions files can be scored locally. The scope is one synthetic flour request per language, with the offers in different orders, using 14 numeral sets in total.

## What happens with a weak connection?

A simulated 320 × 568 px phone started with no saved language. A supported local language opened directly. A link or a saved choice still took priority. Hindi and Telugu shoppers typed 1.2 L of buttermilk, 200 ml at ₹15 and 500 ml at ₹35. With ₹84 the best fit was 1.1 L for ₹80. At ₹85 the exact quantity became possible. A second small carton on the bill added ₹15.

[Repeat the example-price test](../tests/samples-browser.mjs) with `npm run test:samples` after starting the local Worker. The main Compare button opens an empty shelf. Change the sample product to rice, set the target to 4 kg and edit just the 2 kg price to ₹150. Tolu still identifies the ₹278 option as an example. Moving an edited sample to a list, bill or share requires checking the numbers first. Another edit resets the check. A deliberate example transfer keeps its label. Partial pack messages say how much is missing and leave out the budget.

The [offline install tests](../tests/weak.test.mjs) simulate a missing picture, a stalled picture and a missing calculator. Separate Chrome sessions could open the picker, list and receipt after either picture failure. An incomplete calculator update stays inactive. These are browser tests with synthetic inputs.

Offline readouts try a matching installed voice only when the browser reports local speech support. Otherwise a caption scrolls into view. The [browser voice test](../tests/readout-browser.mjs) simulates installed and remote voices, interruption, loss of connectivity, editing and cancellation. Actual audio depends on the device.

## Four calculator decisions behind the conversations

Run `node integrations/verify.mjs` offline. Add `--public` to repeat the four calls on the deployed calculator after discovery and tool listing. Both paths matched the four documented results on 26 December. The [Voice Agents simulation](../integrations/voice/) and [Cowork web run](cowork.md) are separate, private tests with synthetic groceries. The replay does not start a new conversation or use a Sarvam key.

## Four questions in 23 languages

In [Pack Picker](https://tolu.ringback-cloud.workers.dev/packs/?demo=atta), open **Show shopkeeper** and choose another language. Close the card and open **Ask the shopkeeper** to ask about a coupon or minimum spend. In [Bill Check](https://tolu.ringback-cloud.workers.dev/bill/?demo=atta), the two questions cover quantities and the total including adjustments. Both menus work offline after the app is cached.

| Urdu | Manipuri | Santali |
| --- | --- | --- |
| ![Price check in Urdu](field/price-ur.png) | ![Price check in Meetei Mayek](field/price-mni.png) | ![Price check in Ol Chiki](field/price-sat.png) |

These examples keep Hindi labels for the count and total. The question alone changes. The cashier never sees the budget. Sindhi questions use Devanagari, while the separate shelf example uses the Arabic script.

Run `npm run test:phrases` with the development server open. It cycles the 4 questions through 11 interface and 23 question languages, checking 1,012 combinations offline. It also checks how each price question fits on the card. [The comparison tests](../tests/counter-phrases.test.mjs) preserve a list of wording changes against [48 original translations](../tests/language-bench/questions.json). The 11 main languages use their existing interface dictionaries. Small-screen Tamil price cards use a shorter form.

This is a coverage check. The output may sound unnatural. A fluent speaker should check the Kashmiri payment phrase and whether the Sindhi quantity request unambiguously refers to each item. The cards show counts so both people can point to the numbers.

## One shelf question, 23 language choices

On the [language sampler](https://tolu.ringback-cloud.workers.dev/#languages), choose a voice and use the text link below **Open Pack Picker**. The example language is independent of the interface language. **Review saved example** opens the draft recorded for that exact request. **Use these numbers** fills the editable price rows. A previous comparison remains available through Undo.

| [Telugu](https://tolu.ringback-cloud.workers.dev/packs/?note=te&lang=te) | [Urdu](https://tolu.ringback-cloud.workers.dev/packs/?note=ur&lang=hi) | [Manipuri](https://tolu.ringback-cloud.workers.dev/packs/?note=mni&lang=pa) |
| --- | --- | --- |
| ![Recorded Telugu response](field/shelf-te.png) | ![Recorded Urdu response](field/shelf-ur.png) | ![Recorded Manipuri response](field/shelf-mni.png) |

These are the 23 [recorded text inputs and drafts](../tests/language-bench/) displayed in the actual Pack Picker. There were 21 advisory messages. All 23 recorded examples led to ₹397 in an offline mobile browser. This tests replay and arithmetic. It adds no fresh model predictions. Editing a note removes the saved choice. Only an explicit **Read this note** sends the edited content for a fresh draft, which can differ.

Run `node tests/language-bench/build-samples.mjs --check` to compare the deployed picker’s source with the frozen responses. The public files include the text, draft and offer checks. Any changes to the examples need a fresh documented run before being labelled as model results.

Three additional font subsets help display these examples on phones without those scripts. They are self-hosted Noto Sans [Meetei Mayek](https://fontsource.org/fonts/noto-sans-meetei-mayek), [Ol Chiki](https://fontsource.org/fonts/noto-sans-ol-chiki) and [Arabic](https://fontsource.org/fonts/noto-sans-arabic) from Fontsource 6.0.0. The [bundled fonts and licenses](../public/assets/scripts/) use SIL OFL 1.1. Other scripts use system fallbacks.

## A voice note from home

[Play the 30-second film and try three prices](https://tolu.ringback-cloud.workers.dev/family/). The interactive example uses the real list calculator with sample prices. Try this list opens a separate tab. The original family list stays in its own tab.

[![One packet of tea and ₹64 to spend](field/family-en.png)](https://tolu.ringback-cloud.workers.dev/family/)

The film combines the Hindi note, English subtitles, original illustrations, music and screens from a live Hindi mobile run. The [Hindi price example](field/family-hi.png) shows the ₹5 gap. It is an edited demonstration. The separate [77-second walkthrough](https://tolu.ringback-cloud.workers.dev/demo/) shows a continuous live shelf and receipt check.

The [7.6 second Hindi sample](../public/assets/voice/shopping-hi.mp3) uses a stock Bulbul voice and an invented errand. In the saved live run, Saaras transcribed “दूध के दो पैकेट” and “500 मिलीलीटर वाले”. Sarvam 105B returned three editable rows in order. Both requests succeeded. The pack count was 2, the size was 500 ml, and tea’s 250 g stayed in its name.

| Grocery | Count | Price after accepting |
| --- | --- | --- |
| दूध 500 मिलीलीटर | 2 | Unknown |
| साबुन | 1 | Unknown |
| चाय पत्ती 250 ग्राम | 1 | Unknown |

[Play the saved Hindi voice note](https://tolu.ringback-cloud.workers.dev/list/?note=voice) after the first visit. The audio, [transcript and rows](../public/list/saved-clip.js) are a public example. Check the three items, change the milk quantity and skip the tea. If you add those rows, **Undo** restores the previous list and budget. The transcript and rows remain available if the audio fails to load.

[![Hindi voice note and saved transcript](field/saved-voice-hi.png)](https://tolu.ringback-cloud.workers.dev/list/?note=voice&lang=hi)

For your own note, choose **Speak list** in [My list](https://tolu.ringback-cloud.workers.dev/list/). A transcript is editable before structured extraction. A plain checklist also works [without uploading the note](https://tolu.ringback-cloud.workers.dev/list/?note=1). A Tolu checklist goes through local format checks. Old prices and the sender’s budget never populate the recipient’s basket.

### Could the last word get lost?

A synthetic 20.5-second note with sound only in the last half-second exposed a mismatch. Previously, the player could play all 20.5 seconds even though conversion ended at 20. The [converter](../public/lib/media.js) and [server](../src/worker.js) now enforce 1 to 20 seconds. The preview plays the same mono WAV that the shopper can send. The recording stays available during transcript corrections, item review and back navigation. Closing the dialog releases the audio URL.

In the [voice browser test](../tests/voice-preview.mjs), the actual uploaded bytes matched the preview for all three tools. The test uses real muted playback, synthetic clips and simulated server responses. The [capture test](../tests/voice-capture.mjs) also used Chrome’s real MediaRecorder and a local oscillator. A manual stop at about 2 seconds produced a 1.98 second clip. The automatic stop produced 19.74 seconds. Cancelling before and after access stopped the input tracks. No real microphone or customer audio was used. See [boundary and stereo checks](../tests/audio.test.mjs). The separate [offline example test](../tests/saved-clip.mjs) checks 66 layouts, edited counts, skip, undo, missing audio and the previous budget across 11 interfaces.

## A ₹160 errand

Open [My list](https://tolu.ringback-cloud.workers.dev/list/) in a new tab and set the trip budget to ₹160. Add two 500 ml milk pouches at ₹31 each, one ₹34 soap and one tea packet with the price blank. A self-contained browser run used these illustrative prices. The phone was offline after loading Tolu.

| Before leaving home | At the shelf | At checkout |
| --- | --- | --- |
| ₹96 of known prices leaves ₹64 for tea. | Tick tea. Enter ₹64. The planned total becomes ₹160. | A ₹165 receipt shows a ₹5 gap. After confirming tea was billed at ₹69, Tolu points to the price change. |
| <img src="field/tea-hi.png" width="245" alt="Hindi list shows 64 rupees left for tea."> | <img src="field/tea-price-en.png" width="245" alt="Tea price entry at the shop."> | <img src="field/tea-check-ta.png" width="218" alt="Tamil bill check shows the price of tea increased by five rupees."> |

A cap applies to the whole row. When several prices are missing, the remaining amount is shared across all those items. No unknown value becomes zero. To check out early, choose the items you have picked and explicitly opt to compare only those.

## From a request to actual packs

A mobile test uncovered a double-counting risk. A shopper with an unpriced “Atta 7 kg” row could add a 5 kg pack and a 2 kg pack and still have the original request on the list. The **Compare packs** button now offers each pending grocery. A recognized size with an explicit unit can fill the target. A bare number never becomes a weight. Shoppers can still compare a different item.

| Starting list | What to check |
| --- | --- |
| ₹500, one soap at ₹34, two milk pouches at ₹31, atta 7 kg with no price | Choose atta. Only that row has no price, so the budget offered is ₹404. The two bags at ₹278 and ₹119 bring the full list to ₹493. [See the choices](field/pick-review.png). |
| The same list with milk also unpriced | The list shows ₹466 for both outstanding items together. Neither one gets that entire amount by default. After accepting the bags, there is ₹69 for both milk pouches. [Hindi example](field/pick-hindi-review.png). |
| Three soaps, ₹34 each | Type `3 × साबुन` or confirm the count for `3 साबुन`. The subtotal should be ₹102. Unknown names stay editable. |
| Half a kilo of potatoes | A Tolu checklist can transfer a quantity of 0.5. The recipient supplies the new unit price. At ₹40 per kilo the subtotal is ₹20. Prices and household budgets are never imported. |

The choice is tied to one row in this tab. Prices, budget and grocery names stay out of the link. Choosing a pack only prepares the comparison. The household list stays unchanged until the shopper approves a choice. Replacing a row preserves its quantity preference. A changed request blocks an outdated replacement.

## When the total stays the same

A test started with a ₹493 household list. The two milk pouches were expected at ₹31 each. A receipt priced one at ₹25 and one at ₹37. The first version grouped the quantities and costs correctly but reported a match, with only a reminder to check repeated rows.

The [isolated ₹62 example](https://tolu.ringback-cloud.workers.dev/bill/?demo=milk) now compares how many were sold at each price. Reordering two rows or splitting two identical pouches across lines does not count as a change. If identical unit prices produce a different subtotal solely from rounding each line, the result explains rounding. No automatic refund or overcharge claim follows from a difference.

| [English](field/prices-en.png) | [Hindi](field/prices-hi.png) |
| --- | --- |
| ![Two expected at ₹31, billed at ₹25 and ₹37](field/prices-en.png) | ![The same comparison in Hindi with an offline text readout](field/prices-hi.png) |

For the simple two-pack case, the **Hear the check** caption includes the three individual prices. The speech formatter accepts only numeric prices for this message. The item name stays on the phone. The screenshots show the offline captions.

## When a price applies to the whole line

[Try the printed bill](https://tolu.ringback-cloud.workers.dev/bill/?demo=paper) · [Original example image](../public/assets/bill-179.jpg) · [Saved reading](../public/bill/paper.js) · [Hindi comparison](../tests/synthetic-bill-hi.json)

On 26 December we passed one synthetic example image to Sarvam Document AI. The service supplied three biscuit packets for ₹100 without a unit price. It gave both ₹42 each and a line total of ₹77 for two soaps. The printed ₹7 discount explains the difference. It also read the ₹2.45 bag fee and the −₹0.45 round-off. Only the soap row had usable coordinates. The replay shows the source image and stored figures locally. It makes no extraction call.

| What you select | Biscuits | Soap | Fee | Round-off | Calculated | Compared with ₹179 |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| ₹42 each | ₹100 | ₹84 | +₹2.45 | −₹0.45 | ₹186 | Check the ₹7 gap |
| ₹77 for the entire line | ₹100 | ₹77 | +₹2.45 | −₹0.45 | ₹179 | Adds up |

<img src="field/bill-179.png" width="760" alt="Bill Check offline. The receipt shows two soaps at ₹42 with a ₹7 line discount. The shopper is asked to choose the ₹42 rate or the printed ₹77 line.">

A separate Hindi text trial exposed a mistake. The first response separated the item discount from the soap and supplied the adjustment as `-45 पैसे`. The original parser stopped there. After a prompt and parser change the new draft preserved the adjustment and repeated the soap, once with a ₹42 rate and again with a ₹35 rate and a ₹77 line. It also placed the ₹2.45 bag on its own row. Selecting ₹77 alone still gave ₹263. Removing the duplicate ₹84 line after checking the source gave ₹179. The app now highlights repeats in both the draft preview and editor. The shopper must decide whether they really bought two identical items.

These two examples test different input formats. They cannot establish broader model accuracy. The [browser check](../tests/receipt-amounts.mjs) runs the Hindi response as a local fixture and demonstrates the correction. The [arithmetic checks](../tests/receipt-amount.test.mjs) include 2,000 generated baskets. Prices use integer paise. Switching a field to line pricing keeps the per-unit value separate. A line without a unit rate suppresses the simple cashier claim. Tolu only applies an explicit adjustment and never erases a one-paisa difference. A round-off above ₹1 in either direction triggers a review as a product precaution.

## Similar labels at the till

[Open the ₹516 receipt](https://tolu.ringback-cloud.workers.dev/bill/?demo=atta) and edit the second item. The sample plan calls for one 2 kg bag of atta.

| Printed label | What to check |
| --- | --- |
| आटा २ किलो | Confirm the suggested link to Atta 2 kg. The printed name stays on screen. Undo restores the unlinked row. |
| दूध २ किलो | The size matches, the product differs. Only a manual choice remains. Even after a manual link, Tolu withholds the simplified cashier card. |
| Atta 2000 g | The weight converts exactly. Confirm before linking these labels. |
| Atta 2 × 1000 g | A bundle may represent a different selling unit. Check it before choosing a match. |

A matching price cannot establish that two items are the same. The shortcut checks the product and a single stated size. Across languages, it recognizes the built-in names of atta, milk and soap when the size has only one candidate. General brand names, unfamiliar translations and numbers in a name may need the manual picker.

The [receipt fixtures](../tests/receipt-field.test.mjs) use invented rows. They exercise a signed, separate invoice deduction, multipliers, mixed scripts and the 80-character receipt label limit. If abbreviation would give two long labels the same shortened name, the shopper has to supply names before comparing them to a plan. These checks cover the app’s interpretation of extracted rows. They do not measure the model’s recognition rate on photographs.

## When to ask someone instead

The [shelf-note evaluation](../tests/shelf-bench/) separates an initial pass, development work and 20 previously unseen requests. The unseen set gave twelve exact answers for twelve complete notes. Seven of eight unclear notes stopped. The last one asked about breakfast for a household of four. A model invented a 2 kg target. Tolu now asks for the missing weight. Recorded mistakes stay in the repo, so the effect of a local change can be checked without credits.

Try pasting **Rice for 4 people. 1 kg costs ₹56, 500 g costs ₹30.** in Pack Picker. Enter a minimum of 2 kg or use the manual form. Two large bags cost ₹112. The original note can be visible for reference while typing and is discarded when leaving the page. Live readings can change. A shelf photograph supplies no personal budget or shopping target.

### Four people, how much rice?

We tried a new Hindi note against the public site in mobile Chrome. Both requests used synthetic groceries and the live services. Both returned HTTP 200. The first draft guessed 4 kg from the number of people. Tolu held the guess and showed the original note with a question. Only a revised note with an explicit 1.5 kg target produced an accepted comparison.

| [Original note](field/rice-question-hi.png) | [After editing](field/rice-answer-hi.png) |
| --- | --- |
| घर में ४ लोग हैं। चावल लेना है। १ किलो ₹५६ और ५०० ग्राम ₹३०। | मुझे १.५ किलो चावल चाहिए। १ किलो ₹५६ और ५०० ग्राम ₹३०। मेरा बजट ₹९० है। |
| Family of four, two pack prices, no target. Tolu asks for the total quantity. | A 1 kg bag and a 500 g bag cost ₹86 together. ₹4 remains. |

This is a new demonstration of the safeguard. It does not change the recorded first-pass results.

## Reproduce the decisions

| Starting point | Change | Expected result |
| --- | --- | --- |
| [Atta](https://tolu.ringback-cloud.workers.dev/packs/?demo=atta) | Allow ₹400 for 7 kg | ₹397 for 7 kg. ₹3 remains. |
| Same sizes | Reduce budget to ₹390 | Three 2 kg packs for ₹357. The result is 1 kg short. |
| [My list](https://tolu.ringback-cloud.workers.dev/list/?demo=trip) | Reduce budget to ₹480 | The original ₹493 list stays in place. One fewer milk carton would bring it to ₹462. Try it and undo. |
| [Receipt](https://tolu.ringback-cloud.workers.dev/bill/?demo=atta) | Check the original sample | The ₹516 sum is correct. Check whether a second 2 kg bag actually went into the basket. |
| Same bill | Change the printed total only | Arithmetic and the difference from the basket are reported separately. |
| [Dated grocery listings](field-examples.md) | Compare 7 kg and 9 kg at the same prices | The cheapest mix changes with the amount needed. |

## Exercise the release without credits

Install Node.js 22.13 or newer, Chrome and the locked npm packages. Run `npm test`, start `npm run dev` in its own terminal, then run the browser commands below from the repository root.

| Check | What is covered |
| --- | --- |
| `npm test` | Whole-pack optimization against exhaustive search, paise arithmetic, discounts, repeated rows, language coverage, list state, stream ranges, request validation, quota reservations and expiry. |
| `npm run test:family` | 264 layouts in 11 languages. Check film seeking, Hindi captions and the three offline price choices, then confirm an existing list and its budget survive. |
| `npm run test:home` | All 11 landing-page languages at 37 widths plus the 320 px receipt in each script. Separate audio choice, restored preferences, denied storage and an offline transfer to the ₹493 list. |
| `npm run test:browser` | Chrome suites covering keyboard, focus after input errors, offline storage, failed assistance, narrow and wide viewports, stress cases and 240 layout states. Live calls are blocked. |
| `npm run test:practice` | English and Hindi, four shelf scenarios, six widths including 320 pixels, keyboard controls and offline handoff without overwriting an earlier draft. |
| `npm run test:counter` | 265 layouts of the shopkeeper card across 11 languages, 6 widths, keyboard navigation, offline use, partial purchases and absence of household budget or unrecognized free text. |
| `npm run test:readout` | 10 browser checks of partial quantities, changed budgets and bills, interrupted playback, service limits and offline captions in 11 languages. The numeric formatter runs locally. Network speech and audio playback are simulated. |
| `npm run test:questions` | Ten different clarification screens in each of 11 interface languages, keyboard focus, manual stock entry, undo, corrected note and privacy of the original. |
| `npm run test:shelf` | 79 recorded drafts run through the mobile UI with current local checks. This includes 58 comparisons, 20 incomplete or unsupported requests and one complete request held for an uncertain budget. No upstream requests. |
| `npm run test:confirmation` | Five mobile and desktop navigation checks, all 11 languages offline, provisional totals, verified line counts, rechecking edited rows, reconnection and preservation of unsent text. |
| `npm run test:note` | Eleven languages, 63 layout checks, local lists, contact warnings, duplicate detection, one-step undo and a ₹160 basket. Speech and extraction responses are mocked. |
| `npm run test:handoff` | Eleven transfers between different interface languages at 320 px, using a simulated clipboard. Completed items, repeated imports, recipient budgets, local processing and undo. |
| `npm run test:keep` | Keep a required amount, edit the preference, switch languages, undo and send a priced basket to Bill Check offline. |
| `npm run test:book` | Cached text samples, 161 layouts across 23 languages, all 11 interfaces, restored edits, right-to-left text and one failing then two successful simulated requests. |
| `npm run test:amounts` | 88 offline layouts in 11 languages, an unresolved price choice, explicit signed rounding, Undo and an ₹84 duplicate corrected from a saved Hindi draft. |
| `npm run test:labels` | 66 receipt comparisons across 11 interfaces at 320 px offline. Try conflicting products, bundle markings, unit conversion, long labels, reload and undo. |
| `npm run test:rates` | 55 bill layouts across 11 languages. Check an equal total, offsetting prices, an edited receipt, one paisa of rounding and offline numerical captions. |
| `npm run test:counts` | 34 layouts. Confirm three soaps at ₹34 or keep the number in the name. Import a Tolu checklist with 0.5 kg and enter a new price. |
| `npm run test:target` | 99 layouts across 11 languages. Select an unpriced request, review changes, undo, try a 1 kg shortfall, and check a ₹493 receipt. Runs offline after the first visit. |
| `npm run test:unpriced` | Incomplete list, shelf prices, privacy of shared text, picked items, revisions, reload, weighted quantities and 11 interface languages. Starts its own local server. |
| `npm run test:field` | Type two reported masala packet prices while offline, change the spending limit, bring the expected quantity to the bill, verify an extra scan and open the private card. |
| `npm run test:cashier` | Offline checkout and back navigation, 23 fixed questions, 172 layouts and mixed script confirmations. Tests also check hiding household totals and free text on the private card. |
| `npm run test:dialogs` | 22 assistance flows, 154 layout states and 44 simulated responses. These check the interface, not provider accuracy. |
| `npm run test:demo` | Playback and chapters from 320 to 1,360 CSS pixels, English captions, offline transcript and a route back to the calculator. |
| `python -m unittest discover -s integrations/studio` | Five offline dubbing tests covering configuration, request handling and resumption. |

The service meter uses a local in-memory SQLite test fixture for the same reservation code that runs in a Durable Object. Tests include a temporary provider cooldown, concurrent slots, clock rollover in India, independent caps and operation without a key. Manual calculations stay available if the provider is unavailable or a limit is reached.

## Boundaries

The examples and headless browser runs do not measure household adoption or money saved in shops. Real pricing can depend on membership, location, minimum spend, stock and brand. Confirm those conditions and any extraction before using the totals. Script and interface checks do not establish translation quality for all speakers. The app deliberately asks a shopper to decide whether similarly named items match.
