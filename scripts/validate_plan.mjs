#!/usr/bin/env node
// Lint plan.json against the style rules before rendering.
// usage: node validate_plan.mjs <plan.json> [publicDir=public]
// Exit code 1 if there are errors (warnings do not fail).
import fs from "node:fs";
import path from "node:path";

const [, , planPath, publicDir = "public"] = process.argv;
if (!planPath) {
  console.error("usage: node validate_plan.mjs <plan.json> [publicDir]");
  process.exit(1);
}
const plan = JSON.parse(fs.readFileSync(planPath, "utf8"));
const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);

for (const k of ["fps", "width", "height", "duration", "aroll", "captions", "scenes"]) {
  if (plan[k] === undefined) err(`plan.${k} is missing`);
}
const exists = (rel) => fs.existsSync(path.join(publicDir, rel));
if (plan.aroll && !exists(plan.aroll)) err(`A-roll not found: ${publicDir}/${plan.aroll}`);

// ---- captions
const caps = plan.captions ?? [];
caps.forEach((c, i) => {
  const tag = `caption #${i + 1} "${c.text}"`;
  if (/\n/.test(c.text)) err(`${tag}: must be ONE line`);
  if (/[ऀ-ॿ]/.test(c.text)) err(`${tag}: Devanagari found; captions must be Roman-script Hinglish`);
  const n = c.text.trim().split(/\s+/).length;
  if (n > 5) err(`${tag}: ${n} words (max 5)`);
  if (c.text.length > 34) warn(`${tag}: ${c.text.length} characters may overflow 1080px at 60px`);
  if (i > 0 && c.start <= caps[i - 1].start) err(`${tag}: start must be after the previous caption`);
  const next = caps[i + 1]?.start ?? plan.duration;
  if (next - c.start > 4.5) warn(`${tag}: stays on screen ${(next - c.start).toFixed(1)}s (long silent stretch?)`);
});
if (caps.length && caps[0].start > 0.8) warn(`first caption starts at ${caps[0].start}s; the opening has no caption`);
if (caps.length && caps[caps.length - 1].start >= plan.duration) err("last caption starts after the video ends");

// ---- scenes
const scenes = plan.scenes ?? [];
const overlays = [];
scenes.forEach((s, i) => {
  const tag = `scene #${i + 1} (${s.type} ${s.start}-${s.end}s)`;
  if (!(s.end > s.start)) err(`${tag}: end must be greater than start`);
  if (s.end > plan.duration + 0.05) err(`${tag}: ends after the A-roll (${plan.duration}s)`);
  if (s.type !== "cta") overlays.push({...s, i});

  if (s.type === "broll") {
    if (!s.src) err(`${tag}: src missing`);
    else if (!exists(s.src)) err(`${tag}: file not found ${publicDir}/${s.src}`);
    if (s.end - s.start < 1.2) warn(`${tag}: shorter than 1.2s; let key B-roll breathe`);
  }
  if (s.type === "claude") {
    let last = s.start - 1e-6;
    for (const st of s.steps ?? []) {
      if (st.at < last) err(`${tag}: steps must be in time order`);
      if (st.at < s.start || st.at >= s.end) err(`${tag}: step "${st.kind}" at ${st.at}s is outside the scene`);
      last = st.at;
      if (st.kind === "script" && (!st.text || /lorem|your script here|paste (your )?script|placeholder|\.\.\.$/i.test(st.text)))
        err(`${tag}: script step must hold the REAL script text, not a placeholder`);
      if (st.kind === "grid") {
        if (!st.scenes?.length) err(`${tag}: grid has no scenes`);
        for (const g of st.scenes ?? []) if (!exists(g.src)) err(`${tag}: grid image not found ${publicDir}/${g.src}`);
      }
      if (st.kind === "video" && st.src && !exists(st.src)) err(`${tag}: video preview not found ${publicDir}/${st.src}`);
    }
    if ((s.steps ?? []).length > 4) warn(`${tag}: ${s.steps.length} steps; more than ~3-4 will not fit one screen`);
  }
  if (s.type === "cta") {
    if (s.text) { /* custom chip text (e.g. a URL): the speaker need not say it */ }
    else if (!s.keyword) err(`${tag}: keyword or text missing`);
    else if (!caps.some((c) => c.text.toUpperCase().includes(String(s.keyword).toUpperCase())))
      warn(`${tag}: no caption mentions "${s.keyword}"; the CTA needs a matching caption`);
  }
});
overlays.sort((a, b) => a.start - b.start);
for (let i = 1; i < overlays.length; i++) {
  if (overlays[i].start < overlays[i - 1].end - 1e-6)
    warn(`scenes #${overlays[i - 1].i + 1} and #${overlays[i].i + 1} overlap`);
}
if (scenes.length && scenes[scenes.length - 1].type !== "cta") warn("the reel should end with a CTA scene (Comment “<KEYWORD>”)");

for (const w of warnings) console.log("warn  " + w);
for (const e of errors) console.log("ERROR " + e);
console.log(`${errors.length} error(s), ${warnings.length} warning(s)`);
process.exit(errors.length ? 1 : 0);
