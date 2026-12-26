# Pack Picker in Sarvam Cowork

Ask a grocery question in your own language. A Cowork agent can send just the sizes, prices and budget to Tolu’s `pack_picker` tool. Tolu calculates with whole packs and integer paise. The agent explains the result.

> मेरे पास ₹400 हैं और मुझे कम से कम 7 किलो आटा चाहिए। 2 किलो का पैकेट ₹119, 5 किलो का ₹278 और 10 किलो का ₹501.50 है। कौन से पैकेट लूँ?

**One 5 kg pack and one 2 kg pack cost ₹397.** You get all 7 kg with ₹3 left. The 10 kg pack costs less per kilo but would put you ₹101.50 over budget.

Now say “Only ₹390 today.” The minimum checkout still costs ₹397. Three 2 kg packs give you the most you can buy for that budget, **6 kg for ₹357, still 1 kg short**. These are example shelf prices. [Try the same basket in the browser](https://tolu.ringback-cloud.workers.dev/packs/?demo=atta).

## A Hindi stock change in Cowork

We ran **Tolu Pantry Planner** privately in Sarvam Cowork on 26 December 2026. The only attached connector was Tolu and the agent used the Pack Picker tool on both turns. We checked the responses against our own HTTP service and the local calculation. The text and inventory below are artificial test inputs.

> मुझे 1 लीटर दूध चाहिए। ₹69 हैं। 500 ml का पैक ₹34 का है और दुकान में ऐसे 2 पैक हैं। 1 लीटर का ₹80 वाला 1 पैक भी है। कौन सा लूँ?

Two 500 ml cartons at ₹34 make one litre for **₹68**. The shopper has ₹1 left. [First tool result](../integrations/cowork/Tolu-cowork-first.jpg) · [Try it](https://tolu.ringback-cloud.workers.dev/practice/?round=milk)

> अब 500 ml का सिर्फ 1 पैक बचा है। बाकी सब वही है। ₹69 में कितना दूध मिल सकता है? कितना कम पड़ेगा?

With only one small carton left, a full litre costs **₹80**, which is ₹11 over budget. ₹34 buys just 500 ml. That leaves ₹35 and a **500 ml shortfall**. [Second tool result](../integrations/cowork/Tolu-cowork-shortfall.jpg) · [Try it](https://tolu.ringback-cloud.workers.dev/practice/?round=last)

The agent initially treated “2 atta” as 2 kg. We tightened its instructions and the follow-up test asked for the missing unit and stock count. A brief English closing sentence still appeared after one Hindi response. The numerical checks cover the two turns above. These checks do not establish general language accuracy.

## Connect in Cowork

1. Add a custom connector named `tolu` in Sarvam Cowork. Use `https://tolu.ringback-cloud.workers.dev/mcp` as its remote HTTP server, choose no sign-in and keep it private. The endpoint accepts MCP POST requests. An ordinary browser GET returns 405.
2. Test the connection. Look for the single tool `pack_picker`. If Sarvam reports a pending review, wait for approval before attaching it.
3. In Agent Builder, attach just this connector to a private grocery agent. Use the following instructions and test the two milk questions above in order. Expand the activity to check each Pack Picker call. For the flour example, state that there are enough of all three sizes.

```text
Help shoppers spend less at checkout. Answer in their language.
Ask for the minimum quantity and each pack's size and rupee price.
Compare only interchangeable packs of the same item. Ask about ambiguous
units, conditional discounts or missing prices. Never invent a price.
Ask for available stock or confirmation that there are enough packs.
Call pack_picker with only numbers and units. Omit an unknown budget.
Omit stock if there are enough. Recalculate after stock or price changes.
Recalculate after a budget change too. For several items, show the
remaining balance after each. Ask which item takes priority if necessary.
Give counts, sizes, the quantity bought and the total in rupees.
Mention any money left. If the target does not fit, say that first.
Give the shortfall and, if available, the maximum within budget. Always
say how much quantity is missing from a partial basket.
If the tool is unavailable, direct the shopper to Tolu's browser calculator.
Never place an order or claim to have checked current store prices.
```

Sarvam describes [custom connectors in Cowork](https://docs.sarvam.ai/changelog/2026/11/30) and [connector reviews for Managed Agents](https://docs.sarvam.ai/managed-agents/features/mcp-connectors). A local MCP test verifies the endpoint. The Cowork tool trace verifies a particular account's connection.

## What the tool receives

Here is the exact input for the first example.

```json
{
  "need": 7,
  "unit": "kg",
  "budget_rupees": 400,
  "offers": [
    {"size": 2, "unit": "kg", "price_rupees": 119},
    {"size": 5, "unit": "kg", "price_rupees": 278},
    {"size": 10, "unit": "kg", "price_rupees": 501.50}
  ]
}
```

- Mix kg and g, or L and ml. Use `pcs` for pieces. The response normalises sizes and quantities to the `unit` field, one of g, ml or pcs. Each amount must resolve to 1–100,000 whole base units. Use up to six offers with prices in rupees to two decimals.
- Add `"stock": 1` to an offer if only one is available. Zero disables that offer. Omitted stock means unlimited. The optional budget can be zero.
- `cheapest` is the minimum checkout meeting the target, even if it is over budget. Check `status` first. For `over_budget` or `insufficient_stock` with an explicit budget, `max_under_budget` shows how much you can actually buy. An impossible stock target leaves `cheapest` null. `next_by_cost` can include extra quantity or exceed the budget.
- The handler accepts at most 12 KiB per request and limits each solve to 20,000 demand steps across all passes. For a larger calculation use [Pack Picker](https://tolu.ringback-cloud.workers.dev/packs/). The browser uses the [same solver](../public/lib/optimizer.js) locally.
- The [MCP handler](../src/mcp.js) has no external service calls, shopping history or access to a Sarvam key. Send only the numerical details and units. Your conversation is handled by the agent platform and is subject to its own retention policy. Web hosting can process network metadata for rate limiting.

## Verify with independent clients

Run `node --test tests/mcp.test.mjs` from the repository root for the dependency-free tests. For an HTTP check, start the local Worker with `npm run dev`. In a second terminal, copy [verify.mjs](../integrations/cowork/verify.mjs) and [agent.mjs](../integrations/cowork/agent.mjs) into a new empty scratch directory. From that directory run the following commands with Node 22 or newer.

```sh
npm install --ignore-scripts --no-fund --no-audit @modelcontextprotocol/sdk@1.32.3 @modelcontextprotocol/client@2.6.0 @sarvam/managed-agents@0.2.0
node verify.mjs http://127.0.0.1:8787/mcp
node agent.mjs
```

The two clients exercise [the 2025 handshake](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) and [2026 discovery](https://modelcontextprotocol.io/specification/2026-07-28/server/discover) over [Streamable HTTP](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http). Both must independently confirm the ₹400 and ₹390 cases. The agent preview validates the SDK configuration offline. To check the deployed endpoint, replace the local URL with `https://tolu.ringback-cloud.workers.dev/mcp`.

## Optional Managed Agents deployment

The verified Cowork run above used the web app. Our separate Managed Agents API attempt returned HTTP 403. The optional SDK example below requires separate account access. It creates or updates a hosted agent named `tolu-pack-picker` and registers a public, unauthenticated Tolu connector. Use your own server environment with `SARVAM_API_KEY` configured only there. Check the endpoint and name before deploying. A live sample creates a session and uses Sarvam credits.

- `node agent.mjs --apply` applies the [Sarvam 105B agent definition](../integrations/cowork/agent.mjs) with strict drift checking. It requires a ready connector. Check review status in Sarvam if registration is pending, and rerun after approval.
- `node agent.mjs --apply --sample` also sends the synthetic flour case once. The verifier expects a matching tool call, a tool output containing 397, and a reply with 397 and 3. Inspect the pack counts in the reply as well.
- The setup uses the [official Managed Agents SDK](https://docs.sarvam.ai/managed-agents/sdks/typescript), [versioned deployments](https://docs.sarvam.ai/managed-agents/features/versions-and-deploy) and [streamed tool events](https://docs.sarvam.ai/managed-agents/features/streaming-and-events). Never paste a Sarvam key into the connector or a conversation.

