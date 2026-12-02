// Core logic, independent of the Stream Deck SDK so it can be unit-tested.
import { spawn, execFile } from "node:child_process";
import { EventEmitter } from "node:events";

// The exact commands from the user's Tella-StartStop.command / Tella-PauseResume.command,
// run directly with osascript in the background (no Terminal).
export const COMMANDS = {
  startStop: `tell application "System Events" to keystroke "r" using {control down, option down}`,
  pauseResume: `tell application "System Events" to keystroke "p" using {control down, option down}`,
};

export function runOsascript(script, timeoutMs = 5000) {
  return new Promise((resolve) => {
    execFile("/usr/bin/osascript", ["-e", script], { timeout: timeoutMs }, (err, _stdout, stderr) => {
      resolve(err ? { ok: false, error: (stderr || err.message || "").trim() } : { ok: true });
    });
  });
}

/** Confirmed states that the helper can report. */
export const STATES = ["idle", "starting", "recording", "paused", "not_running", "no_access", "unknown"];

/**
 * Shared state reader. Runs the `tellastate --watch` helper while started, emits "change"
 * with the latest snapshot, and lets callers wait for a specific state.
 */
export class TellaState extends EventEmitter {
  constructor(helperPath, { intervalMs = 300, log = () => {}, spawnFn = spawn } = {}) {
    super();
    this.helperPath = helperPath;
    this.intervalMs = intervalMs;
    this.log = log;
    this.spawnFn = spawnFn;
    this.current = { state: "unknown", reason: "not read yet" };
    this.fresh = false; // true once the helper has reported at least once since start
    this.proc = null;
    this.running = false;
    this.restartTimer = null;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.#spawn();
  }

  stop() {
    this.running = false;
    clearTimeout(this.restartTimer);
    if (this.proc) { this.proc.stdin.end(); this.proc.kill(); this.proc = null; }
    this.fresh = false;
  }

  /** Ask the helper for an immediate re-read. */
  refresh() {
    if (this.proc?.stdin.writable) this.proc.stdin.write("\n");
  }

  #spawn() {
    const p = this.spawnFn(this.helperPath, ["--watch", String(this.intervalMs)], { stdio: ["pipe", "pipe", "pipe"] });
    this.proc = p;
    let buf = "";
    p.stdout.setEncoding("utf8");
    p.stdout.on("data", (chunk) => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (line) this.#ingest(line);
      }
    });
    p.stderr.on("data", (d) => this.log(`helper stderr: ${d}`));
    p.on("error", (e) => this.log(`helper spawn error: ${e.message}`));
    p.on("exit", (code, signal) => {
      if (this.proc !== p) return;
      this.proc = null;
      this.log(`helper exited code=${code} signal=${signal}`);
      this.#set({ state: "unknown", reason: "state helper stopped" });
      if (this.running) this.restartTimer = setTimeout(() => this.running && this.#spawn(), 1000);
    });
  }

  #ingest(line) {
    let snap;
    try { snap = JSON.parse(line); } catch { snap = { state: "unknown", reason: "unparseable helper output" }; }
    if (!STATES.includes(snap.state)) snap = { ...snap, state: "unknown" };
    this.fresh = true;
    this.#set(snap);
  }

  #set(snap) {
    const changed = snap.state !== this.current.state;
    this.current = snap;
    this.emit("snapshot", snap);
    if (changed) this.emit("change", snap);
  }

  /** Resolve with the snapshot when `pred(state)` holds, or null after `timeoutMs`. */
  waitFor(pred, timeoutMs) {
    if (pred(this.current.state)) return Promise.resolve(this.current);
    return new Promise((resolve) => {
      const onSnap = (s) => { if (pred(s.state)) { done(); resolve(s); } };
      const timer = setTimeout(() => { done(); resolve(null); }, timeoutMs);
      const done = () => { clearTimeout(timer); this.off("snapshot", onSnap); };
      this.on("snapshot", onSnap);
    });
  }
}

/**
 * Serialises commands and decides, from the confirmed state, whether a press may send a toggle.
 * Never infers state from press count or exit status: success is only declared when the
 * state reader confirms the expected transition.
 */
export class Controller extends EventEmitter {
  constructor(reader, { run = runOsascript, log = () => {}, timings = {} } = {}) {
    super();
    this.reader = reader;
    this.run = run;
    this.log = log;
    this.pending = null; // "startStop" | "pauseResume" | null
    this.t = {
      startAck: 3000,      // idle -> starting/recording must begin within this
      countdown: 20000,    // starting -> recording (Tella countdown)
      stop: 30000,         // recording/paused -> idle (Tella may spend several seconds finalising)
      pause: 4000,         // recording <-> paused
      ...timings,
    };
  }

  /** Returns "ok" | "alert" | "okFeedback" | "ignored" | "busy". */
  async press(kind) {
    if (this.pending) { this.log(`ignored ${kind}: ${this.pending} pending`); return "busy"; }
    this.pending = kind;
    this.emit("pending", kind);
    try {
      this.reader.refresh();
      // Give the reader a moment to deliver a fresh snapshot after a reload.
      if (!this.reader.fresh) await this.reader.waitFor(() => this.reader.fresh, 1500);
      return kind === "startStop" ? await this.#startStop() : await this.#pauseResume();
    } finally {
      this.pending = null;
      this.emit("pending", null);
      this.reader.refresh();
    }
  }

  async #send(kind) {
    const r = await this.run(COMMANDS[kind]);
    if (!r.ok) this.log(`osascript failed for ${kind}: ${r.error}`);
    return r.ok;
  }

  async #startStop() {
    const s = this.reader.current.state;
    switch (s) {
      case "idle": {
        if (!(await this.#send("startStop"))) return "alert";
        const began = await this.reader.waitFor((x) => x === "starting" || x === "recording", this.t.startAck);
        if (!began) { this.log("start: Tella did not react"); return "alert"; }
        const rec = await this.reader.waitFor((x) => x !== "starting", this.t.countdown);
        if (rec?.state === "recording" || rec?.state === "paused") return "ok";
        this.log(`start: ended in ${rec?.state ?? "timeout"}`);
        return "alert";
      }
      case "recording":
      case "paused": {
        if (!(await this.#send("startStop"))) return "alert";
        const stopped = await this.reader.waitFor((x) => x === "idle", this.t.stop);
        return stopped ? "ok" : "alert";
      }
      case "unknown": // Tella is running but its state can't be read: verified toggle, brief feedback only.
        return (await this.#send("startStop")) ? "okFeedback" : "alert";
      case "starting": // countdown / finishing: toggle behaviour here is not established
      case "not_running": // keystroke would land in the front app
      case "no_access":
      default:
        return "alert";
    }
  }

  async #pauseResume() {
    const s = this.reader.current.state;
    switch (s) {
      case "recording":
      case "paused": {
        const want = s === "recording" ? "paused" : "recording";
        if (!(await this.#send("pauseResume"))) return "alert";
        return (await this.reader.waitFor((x) => x === want || x === "idle", this.t.pause))?.state === want ? "ok" : "alert";
      }
      case "idle":
      case "starting":
        return "ignored"; // dimmed key: press does nothing
      case "unknown":
        return (await this.#send("pauseResume")) ? "okFeedback" : "alert";
      default:
        return "alert";
    }
  }
}

/** Pure view model: which image each key shows. */
export function startStopImage(state, pending) {
  if (pending === "startStop") return "startstop-busy";
  switch (state) {
    case "idle": return "startstop-idle";
    case "starting": return "startstop-busy";
    case "recording": return "pulse";
    case "paused": return "startstop-paused";
    default: return "startstop-unknown";
  }
}

export function pauseResumeImage(state) {
  switch (state) {
    case "idle":
    case "starting": return "pauseresume-disabled";
    case "recording": return "pauseresume-pause";
    case "paused": return "pauseresume-resume";
    default: return "pauseresume-unknown";
  }
}

/**
 * Short, state-aware key titles (one word each, so they fit under the art).
 * `lastStable` is the last confirmed idle/recording/paused state, used to tell a
 * countdown ("Starting") from Tella finalising after a stop ("Saving").
 */
export function startStopTitle(state, pending, lastStable) {
  const wasRecording = lastStable === "recording" || lastStable === "paused";
  if (pending === "startStop") return wasRecording ? "Stopping" : "Starting";
  switch (state) {
    case "idle": return "Record";
    case "starting": return wasRecording ? "Saving" : "Starting";
    case "recording":
    case "paused": return "Stop";
    case "not_running": return "Tella off";
    case "no_access": return "No access";
    default: return "Rec/Stop";
  }
}

export function pauseResumeTitle(state) {
  return state === "paused" ? "Resume" : "Pause";
}
