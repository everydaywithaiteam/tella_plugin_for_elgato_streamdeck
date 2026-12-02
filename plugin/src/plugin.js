import streamDeck, { SingletonAction } from "@elgato/streamdeck";
import { chmodSync, readFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Controller, TellaState, pauseResumeImage, pauseResumeTitle, startStopImage, startStopTitle } from "./core.js";

const BIN = dirname(fileURLToPath(import.meta.url));          // <plugin>.sdPlugin/bin
const ROOT = dirname(BIN);
const HELPER = join(BIN, "tellastate");
streamDeck.logger.setLevel("info");
const log = streamDeck.logger.createScope("tella");
const PULSE_FRAMES = 8;
const PULSE_MS = 150;

try { chmodSync(HELPER, 0o755); } catch { /* already executable */ }

// Preload bundled images as data URLs (setImage does not accept animated GIFs, so the pulse is frames).
const img = (name) => `data:image/png;base64,${readFileSync(join(ROOT, "imgs", "actions", `${name}@2x.png`)).toString("base64")}`;
const IMAGES = Object.fromEntries(
  ["startstop-idle", "startstop-paused", "startstop-busy", "startstop-unknown",
   "pauseresume-disabled", "pauseresume-pause", "pauseresume-resume", "pauseresume-unknown",
   ...Array.from({ length: PULSE_FRAMES }, (_, i) => `startstop-rec-${i}`)].map((n) => [n, img(n)]),
);

const reader = new TellaState(HELPER, { intervalMs: 300, log: (m) => log.info(m) });
const controller = new Controller(reader, { log: (m) => log.info(m) });

// ---- rendering -------------------------------------------------------------
const lastImage = new Map(); // action id -> image name (avoid redundant setImage traffic)
const lastTitle = new Map(); // action id -> title
let lastStable = null;        // last confirmed idle / recording / paused

function setTitle(action, title) {
  if (lastTitle.get(action.id) === title) return;
  lastTitle.set(action.id, title);
  action.setTitle(title).catch(() => {});
}
let frame = 0;
let pulseTimer = null;

function setImg(action, name) {
  if (lastImage.get(action.id) === name) return;
  lastImage.set(action.id, name);
  if (!name.startsWith("startstop-rec-")) log.debug(`setImage ${action.manifestId.split(".").pop()} -> ${name}`);
  action.setImage(IMAGES[name]).catch((e) => log.warn(`setImage failed: ${e?.message ?? e}`));
}

function render() {
  const state = reader.current.state;
  const ss = startStopImage(state, controller.pending);
  for (const a of startStop.actions) setImg(a, ss === "pulse" ? `startstop-rec-${frame}` : ss);
  const pr = pauseResumeImage(state);
  for (const a of pauseResume.actions) setImg(a, pr);
  if (["idle", "recording", "paused"].includes(state)) lastStable = state;
  const sst = startStopTitle(state, controller.pending, lastStable);
  for (const a of startStop.actions) setTitle(a, sst);
  const prt = pauseResumeTitle(state);
  for (const a of pauseResume.actions) setTitle(a, prt);
  // Persistent pulse only for confirmed recording.
  if (ss === "pulse" && !pulseTimer) {
    pulseTimer = setInterval(() => { frame = (frame + 1) % PULSE_FRAMES; render(); }, PULSE_MS);
  } else if (ss !== "pulse" && pulseTimer) {
    clearInterval(pulseTimer); pulseTimer = null; frame = 0;
  }
}

reader.on("change", (s) => { log.info(`state -> ${s.state}${s.reason ? ` (${s.reason})` : ""}`); render(); });
controller.on("pending", render);

// Watch Tella only while at least one of our keys is visible.
let stopTimer = null;
function visibleCount() { return [...startStop.actions].length + [...pauseResume.actions].length; }
function syncWatcher() {
  if (visibleCount() > 0) {
    clearTimeout(stopTimer);
    reader.start();
    reader.refresh();
  } else {
    clearTimeout(stopTimer);
    stopTimer = setTimeout(() => { if (visibleCount() === 0) { reader.stop(); clearInterval(pulseTimer); pulseTimer = null; } }, 3000);
  }
}

let promptedForAccess = false;
async function handlePress(kind, action) {
  const result = await controller.press(kind);
  log.info(`${kind} press -> ${result} (state ${reader.current.state})`);
  if (result === "alert") {
    action.showAlert().catch(() => {});
    if (reader.current.state === "no_access" && !promptedForAccess) {
      promptedForAccess = true;
      execFile(HELPER, ["--prompt"], () => {}); // shows macOS Accessibility prompt for Stream Deck
    }
  } else if (result === "okFeedback") {
    action.showOk().catch(() => {});
  }
  render();
}

class KeyAction extends SingletonAction {
  constructor(id, kind) { super(); this.manifestId = id; this.kind = kind; }
  onWillAppear(ev) { lastImage.delete(ev.action.id); lastTitle.delete(ev.action.id); syncWatcher(); render(); }
  onWillDisappear(ev) { lastImage.delete(ev.action.id); lastTitle.delete(ev.action.id); setImmediate(syncWatcher); }
  onKeyDown(ev) { return handlePress(this.kind, ev.action); }
}

const startStop = new KeyAction("com.local.tellarecorder.startstop", "startStop");
const pauseResume = new KeyAction("com.local.tellarecorder.pauseresume", "pauseResume");
streamDeck.actions.registerAction(startStop);
streamDeck.actions.registerAction(pauseResume);
streamDeck.connect();
