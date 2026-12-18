#!/usr/bin/env node
// Builds a hand-off pack (BRIEF.md + screens + voiceover + optional reference video, zipped) from a
// product-reel plan, so the reel can be rebuilt in another tool (Gemini, Veo, CapCut...). No dependencies.
//
//   node make_handoff_pack.mjs plan.json [--shots=public/shots] [--audio=public/audio] [--ref=out/reel.mp4] [--out=handoff-pack]
//
// Optional plan fields used here: plan.rules (string[]: claims allowed / things never to show), plan.caveats (string[]).
import {spawnSync} from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const planPath = args.find((a) => !a.startsWith("--")) ?? "plan.json";
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const shots = opt("shots", "public/shots");
const audio = opt("audio", "public/audio");
const ref = opt("ref", "");
const out = opt("out", "handoff-pack");
const plan = JSON.parse(fs.readFileSync(planPath, "utf8"));
const timingPath = path.join(path.dirname(planPath), "src/timing.json");
const timing = fs.existsSync(timingPath) ? JSON.parse(fs.readFileSync(timingPath, "utf8")) : null;
const fps = plan.fps ?? 30;
const sec = (f) => (f / fps).toFixed(1);

fs.rmSync(out, {recursive: true, force: true});
fs.mkdirSync(path.join(out, "screens"), {recursive: true});
fs.mkdirSync(path.join(out, "voiceover"), {recursive: true});

// screens, numbered by product
const rows = [];
(plan.builds ?? []).forEach((b, i) => {
  const n = String(i + 1).padStart(2, "0");
  const slug = b.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const copy = (src, kind) => {
    const from = path.join(shots, path.basename(src));
    if (!fs.existsSync(from)) return console.warn(`missing screen: ${from}`);
    const to = `${n}-${slug}-${kind}${path.extname(src)}`;
    fs.copyFileSync(from, path.join(out, "screens", to));
    return to;
  };
  rows.push(`| ${n} | ${b.name} | ${b.tag} | ${b.screen ? copy(b.screen, "desktop") : "none"} | ${[b.mobile && copy(b.mobile, "phone"), ...(b.phones ?? []).map((p, k) => copy(p, `phone${k + 1}`))].filter(Boolean).join(", ") || "none"} |`);
});

// voiceover
const lines = plan.voiceover?.lines ?? [];
lines.forEach((_, i) => {
  const f = path.join(audio, `L${i + 1}.wav`);
  if (fs.existsSync(f)) fs.copyFileSync(f, path.join(out, "voiceover", `line${i + 1}.wav`));
});
if (ref && fs.existsSync(ref)) fs.copyFileSync(ref, path.join(out, `REFERENCE-${path.basename(ref)}`));

const B = plan.brand;
const sceneRows = [];
const S = timing?.scenes ?? {};
const text = {
  problem: () => `Tilted tiles ${(plan.problem?.items ?? []).map((x) => `"${x.label}"`).join(", ")}, then big text "${plan.problem?.title}"`,
  system: () => `One dashboard card, label "${plan.system?.badge}", tiles ${(plan.system?.tiles ?? []).join("/")}, big text "${plan.system?.title}"`,
  process: () => `Big text "${plan.process?.title}", tag chips ${(plan.process?.tags ?? []).join(", ")}`,
  builds: () => `${(plan.builds ?? []).length} products, one at a time: tag top-left, counter top-right, name big, screenshots tilted in 3D (rotateY about -17 deg, rotateX 7 deg, slight float). Each exits left as the next enters`,
  facts: () => `Title "${plan.facts?.title}", four hairline tiles: ${(plan.facts?.tiles ?? []).map((t) => `"${t.v} / ${t.l}"`).join("; ")}`,
  cta: () => `Background turns solid ink. "${plan.cta?.title}", "${plan.cta?.sub ?? ""}", chip "${plan.cta?.chipLabel} ${plan.cta?.phone}", "${plan.cta?.site}", "${plan.cta?.footer ?? ""}"`,
};
for (const name of ["problem", "system", "process", "builds", "facts", "cta"]) {
  if (!plan[name]) continue;
  const s = S[name];
  const vo = (timing?.vo ?? []).filter((v) => lines[v.line - 1]?.scene === name).map((v) => `line${v.line} (starts ${sec(v.from)} s)`).join(", ");
  sceneRows.push(`| ${s ? `${sec(s.from)}-${sec(s.from + s.dur)}` : "?"} | ${name} | ${text[name]()} | ${vo || "none"} |`);
}

const md = `# Reel brief

Vertical reel, ${plan.width}x${plan.height} (9:16), ${fps} fps, about ${timing ? sec(timing.total) : "?"} seconds.${ref ? " The working version is REFERENCE-*.mp4: match its pacing and look." : ""}
The hook line stays on top the whole time: "${plan.hook}".

## Look
- Fonts: ${B.sans} (700/800 headlines), ${B.mono} (numbers, labels).
- Colours: ink \`${B.ink}\`, white, divider \`${B.divider}\`, muted \`${B.muted}\`, muted on dark \`${B.mutedOnDark}\`, accent dot \`${B.accent}\`.
- Sharp corners, 1-2 px hairline borders, hard offset shadows, faint 120 px grid background. No gradients, no rounded cards, no emojis.
- Keep key content between 14% and 65% of the height (the Reels UI covers the top and bottom).

## Timeline
| Time (s) | Scene | On screen | Voiceover |
|---|---|---|---|
${sceneRows.join("\n")}

## Products (screens in screens/, numbering matches)
| # | Name | Tag | Desktop | Phone(s) |
|---|---|---|---|---|
${rows.join("\n")}

## Voiceover (${plan.voiceover?.language ?? "n/a"}, one file per line, already recorded: do not re-record)
${lines.map((l, i) => `${i + 1}. ${l.say}`).join("\n")}

## Rules
${(plan.rules ?? ["Use only claims stated in this brief. Do not add numbers, client names, ratings or superlatives."]).map((r) => `- ${r}`).join("\n")}
- Use the screens exactly as given. Do not redraw or invent app UI.
- No background music. Voiceover only.
${(plan.caveats ?? []).map((r) => `- Note: ${r}`).join("\n")}
`;
fs.writeFileSync(path.join(out, "BRIEF.md"), md);

const zip = `${out}.zip`;
fs.rmSync(zip, {force: true});
const z = spawnSync("tar", ["-a", "-cf", zip, "-C", out, "."]);
if (z.status !== 0) spawnSync("zip", ["-r", `../${zip}`, "."], {cwd: out});
console.log(`pack: ${out}/ and ${zip} (${fs.existsSync(zip) ? (fs.statSync(zip).size / 1048576).toFixed(1) + " MB" : "zip failed, folder is fine"})`);
