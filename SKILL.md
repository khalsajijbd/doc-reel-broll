---
name: doc-reel-broll
description: Two reel modes with Remotion. (1) A-roll to documentary reel: turns a vertical talking-head A-roll (usually Hindi/Hinglish) into a doc-style reel with generated B-roll, a Claude-app mockup, one-line Inter SemiBold Hinglish captions and no music. (2) Product reel: a voiceover-led launch/promo reel that shows real product screens (live sites, phone apps) tilted in 3D, with an optional ElevenLabs voiceover, auto-retimed scenes, and a hand-off pack for other tools. Use when the user has an A-roll and wants B-roll/captions/doc style, OR wants a software/product/service promo reel from screenshots, or a zip to rebuild a reel in another tool.
---

# doc-reel-broll

Two modes. Pick one first:
- **A-roll mode** (talking head clip in, doc-style reel out): everything below up to "Product reel mode".
- **Product reel mode** (no A-roll; screens + voiceover in, promo reel out): jump to "Product reel mode" at the end.

## A-roll mode

Input: one vertical talking-head video (normally 1080x1920, 24 fps, Hindi/Hinglish).
Output: `out/final.mp4`, the same voice, edited with generated B-roll, a Claude-app mockup, a CTA, and captions.

This skill was rebuilt from the author's written style rules. The Remotion template in `assets/template/` is a faithful implementation of those rules, not a copy of any earlier private version.

## Style rules (non-negotiable)

**Captions**
- Inter SemiBold (600), medium size (~60 px on 1080x1920).
- ONE line only, max 4–5 words. No box, border, outline, or animation.
- White with a soft shadow. On light/beige screens use dark text `#26241F` (the template does this automatically on Claude-mockup screens).
- Hinglish in Roman script. **Every word checked against the voiceover.** Whisper returns Devanagari or mishears Hinglish, so never ship its text unchecked.
- Each caption runs until the next one starts, so there are no empty gaps.
- Keep captions away from important B-roll. On 50/50 or card-above-head shots, move them with `"pos": "mid" | "top"` to where nothing important sits.

**Audio**: no music, no SFX unless the user asks. Only the A-roll voice.

**Visuals**
- No stock or found clips. Generate every visual yourself.
- Simple, clean, muted look. White chips with soft shadows, rounded 30 px cards with a 5 px white border. No flashy transitions, no circles, no arrows.
- On-screen UI shows real content. "Paste your script" means the actual script text is in the box, never a placeholder.
- Let key B-roll breathe. When the voiceover describes a sequence (scenes → voiceover → video ready), keep it on ONE screen and add each step below the previous one. The scene grid shows every scene fully before anything replaces it. Change screens only when the line changes topic.
- The CTA ends with a `Comment "<KEYWORD>"` chip and a matching caption.

## Workflow

Work in a project folder created from the template (step 0). All scripts are plain Node, no extra dependencies.

### 0. Set up the project
```
copy the folder  assets/template/  to  <project>/
cd <project>; npm install
mkdir public, public/broll, work, out
```
Put the A-roll at `public/aroll.mp4`.

### 1. Understand the A-roll
```
node <skill>/scripts/prep.mjs public/aroll.mp4 work
```
Gives duration, fps, size (`work/info.json`) and extracts `work/aroll.wav` (16 kHz mono). Put those numbers into `plan.json` (`fps`, `width`, `height`, `duration`).

### 2. Transcribe with word timings
Preferred: whisper.cpp.
```
whisper-cli -m models/ggml-medium.bin -f work/aroll.wav -l hi -ml 1 -oj -of work/words
```
`-ml 1` gives one word per segment, which `chunk_captions.mjs` needs. If whisper.cpp is not installed, install it from its GitHub releases (ggml-org/whisper.cpp) and download a `ggml-medium` or `large-v3` model, or use any other transcriber that outputs word-level timestamps (`[{word,start,end}]` also works). Hindi audio comes back in Devanagari; that is expected (step 5 fixes it).

Also LISTEN/READ the result in full. You need the real meaning of every line to plan visuals, and later to verify captions.

### 3. Write the beat sheet
Before generating anything, write a short beat list: for each stretch of the voiceover, what is on screen.
- Decide where B-roll helps. Long stretches of pure A-roll are fine; the head is the anchor.
- Mark sequences (scenes → voiceover → video ready) that must stay on one Claude screen, and topic changes where the screen can change.
- Pick a B-roll layout per beat: `full`, `card-top` (card above the head, A-roll below), or `split` (50/50).
- Pick the CTA keyword (from the A-roll if the speaker says one, else ask).

Show the beat sheet to the user and get a yes before spending generation credits.

### 4. Generate the B-roll (images → short clips)
- Images: generate in the Magnific style (muted, documentary, natural light, 9:16, no text or logos in frame). Keep one consistent look across the reel.
- Animate each image into a ~5 s clip with Seedance at **480p** (cheap, and the muted look hides it). Put the clip length in `clipSeconds` so the template can loop it if the beat is longer.
- Use whichever Magnific/Seedance access the user has (API key, or an MCP connector such as Pollo/ImagineArt/OpenArt that exposes Seedance). **Estimate the cost and get approval before any paid generation.** Never retry a generation call blindly; each retry is charged again.
- Save into `public/broll/01.mp4`, `public/broll/01.png`, … The scene-grid thumbnails can be the source stills.
- Never use stock footage or found clips.

### 5. Captions
```
node <skill>/scripts/chunk_captions.mjs work/words.json work/captions.json
```
This groups words into chunks of ≤5 words. Then rewrite each chunk in **Roman Hinglish** by hand and check every word against the audio/transcript. Copy the final list into `plan.json` → `captions` (only `start` is needed; each caption ends when the next begins).

### 6. Build `plan.json`
Start from `assets/template/plan.example.json`. Scene types:

| type | fields | notes |
|---|---|---|
| `broll` | `start,end,src,layout,clipSeconds` | `src` is an image or video in `public/` |
| `claude` | `start,end,steps[]` | Claude-app mockup. Steps stack top-to-bottom |
| `cta` | `start,end,keyword` or `text` | white chip: Comment “KEYWORD”, or custom `text` (e.g. a URL) when the speaker names no keyword |

Claude steps: `script` (`text`: the REAL script), `grid` (`scenes:[{src,label}]`, `cols`, `aspect`), `voiceover` (`label`,`text`; waveform fills until the next step), `video` (`label`, optional `src` preview). `at` is absolute seconds on the A-roll timeline.

Keep at most 3–4 steps per Claude screen (the stack must fit above the caption zone). Split into a new `claude` scene when the topic changes.

### 7. Validate, preview, render
```
node <skill>/scripts/validate_plan.mjs plan.json public     # fix every ERROR
npx remotion still src/index.ts YTDoc out/frame.png --props=plan.json --frame=120
npm run render                                               # -> out/final.mp4
```
Check stills at several moments (each B-roll layout, each Claude step, the CTA) before the full render. Look for: caption overlapping important content, text overflow, scene grid cut off, placeholder text.

### 8. Final QA checklist
- [ ] Only the A-roll voice is audible (no music/SFX).
- [ ] Every caption: one line, ≤5 words, Roman Hinglish, matches what is said.
- [ ] No empty caption gaps; captions clear of important B-roll.
- [ ] All visuals generated, none stock.
- [ ] Claude screens show real script text; sequences stay on one screen.
- [ ] Key B-roll lasts ≥ ~1.5 s; no flashy transitions, circles or arrows.
- [ ] Ends with the CTA chip and a matching caption.
- [ ] Output is 1080x1920 H.264 at the A-roll's fps.

## Product reel mode

For a promo reel of real products (a studio showing what it built, a SaaS launch, a service menu). Hook line on top the whole time, then: problem, one system, process, N product screens tilted in 3D, plain facts, CTA. Copy, products, brand colours and voiceover all live in one `plan.json`; scene timing is generated from the voiceover.

### P0. Set up
```
copy assets/template-product-reel/ to <project>/ ; cd <project> ; npm install
mkdir public/shots public/audio out
```
`plan.json` ships with placeholder content. Rewrite every field (hook, problem, system, process, builds, facts, cta, brand, voiceover). Delete a scene key to drop that scene. Brand: `sans` is `HankenGrotesk|Inter|DMSans`, `mono` is `GeistMono|JetBrainsMono`, colours are 6-digit hex.

**Claims rule:** only put claims in `plan.json` that the user's own site or docs already state (prices, timelines, guarantees). Never invent numbers, client counts, ratings or "AI-powered".

### P1. Collect screens
Write `screens.json` (see the header of `scripts/collect_screens.mjs`), then:
```
npm i puppeteer-core     # already a devDependency of the template
node <skill>/scripts/collect_screens.mjs screens.json public/shots
```
- Live sites: headless Chrome through puppeteer (the Chrome CLI `--screenshot` flag hangs on many pages). Cookie banners are dismissed by button text. Use `clip` to crop to the hero.
- Phone apps: `adb` launches each app and screenshots it, status and nav bars cropped. It never taps, and refuses during a call.
- **Look at every image.** Drop anything that shows real customer names, phone numbers or bookings (admin apps do). If an app is empty (no demo data), use its design mockups or HTML design files instead and say so in `plan.caveats`.
- Screens that do not exist yet: ask the user for design art, or build simple HTML screens and capture them the same way. Do not draw fake UI.
- Per product use `screen` (desktop, 16:10) and optionally `mobile`, or `phones` (up to 3).

### P2. Voiceover (optional, costs credits)
```
ELEVENLABS_API_KEY=... VOICE_ID=... node <skill>/scripts/voiceover.mjs plan.json        # prints the quote, spends nothing
```
Show the user the characters, the worst case and the balance, and get a yes. Only then add `--yes`. It speaks one line at a time (long blocks drift into the wrong language), checks each take with speech-to-text (`forbid` words, `must` regexes), trims silence, and writes `public/audio/L<n>.wav` + `lines.json`. Redo only changed lines with `--only=3,5`. Keys live in env or an untracked file, never in `plan.json` or git. Let the user pick the voice (preview URLs from the ElevenLabs voice library are free); a flat, slow voice is the most common complaint, so offer an energetic ad voice. Hindi/Punjabi/Hinglish scripts: write the spoken line in native script, keep on-screen text in Roman.

### P3. Retime, preview, render
```
node <skill>/scripts/retime.mjs plan.json      # scene lengths + voiceover start frames -> src/timing.json
npx tsc --noEmit
npx remotion still src/index.ts ProductReel out/frame.png --frame=300
npm run render                                  # out/reel.mp4
```
Re-run `retime` after any voiceover change. Check stills of each scene (and one steady frame per product, not a mid-slide frame) before the full render. A voiceover that is longer than its scene stretches the scene; the 3D scene uses 1.4 s per product by default.

### P4. Hand-off pack (optional)
```
node <skill>/scripts/make_handoff_pack.mjs plan.json --ref=out/reel.mp4 --out=handoff-pack
```
Writes `BRIEF.md` (timeline, products table, voiceover text, brand, rules), copies the screens and voiceover, adds the reference reel, and zips it. Tell the user that other tools tend to redraw UI: the brief says to use screens as given.

### Product reel QA
- [ ] Every claim is stated on the user's own site/docs.
- [ ] No real customer data in any screen; design-art screens are flagged in `plan.caveats`.
- [ ] Voiceover quote approved before `--yes`; takes verified, not only transcribed.
- [ ] Stills checked per scene; content stays within 14-65% of the height (Reels UI).
- [ ] No music. Final file is 1080x1920 H.264.

## Files
- `assets/template/`: Remotion project (`src/YTDoc.tsx`, `src/index.ts`, `plan.example.json`, `package.json`).
- `scripts/prep.mjs`: ffprobe + audio extraction.
- `scripts/chunk_captions.mjs`: word timings → caption chunks.
- `scripts/validate_plan.mjs`: lints `plan.json` against the style rules.
- `assets/template-product-reel/`: product reel Remotion project (`src/ProductReel.tsx`, `plan.json`, `src/timing.json`).
- `scripts/collect_screens.mjs`: live-site and Android screenshots.
- `scripts/voiceover.mjs`: ElevenLabs per-line voiceover with a quote gate and verification.
- `scripts/retime.mjs`: scene timing from the voiceover.
- `scripts/make_handoff_pack.mjs`: BRIEF.md + assets zip for other tools.
