#!/usr/bin/env node
// Step 1 of the workflow: probe the A-roll and extract 16 kHz mono audio for whisper.
// usage: node prep.mjs <aroll.mp4> [workDir=work]
import {execFileSync} from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [, , video, workDir = "work"] = process.argv;
if (!video) {
  console.error("usage: node prep.mjs <aroll.mp4> [workDir]");
  process.exit(1);
}

const probe = JSON.parse(
  execFileSync("ffprobe", ["-v", "error", "-print_format", "json", "-show_streams", "-show_format", video], {
    encoding: "utf8",
  }),
);
const v = probe.streams.find((s) => s.codec_type === "video");
const a = probe.streams.find((s) => s.codec_type === "audio");
if (!v) throw new Error("no video stream found");

const [num, den] = v.r_frame_rate.split("/").map(Number);
const fps = den ? num / den : num;
const rot = Number((v.side_data_list || []).find((s) => "rotation" in s)?.rotation ?? v.tags?.rotate ?? 0);
const swap = Math.abs(rot) === 90 || Math.abs(rot) === 270;

const info = {
  file: path.resolve(video),
  width: swap ? v.height : v.width,
  height: swap ? v.width : v.height,
  fps: Math.round(fps * 1000) / 1000,
  duration: Number(Number(probe.format.duration).toFixed(3)),
  hasAudio: Boolean(a),
};

fs.mkdirSync(workDir, {recursive: true});
fs.writeFileSync(path.join(workDir, "info.json"), JSON.stringify(info, null, 2));

const wav = path.join(workDir, "aroll.wav");
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", video, "-vn", "-ac", "1", "-ar", "16000", wav]);

console.log(JSON.stringify(info, null, 2));
console.log(`audio -> ${wav}`);
if (info.width !== 1080 || info.height !== 1920) {
  console.warn(`WARNING: expected 1080x1920 vertical, got ${info.width}x${info.height}. Set width/height in plan.json to match.`);
}
if (!info.hasAudio) console.warn("WARNING: the A-roll has no audio stream.");
