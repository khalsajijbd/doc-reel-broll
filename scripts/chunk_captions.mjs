#!/usr/bin/env node
// Turn word timings into caption chunks (max 4-5 words, one line each).
// usage: node chunk_captions.mjs <words.json> [out=work/captions.json] [--max 5]
//
// Accepted inputs
//   1. [{ "word": "kya", "start": 0.12, "end": 0.40 }, ...]   (seconds; "text" also accepted for "word")
//   2. whisper.cpp JSON from:  whisper-cli -m <model> -f aroll.wav -l hi -ml 1 -oj
//      ({ transcription: [{ offsets: {from, to} (ms), text }] })
//
// Output is a DRAFT. Whisper returns Devanagari for Hindi; captions must be Hinglish in Roman
// script and every word must be checked against the voiceover. Rewrite "text" by hand
// (the "words" field is kept so you can compare), then copy the result into plan.json.
import fs from "node:fs";

const args = process.argv.slice(2);
const maxIdx = args.indexOf("--max");
const MAX_WORDS = maxIdx >= 0 ? Number(args.splice(maxIdx, 2)[1]) : 5;
const [input, out = "work/captions.json"] = args;
if (!input) {
  console.error("usage: node chunk_captions.mjs <words.json> [out] [--max 5]");
  process.exit(1);
}

const raw = JSON.parse(fs.readFileSync(input, "utf8"));
let words = [];
if (Array.isArray(raw)) {
  words = raw.map((w) => ({word: String(w.word ?? w.text).trim(), start: Number(w.start), end: Number(w.end)}));
} else if (raw.transcription) {
  for (const seg of raw.transcription) {
    const text = seg.text ?? "";
    if (!text.trim() || /^\s*\[.*\]\s*$/.test(text)) continue; // [_BEG_], [MUSIC] ...
    const piece = {word: text.trim(), start: seg.offsets.from / 1000, end: seg.offsets.to / 1000};
    const prev = words[words.length - 1];
    if (prev && !/^\s/.test(text)) {
      // sub-word fragment: glue to the previous word
      prev.word += piece.word;
      prev.end = piece.end;
    } else words.push(piece);
  }
} else {
  throw new Error("unrecognised words.json format");
}
words = words.filter((w) => w.word && Number.isFinite(w.start));

const PAUSE = 0.4; // seconds of silence that forces a new caption
const MAX_CHARS = 30; // keeps a line comfortably inside 1080px at 60px
const caps = [];
let cur = [];
const flush = () => {
  if (!cur.length) return;
  caps.push({text: cur.map((w) => w.word).join(" "), start: Number(cur[0].start.toFixed(2)), words: cur.map((w) => w.word)});
  cur = [];
};
for (let i = 0; i < words.length; i++) {
  const w = words[i];
  const prev = cur[cur.length - 1];
  const chars = cur.reduce((n, x) => n + x.word.length + 1, 0) + w.word.length;
  if (prev && (w.start - prev.end > PAUSE || cur.length >= MAX_WORDS || chars > MAX_CHARS)) flush();
  cur.push(w);
  if (/[.?!।,]$/.test(w.word) && cur.length >= 2) flush();
}
flush();

fs.mkdirSync(out.replace(/[\\/][^\\/]*$/, "") || ".", {recursive: true});
fs.writeFileSync(out, JSON.stringify(caps, null, 2));
fs.writeFileSync(out.replace(/\.json$/, ".txt"), caps.map((c) => `${c.start.toFixed(2).padStart(7)}  ${c.text}`).join("\n"));
console.log(`${caps.length} caption chunks -> ${out}`);
console.log("Next: rewrite each text in Roman Hinglish, verify against the audio, then paste into plan.json.");
