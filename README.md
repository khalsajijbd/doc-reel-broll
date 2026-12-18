# doc-reel-broll

A [Claude Code](https://claude.com/claude-code) skill that turns a vertical talking-head **A-roll** (Hindi / Hinglish) into a clean, documentary-style reel:

- generates its own **B-roll** (image → short clip, no stock footage)
- builds a **Claude-app screen-record mockup** (pasted script, scene grid, voiceover panel, "video ready")
- adds **one-line Inter SemiBold Hinglish captions**, no music
- renders everything with **Remotion** (1080x1920, H.264)

Look: muted and simple. White chips with soft shadows, rounded 30 px cards with a 5 px white border, no flashy transitions.

## Install

Copy this folder to your Claude Code skills directory:

```
~/.claude/skills/doc-reel-broll        (macOS / Linux)
%USERPROFILE%\.claude\skills\doc-reel-broll   (Windows)
```

```bash
git clone https://github.com/khalsajijbd/doc-reel-broll ~/.claude/skills/doc-reel-broll
```

Then ask Claude: *"Make a doc-style reel from this A-roll: aroll.mp4"*.

## Product reel mode

A second template, `assets/template-product-reel/`, for promo reels of real products: a hook line, problem, one system, N product screens tilted in 3D, plain facts and a CTA. Everything comes from one `plan.json`.

```bash
cd assets/template-product-reel && npm install
node ../../scripts/collect_screens.mjs screens.json public/shots     # live sites + adb phone screens
node ../../scripts/voiceover.mjs plan.json                           # prints a credit quote, spends nothing
node ../../scripts/voiceover.mjs plan.json --yes                     # after you approve the quote
node ../../scripts/retime.mjs plan.json                              # scene timing from the voiceover
npm run render                                                       # out/reel.mp4
node ../../scripts/make_handoff_pack.mjs plan.json --out=handoff-pack  # BRIEF.md + assets zip
```

Voiceover needs `ELEVENLABS_API_KEY` and a voice id in the environment (never in the plan or git).

## Requirements

- Node 18+ and `ffmpeg` / `ffprobe` on PATH
- [whisper.cpp](https://github.com/ggml-org/whisper.cpp) (or any word-level transcriber) for timings
- An image + video generation route for B-roll (Magnific + Seedance, or any connector that offers them). Generation costs credits; the skill asks for approval first.

## What is inside

| path | purpose |
|---|---|
| `SKILL.md` | style rules + step-by-step workflow Claude follows |
| `assets/template/` | Remotion project: `src/YTDoc.tsx`, `src/index.ts`, `plan.example.json` |
| `scripts/prep.mjs` | ffprobe + 16 kHz audio extraction |
| `scripts/chunk_captions.mjs` | word timings → ≤5-word caption chunks |
| `scripts/validate_plan.mjs` | lints `plan.json` against the style rules |
| `assets/template-product-reel/` | product reel template (3D screens, voiceover-timed) |
| `scripts/collect_screens.mjs` | screenshots of live sites and Android apps |
| `scripts/voiceover.mjs` | ElevenLabs per-line voiceover, quote gate, take verification |
| `scripts/retime.mjs` | scene timing from voiceover durations |
| `scripts/make_handoff_pack.mjs` | BRIEF.md + screens + audio zip |

## How the template works

Everything is driven by one `plan.json` (times in seconds on the A-roll timeline):

```json
{
  "fps": 24, "width": 1080, "height": 1920, "duration": 30, "aroll": "aroll.mp4",
  "captions": [{"text": "Ek script likhi aur", "start": 0}],
  "scenes": [
    {"type": "broll", "start": 3, "end": 7, "src": "broll/01.mp4", "layout": "card-top"},
    {"type": "cta", "start": 25, "end": 30, "keyword": "REEL"}
  ]
}
```

See `assets/template/plan.example.json` for the Claude-mockup scene with `script`, `grid`, `voiceover` and `video` steps.

```bash
cd assets/template && npm install
node ../../scripts/validate_plan.mjs plan.json public
npm run render        # -> out/final.mp4
```

## Notes

This is a from-scratch implementation of a written set of style rules. Captions are Hinglish in Roman script and must be proof-read against the audio. Speech-to-text output for Hindi is not reliable enough to ship unchecked.

## License

MIT
