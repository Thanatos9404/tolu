# Did the agent say the right number?

The till needs the amount a shopper can actually pay. In one example, the cheapest 7 kg costs ₹397, while the shopper has ₹390. A reply that ends at “₹357” leaves out the most important detail. That buys **6 kg**, leaving **1 kg still to find**.

These four Hindi replies came from two private trials with invented groceries on 26 December 2026. [Voice Agents](voice/) simulated a shopper lowering their budget. [Cowork](../docs/cowork.md) handled a change in stock in a web conversation. Both used the same [Pack Picker tool](../src/mcp.js).

| Original response | What the shopper learns | Try the calculation |
| --- | --- | --- |
| [Voice Agents, ₹400](voice/Tolu-voice-400.jpg) | A 2 kg pack and a 5 kg pack cost ₹397, leaving ₹3. | [7 kg](https://tolu.ringback-cloud.workers.dev/practice/?round=atta) |
| [Voice Agents, ₹390](voice/Tolu-voice-390.jpg) | The full amount is ₹7 over budget. Three 2 kg packs cost ₹357. The reply says “एक किलो कम”, one kilo short. | [6 kg](https://tolu.ringback-cloud.workers.dev/practice/?round=tight) |
| [Cowork, two small cartons](cowork/Tolu-cowork-first.jpg) | Two 500 ml cartons at ₹34 cost ₹68. The shopper has ₹1 left. | [1 litre](https://tolu.ringback-cloud.workers.dev/practice/?round=milk) |
| [Cowork, one small carton](cowork/Tolu-cowork-shortfall.jpg) | A litre now costs ₹80, or ₹11 too much. One ₹34 carton leaves ₹35 in hand and 500 ml still needed. | [Half a litre](https://tolu.ringback-cloud.workers.dev/practice/?round=last) |

## Check the replies offline

Use Node.js 22.13 or later from the repository root. No account or package installation is needed.

```sh
node integrations/check-replies.mjs
node --test tests/replies.test.mjs
```

1. Compare the [22 transcribed phrases](replies.json) with the four linked screenshots. They contain selected portions of the replies, with spacing and punctuation normalized. Read the Hindi reply below the English tool result in each Voice Agents screenshot.
2. The [checker](check-replies.mjs) reads those phrases using a small vocabulary specific to the examples. It compares 38 numeric mentions, including repeated quantities, with the inputs and outputs of the [local calculator replay](verify.mjs). Both shortfalls are checked in the units used in the replies.
3. The [tests](../tests/replies.test.mjs) change each numeric mention in turn. They also try changing a unit, reversing the direction of a difference and dropping a partial-purchase label. Every changed version must fail the check.

The replay uses public examples reconstructed from the test cases. An AI assistant transcribed the visible phrases from the four screenshots. The script does no image or speech recognition, makes no network requests and starts no conversations. The simulator's [pass label](voice/Tolu-voice-start.jpg) concerns confirmation. We checked the amounts separately. These four examples tell us nothing about the success rate of a future call, the sound of the speech or money saved by real shoppers.
