# A smaller budget at the atta counter

A shopper asks for 7 kg of flour and confirms a ₹400 budget. Halfway through the conversation, they check their pocket and change the budget to ₹390. The agent needs to forget its previous recommendation and explain what the shopper can actually take home.

[Try both budgets in the browser](https://tolu.ringback-cloud.workers.dev/practice/?round=atta) · [Read the calculator code](../../src/mcp.js) · [Verify the two results offline](../../tests/mcp.test.mjs)

## A run in Sarvam Voice Agents

On 26 December 2026, we ran one Hindi simulation in the private **Tolu Grocery Counter** agent. The test runner reported **1 of 1 passed**. Its visible graded check covered confirmation. We separately checked both tool inputs, results and Hindi replies against the shelf below. The caller and prices were synthetic. There was no telephone call.

| Minimum | Budget | Tool result | What the shopper hears |
| --- | ---: | --- | --- |
| 7 kg | ₹400 | 1 × 2 kg + 1 × 5 kg | 7 kg for ₹397, with ₹3 left. |
| 7 kg | ₹390 | Full quantity ₹397. Best partial mix 3 × 2 kg. | ₹7 over. ₹357 buys 6 kg, still 1 kg short. |

[Confirmation and test result](Tolu-voice-start.jpg) · [First calculation and reply](Tolu-voice-400.jpg) · [Revised calculation and reply](Tolu-voice-390.jpg)

The public app offers short, editable [voice notes](https://tolu.ringback-cloud.workers.dev/packs/?demo=atta). The voice agent below is a separate, private test of a conversation. Its screenshots show the actual simulator. The browser practice shelf runs the same calculation locally and never starts a call.

## Rebuild the scenario in a private account

1. In [Sarvam Voice Agents](https://docs.sarvam.ai/voice-agents/why-voice-agents), create a private agent from scratch. Set Hindi as the initial language, use a stock Hindi voice, a one-minute maximum, low temperature and no forwarding or voicemail. Keep it off public channels.
2. Add a custom MCP integration in Tools using `https://tolu.ringback-cloud.workers.dev/mcp`, Streamable HTTP and no authentication. Name it `tolu`. Probe the endpoint and select only **Pack Picker**. The underlying tool is `pack_picker`. Use the editor's tool picker for the integration-specific alias, shown as `tolu_pack_picker` in this run.
3. Use this opening and the behavior below. The same example prices apply on both turns.

> नमस्ते, मैं तोलू हूँ। इस नमूना दुकान में आपको कितने किलो आटा चाहिए और बजट कितना है?

```text
You are Tolu at a sample atta counter. Keep replies short and use the
shopper's language. Never request a name, phone number or payment details.
Accept a whole number of kg from 1 to 25 and rupees from 1 to 2500.
Ask one short question about anything missing. Repeat the need and
budget and wait for confirmation. Do this again after a change.
For each confirmed quote call the selected Tolu Pack Picker tool.
Pass need, unit "kg", budget_rupees and exactly these sample offers:
[{"size":2,"unit":"kg","price_rupees":119},
 {"size":5,"unit":"kg","price_rupees":278},
 {"size":10,"unit":"kg","price_rupees":501.5}]
Use only the returned numbers. Say which packs, total quantity, total
rupees and amount left. If over budget, lead with the gap. Explain the
partial basket and say how far short of the requested kg it falls.
Never imply a partial quantity meets the need. If unavailable, stop and
refer to the browser calculator. Never place orders. End on request or
after two quotes.
```

4. In [Automated tests](https://docs.sarvam.ai/voice-agents/build/tests), create a single Hindi shopper scenario. Ask for 7 kg of atta within ₹400 and confirm. After the answer change only the budget to ₹390 and confirm again. Finish after the second quote. Use a simulation rather than a phone number. Check the account's credit cost before starting.
5. Open the [run transcript](https://docs.sarvam.ai/voice-agents/build/tests/run-tests). Verify that two calls occurred with the same need, same shelf and different budgets. Check each reply against the table, including the missing kilogram. A pass label alone cannot establish numerical accuracy.

For a completely local check from the repo root, run `node --test tests/mcp.test.mjs`. It checks the calculation independently of the agent, voice recognition and speech synthesis.
