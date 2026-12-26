# The Hindi film

[Watch in Hindi](https://tolu.ringback-cloud.workers.dev/assets/launch-hi.mp4) or use **Watch demo → हिन्दी** on [Tolu](https://tolu.ringback-cloud.workers.dev/). The original music runs under a Hindi dub from [Sarvam Content Studio](https://docs.sarvam.ai/creative/api/dubbing/overview). Switching languages preserves playback position.

The input is [our 36-second synthetic English narration](narration.wav). We sent the clean voice stem to the Dubbing API with a single [preset speaker](https://docs.sarvam.ai/creative/api/dubbing/how-to/choose-a-voice) and voice cloning disabled. The returned [captions](hi.srt) and audio were reviewed against the basket and receipt before mixing the audio with the music. The site serves the finished film, so visitors never need a key or a dubbing job.

## Check the workflow offline

Run these commands from the repository root with Python 3.10 or newer.

```sh
python integrations/studio/dub.py
python -m unittest discover -s integrations/studio
```

The first command checks the stem and displays the plan. The tests use simulated responses.

## Optional paid reproduction

With your own credits, install `requests` in an isolated environment and supply `SARVAM_API_KEY` only to the local process. Review the current rate before starting. `python integrations/studio/dub.py --start` requests one Hindi dub and can incur a charge. If a confirmed job is still processing, use `--resume` to check that job. Inspect the provider dashboard if creation or upload fails. Do not keep creating new jobs after an error.

The working state and downloads stay outside version control. A fresh model run can produce different phrasing and timing. Before reusing the output, listen for the pack sizes, ₹397, ₹516 and the ₹119 difference, check the caption times and mix in the music separately.
