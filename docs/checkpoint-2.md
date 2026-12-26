# Which bag should I buy?

[Play the 15-second screen recording](https://tolu.ringback-cloud.workers.dev/assets/checkpoint-2.mp4) · [Watch the full trip](https://tolu.ringback-cloud.workers.dev/demo/) · [Try Pack Picker](https://tolu.ringback-cloud.workers.dev/packs/?new=1)

**₹400 for 7 kg of atta.** A 10 kg sack has the lowest price per kilo but costs ₹501.50. A 5 kg bag at ₹278 plus a 2 kg bag at ₹119 covers the full shopping list for **₹397**.

| Time | What happens |
| --- | --- |
| 0–2 s | The Hindi sample voice note ends with “कौन सा लूँ?” The shopper taps Transcribe. |
| 2–7 s | [Saaras](../src/sarvam.js) returns Hindi text through the [Worker](../src/worker.js). The shopper can fix any number. |
| 7–11 s | Read prices sends the checked transcript to Sarvam 105B. The draft shows the budget, target and three offers for review. |
| 11–15 s | The shopper accepts the numbers. The [local calculator](../public/lib/optimizer.js) picks both bags and shows ₹3 left. |

The recording uses the app’s Hindi example, with real responses from the public deployment on 26 December 2026. The two requests to `/api/listen` and `/api/read` each returned HTTP 200. The recording preserves the full waits. It starts 22.2 seconds into the longer take. Cursor highlighting, English captions, framing and music were added for clarity. The grocery prices are illustrative.

To reproduce, choose **Speak → Try a Hindi voice note → Transcribe**, review the text, then choose **Read prices → Use these numbers**. The live example uses a limited service allowance. The [same prices](https://tolu.ringback-cloud.workers.dev/packs/?demo=atta) can also be compared offline after the first successful load.
