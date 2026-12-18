#!/usr/bin/env node
// Writes src/timing.json for the product-reel template: scene starts/lengths and voiceover start frames.
// Scenes never shorter than their defaults; they grow to fit the voiceover lines assigned to them.
// usage: node retime.mjs plan.json [audioDir=public/audio] [out=src/timing.json]
import fs from "node:fs";
import path from "node:path";

const [, , planPath = "plan.json", audioDir = "public/audio", out = "src/timing.json"] = process.argv;
const plan = JSON.parse(fs.readFileSync(planPath, "utf8"));
const fps = plan.fps ?? 30;
const ORDER = ["problem", "system", "process", "builds", "facts", "cta"];
const PER_BUILD = 42; // 1.4 s per product screen
const DEFAULT = {problem: 120, system: 150, process: 120, facts: 150, cta: 120};
const LEAD = 0.3; // s before the first line of a scene
const GAP = 0.2; // s between lines in one scene
const TAIL = 0.5; // s after the last line

const lines = plan.voiceover?.lines ?? [];
const lj = path.join(audioDir, "lines.json");
const durs = fs.existsSync(lj) ? JSON.parse(fs.readFileSync(lj, "utf8")) : [];
if (lines.length && !durs.length) console.warn(`note: ${lj} not found, voiceover lines are not placed (silent reel)`);
for (const l of lines) if (!ORDER.includes(l.scene) || !plan[l.scene]) console.error(`ERROR: voiceover line for scene "${l.scene}" but the plan has no such scene: ${l.say}`);

const scenes = {};
const vo = [];
let cursor = 0;
for (const name of ORDER) {
  if (!plan[name]) continue;
  const n = name === "builds" ? plan.builds.length : 0;
  let dur = name === "builds" ? n * PER_BUILD : DEFAULT[name];
  const mine = lines.map((l, i) => ({...l, i})).filter((l) => l.scene === name && durs[l.i]);
  let t = 0;
  mine.forEach((l, k) => {
    t += k === 0 ? (l.offset ?? LEAD) : GAP;
    vo.push({from: cursor + Math.round(t * fps), file: `audio/L${l.i + 1}.wav`, line: l.i + 1});
    t += durs[l.i];
  });
  if (mine.length) dur = Math.max(dur, Math.ceil((t + TAIL) * fps));
  let per;
  if (name === "builds") {
    per = Math.ceil(dur / n);
    dur = per * n;
  }
  scenes[name] = {from: cursor, dur, ...(per ? {per} : {})};
  cursor += dur;
}
fs.mkdirSync(path.dirname(out), {recursive: true});
fs.writeFileSync(out, JSON.stringify({fps, total: cursor, scenes, vo}, null, 2));
console.log(`${out}: ${(cursor / fps).toFixed(1)} s, scenes ${Object.entries(scenes).map(([k, v]) => `${k} ${(v.dur / fps).toFixed(1)}s`).join(", ")}, ${vo.length} voiceover lines placed`);
