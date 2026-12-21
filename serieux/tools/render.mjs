#!/usr/bin/env node
// Rendu d'un épisode SERIEUX?! : capture image par image du moteur (template/index.html).
//
//   node tools/render.mjs --ep episodes/mon-ep/shots.js --out episodes/mon-ep/out/video.mp4 [--jobs 4]
//   node tools/render.mjs --ep ... --stills 1.2,5.0,9.8 --outdir episodes/mon-ep/out/stills
//   node tools/render.mjs --ep ... --events episodes/mon-ep/audio/events.json   (événements sonores + durée)
//
// Options : --from <s> --to <s> (morceau seulement), --fps 30, --jobs N (rendus parallèles).
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
// require() trouve Playwright même installé globalement (import ESM ne le trouve pas).
const { chromium } = createRequire(import.meta.url)("playwright");
const TEMPLATE = path.resolve(here, "../template/index.html");

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith("--")) { const v = process.argv[i + 1]; if (v === undefined || v.startsWith("--")) args[a.slice(2)] = true; else { args[a.slice(2)] = v; i++; } }
}
if (!args.ep) { console.error("--ep <chemin/vers/shots.js> est obligatoire"); process.exit(1); }
const fps = Number(args.fps || 30);
const epRel = path.relative(path.dirname(TEMPLATE), path.resolve(args.ep)).split(path.sep).join("/");

async function openPage() {
  const browser = await chromium.launch({ args: ["--allow-file-access-from-files", "--disable-web-security"] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(pathToFileURL(TEMPLATE).href + "?ep=" + encodeURI(epRel));
  try { await page.evaluate(() => window.__ready); } catch (e) { errors.push(String(e)); }
  if (errors.length) { console.error("Erreurs dans la page :\n" + errors.join("\n")); await browser.close(); process.exit(1); }
  const duration = await page.evaluate(() => window.EP_DURATION);
  if (!args.part && await page.evaluate(() => window.EP_NO_SOURCES)) console.error("ATTENTION : EP.sources est vide, l'écran des sources (obligatoire sur chaque vidéo) manque.");
  return { browser, page, duration };
}

function run(cmd, argv, input) {
  return new Promise((res, rej) => {
    const p = spawn(cmd, argv, { stdio: [input ? "pipe" : "ignore", "inherit", "inherit"] });
    p.on("error", rej);
    p.on("close", (c) => (c === 0 ? res() : rej(new Error(cmd + " a échoué (" + c + ")"))));
    if (input) input(p.stdin);
  });
}

async function renderRange(out, f0, f1) {
  const { browser, page } = await openPage();
  mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p", "-r", String(fps), out], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((res, rej) => ff.on("close", (c) => (c === 0 ? res() : rej(new Error("ffmpeg " + c)))));
  for (let f = f0; f < f1; f++) {
    await page.evaluate((t) => window.seek(t), f / fps);
    const buf = await page.screenshot({ type: "jpeg", quality: 93 });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
    if ((f - f0) % 150 === 0) process.stderr.write(`  ${path.basename(out)} : ${f - f0}/${f1 - f0}\n`);
  }
  ff.stdin.end();
  await done;
  await browser.close();
}

const { browser, page, duration } = await openPage();

if (args.events) {
  const ev = await page.evaluate(() => window.sfxEvents());
  mkdirSync(path.dirname(path.resolve(args.events)), { recursive: true });
  writeFileSync(args.events, JSON.stringify({ duration, events: ev }, null, 1));
  console.log(`événements : ${ev.length}, durée ${duration.toFixed(2)} s -> ${args.events}`);
  await browser.close();
  process.exit(0);
}

if (args.stills) {
  const dir = args.outdir || "stills";
  mkdirSync(dir, { recursive: true });
  for (const s of String(args.stills).split(",")) {
    const t = Number(s);
    await page.evaluate((x) => window.seek(x), t);
    await page.screenshot({ path: path.join(dir, `t${t.toFixed(2)}.jpg`), type: "jpeg", quality: 90 });
  }
  console.log("images fixes ->", dir);
  await browser.close();
  process.exit(0);
}
await browser.close();

if (!args.out) { console.error("--out <video.mp4> est obligatoire"); process.exit(1); }
const t0 = Number(args.from || 0), t1 = Math.min(Number(args.to || duration), duration);
const F0 = Math.round(t0 * fps), F1 = Math.round(t1 * fps);
const jobs = Math.max(1, Number(args.jobs || 1));

if (args.part || jobs === 1) {
  await renderRange(args.out, F0, F1);
} else {
  const tmp = path.resolve(path.dirname(args.out), ".parts");
  mkdirSync(tmp, { recursive: true });
  const n = F1 - F0, step = Math.ceil(n / jobs), parts = [];
  const self = fileURLToPath(import.meta.url);
  const procs = [];
  for (let j = 0; j < jobs; j++) {
    const a = F0 + j * step, b = Math.min(F1, a + step);
    if (a >= b) break;
    const out = path.join(tmp, `p${j}.mp4`);
    parts.push(out);
    procs.push(run(process.execPath, [self, "--ep", args.ep, "--out", out, "--from", String(a / fps), "--to", String(b / fps), "--fps", String(fps), "--part"]));
  }
  await Promise.all(procs);
  const list = path.join(tmp, "list.txt");
  writeFileSync(list, parts.map((p) => `file '${p}'`).join("\n"));
  await run("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", args.out]);
  rmSync(tmp, { recursive: true, force: true });
}
console.log(`vidéo : ${args.out} (${((F1 - F0) / fps).toFixed(2)} s)`);
