#!/usr/bin/env node
// Speaks plan.voiceover.lines one line at a time with ElevenLabs, keeps a take only if speech-to-text hears
// the right language (no `forbid` words) and every `must` regex, trims silence, writes
// public/audio/L<n>.wav + lines.json (durations in seconds). No dependencies (Node 18+, ffmpeg on PATH).
//
//   node voiceover.mjs plan.json            # prints the quote and exits (spends nothing)
//   node voiceover.mjs plan.json --yes      # generates; --only=1,4 redoes those lines; --out=dir
//
// Needs ELEVENLABS_API_KEY and a voice id (plan.voiceover.voiceId or VOICE_ID). The quote is a hard gate:
// show the user the characters + worst case + balance and get a yes BEFORE running with --yes.
import {spawnSync} from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const planPath = args.find((a) => !a.startsWith("--")) ?? "plan.json";
const yes = args.includes("--yes");
const only = args.find((a) => a.startsWith("--only="))?.slice(7).split(",").map(Number);
const outDir = args.find((a) => a.startsWith("--out="))?.slice(6) ?? "public/audio";
const plan = JSON.parse(fs.readFileSync(planPath, "utf8"));
const vo = plan.voiceover;
if (!vo?.lines?.length) throw new Error("plan.voiceover.lines is empty");

const key = process.env.ELEVENLABS_API_KEY;
const voiceId = process.env.VOICE_ID || vo.voiceId;
const lang = vo.language ?? "en";
const model = vo.model ?? "eleven_v3";
const tag = vo.tag ?? "";
const TRIES = vo.tries ?? 3;
const STT_LANG = {hi: "hin", pa: "pan", en: "eng", ur: "urd", bn: "ben", ta: "tam", te: "tel", mr: "mar", gu: "guj"}[lang] ?? lang;
const API = "https://api.elevenlabs.io/v1";

const chars = vo.lines.reduce((a, l, i) => a + (!only || only.includes(i + 1) ? l.say.length + (tag ? tag.length + 1 : 0) : 0), 0);
let balance = "unknown (set ELEVENLABS_API_KEY to read it)";
if (key) {
  const r = await fetch(`${API}/user/subscription`, {headers: {"xi-api-key": key}});
  if (r.ok) {
    const s = await r.json();
    balance = `${s.character_limit - s.character_count} characters left (${s.character_count}/${s.character_limit} used)`;
  }
}
console.log(`lines: ${only ?? "all"} | characters per pass: ${chars} | worst case with ${TRIES} tries each: ${chars * TRIES} | balance: ${balance}`);
if (!yes) {
  console.log("Nothing spent. Show this quote to the user; run again with --yes after their yes.");
  process.exit(0);
}
if (!key || !voiceId) throw new Error("ELEVENLABS_API_KEY and a voice id (plan.voiceover.voiceId or VOICE_ID) are required");

const ffmpeg = (a) => {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...a], {encoding: "utf8"});
  if (r.status !== 0) throw new Error(r.stderr);
};
const duration = (f) => {
  const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], {encoding: "utf8"});
  return Number(Number(r.stdout.trim()).toFixed(3));
};
const speak = async (text, mp3) => {
  const r = await fetch(`${API}/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: {"xi-api-key": key, "content-type": "application/json"},
    body: JSON.stringify({text, model_id: model, language_code: lang}),
  });
  if (!r.ok) throw new Error(`TTS ${r.status}: ${(await r.text()).slice(0, 200)}`);
  fs.writeFileSync(mp3, Buffer.from(await r.arrayBuffer()));
};
const transcribe = async (mp3) => {
  const form = new FormData();
  form.append("model_id", "scribe_v1");
  form.append("language_code", STT_LANG);
  form.append("file", new Blob([fs.readFileSync(mp3)], {type: "audio/mpeg"}), path.basename(mp3));
  const r = await fetch(`${API}/speech-to-text`, {method: "POST", headers: {"xi-api-key": key}, body: form});
  if (!r.ok) throw new Error(`STT ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return (await r.json()).text ?? "";
};

fs.mkdirSync(outDir, {recursive: true});
const forbid = (vo.forbid ?? []).map((w) => w.toLowerCase());
for (const [i, line] of vo.lines.entries()) {
  const n = i + 1;
  if (only && !only.includes(n)) continue;
  let kept = false;
  for (let k = 1; k <= TRIES && !kept; k++) {
    const mp3 = path.join(outDir, `L${n}-${k}.mp3`);
    await speak(tag ? `${tag} ${line.say}` : line.say, mp3);
    const text = await transcribe(mp3);
    const words = text.replace(/[।,?!.]/g, " ").toLowerCase().split(/\s+/);
    const bad = words.filter((w) => forbid.includes(w));
    const missing = (line.must ?? []).filter((m) => !new RegExp(m, "i").test(text));
    console.log(`L${n} try ${k}: forbidden ${bad.length}, missing [${missing.join(" ; ")}] | ${text}`);
    if (!bad.length && !missing.length) {
      ffmpeg(["-i", mp3, "-af", "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse", "-ar", "44100", "-ac", "1", path.join(outDir, `L${n}.wav`)]);
      kept = true;
    }
  }
  if (!kept) {
    console.error(`L${n} failed all ${TRIES} tries; stopping (earlier lines are kept).`);
    process.exit(1);
  }
}
const lj = path.join(outDir, "lines.json");
const old = fs.existsSync(lj) ? JSON.parse(fs.readFileSync(lj, "utf8")) : [];
const durs = vo.lines.map((_, i) => {
  const f = path.join(outDir, `L${i + 1}.wav`);
  return fs.existsSync(f) ? duration(f) : old[i] ?? null;
});
fs.writeFileSync(lj, JSON.stringify(durs, null, 1));
console.log("durations (s):", durs.join(", "), "\nnext: node retime.mjs plan.json");
