#!/usr/bin/env node
// Collects product screenshots for the product-reel template: live sites (headless Chrome via puppeteer-core)
// and Android phone screens (adb screencap, read-only). Needs `npm i puppeteer-core` in the project.
//
//   node collect_screens.mjs screens.json [outDir=public/shots]
//
// screens.json:
// {
//   "chrome": "optional path to chrome / chrome-headless-shell",
//   "shots": [
//     {"name": "app-desktop", "url": "https://example.com", "width": 1440, "height": 900,
//      "dismiss": ["Essential only", "Reject all"], "waitMs": 2500, "clip": {"x":0,"y":0,"width":1440,"height":852}},
//     {"name": "app-mobile", "url": "https://example.com", "width": 390, "height": 844, "mobile": true}
//   ],
//   "adb": {"device": "optional serial", "launchWaitMs": 5000, "cropTop": 85, "cropBottom": 130,
//           "apps": [{"package": "com.example.app", "name": "app-phone"}]}
// }
//
// Lessons baked in: the Chrome CLI --screenshot flag hangs on many pages, so we drive Chrome with puppeteer;
// cookie banners are dismissed by button text; adb never taps (it only launches the app and captures), and it
// refuses to run during a phone call. ALWAYS look at every image before using it: logged-in apps can show real
// customer names, phone numbers or bookings. Drop those shots.
import {execFileSync, spawnSync} from "node:child_process";
import fs from "node:fs";
import {createRequire} from "node:module";
import os from "node:os";
import path from "node:path";

const [, , cfgPath = "screens.json", outDir = "public/shots"] = process.argv;
const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
fs.mkdirSync(outDir, {recursive: true});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findChrome() {
  if (cfg.chrome) return cfg.chrome;
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const remotion = path.resolve("node_modules/.remotion/chrome-headless-shell");
  if (fs.existsSync(remotion)) {
    const walk = (d) => fs.readdirSync(d, {withFileTypes: true}).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
    const hit = walk(remotion).find((f) => /chrome-headless-shell(\.exe)?$/.test(f));
    if (hit) return hit;
  }
  const guesses = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ];
  return guesses.find((g) => fs.existsSync(g));
}

if (cfg.shots?.length) {
  const puppeteer = createRequire(path.resolve("package.json"))("puppeteer-core");
  const exe = findChrome();
  if (!exe) throw new Error("no Chrome found: set CHROME_PATH or run `npx remotion browser ensure` and retry");
  const browser = await puppeteer.launch({executablePath: exe, headless: /headless-shell/.test(exe) ? "shell" : true, args: ["--no-sandbox"]});
  for (const s of cfg.shots) {
    const page = await browser.newPage();
    try {
      await page.setViewport({width: s.width ?? 1440, height: s.height ?? 900, deviceScaleFactor: s.scale ?? 2, isMobile: !!s.mobile, hasTouch: !!s.mobile});
      await page.goto(s.url, {waitUntil: "networkidle2", timeout: 30000});
      await sleep(s.waitMs ?? 2500);
      for (const label of s.dismiss ?? ["Essential only", "Essential Only", "Reject all", "Decline"]) {
        const hit = await page.evaluate((t) => {
          const el = [...document.querySelectorAll("button,a,[role=button]")].find((e) => e.textContent.trim().toLowerCase() === t.toLowerCase());
          if (el) el.click();
          return !!el;
        }, label);
        if (hit) {
          await sleep(800);
          break;
        }
      }
      await page.screenshot({path: path.join(outDir, `${s.name}.png`), ...(s.clip ? {clip: s.clip} : {})});
      console.log("ok  ", s.name, "-", await page.title());
    } catch (e) {
      console.log("FAIL", s.name, String(e.message).slice(0, 90));
    }
    await page.close();
  }
  await browser.close();
}

if (cfg.adb?.apps?.length) {
  const a = cfg.adb;
  const adb = (...args) => execFileSync("adb", [...(a.device ? ["-s", a.device] : []), ...args], {encoding: "utf8", maxBuffer: 64 * 1024 * 1024});
  const call = /mCallState=(\d)/.exec(adb("shell", "dumpsys", "telephony.registry"))?.[1];
  if (call !== "0") throw new Error(`phone is in a call (mCallState=${call}); refusing to touch it`);
  for (const app of a.apps) {
    adb("shell", "monkey", "-p", app.package, "-c", "android.intent.category.LAUNCHER", "1");
    await sleep(a.launchWaitMs ?? 5000);
    const focus = /mCurrentFocus=.*?(\S+)\/\S+/.exec(adb("shell", "dumpsys", "window"))?.[1] ?? "?";
    const raw = path.join(os.tmpdir(), `${app.name}-raw.png`);
    const png = spawnSync("adb", [...(a.device ? ["-s", a.device] : []), "exec-out", "screencap", "-p"], {maxBuffer: 64 * 1024 * 1024});
    fs.writeFileSync(raw, png.stdout);
    const top = a.cropTop ?? 85;
    const bottom = a.cropBottom ?? 130;
    const probe = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", raw], {encoding: "utf8"}).trim().split(",").map(Number);
    spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", raw, "-vf", `crop=${probe[0]}:${probe[1] - top - bottom}:0:${top}`, path.join(outDir, `${app.name}.png`)]);
    console.log(focus === app.package ? "ok  " : "WARN", app.name, `(front app: ${focus})`);
  }
  adb("shell", "input", "keyevent", "KEYCODE_HOME");
}
console.log(`\nDone. Open every image in ${outDir} and delete any that show real customer data.`);
