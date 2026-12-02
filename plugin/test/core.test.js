import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { Controller, TellaState, COMMANDS, startStopImage, pauseResumeImage } from "../src/core.js";

// Fake helper process: lets tests push snapshot lines as if from `tellastate --watch`.
function fakeReader(initial) {
  let proc;
  const spawnFn = () => {
    proc = new EventEmitter();
    proc.stdout = new EventEmitter(); proc.stdout.setEncoding = () => {};
    proc.stderr = new EventEmitter();
    proc.stdin = { writable: true, write: () => {}, end: () => {} };
    proc.kill = () => {};
    return proc;
  };
  const r = new TellaState("/fake", { spawnFn });
  r.start();
  r.push = (state) => proc.stdout.emit("data", JSON.stringify({ state }) + "\n");
  r.push(initial);
  return r;
}
const fast = { startAck: 100, countdown: 300, stop: 200, pause: 200 };

test("start: confirmed only once Tella reports recording", async () => {
  const r = fakeReader("idle"); const sent = [];
  const c = new Controller(r, { timings: fast, run: async (s) => { sent.push(s); setTimeout(() => r.push("starting"), 10); setTimeout(() => r.push("recording"), 60); return { ok: true }; } });
  assert.equal(await c.press("startStop"), "ok");
  assert.deepEqual(sent, [COMMANDS.startStop]);
});

test("failed start: command runs but Tella never reacts -> alert, state stays idle", async () => {
  const r = fakeReader("idle");
  const c = new Controller(r, { timings: fast, run: async () => ({ ok: true }) });
  assert.equal(await c.press("startStop"), "alert");
  assert.equal(r.current.state, "idle");
});

test("failed start: osascript error (e.g. no Accessibility) -> alert", async () => {
  const r = fakeReader("idle");
  const c = new Controller(r, { timings: fast, run: async () => ({ ok: false, error: "not allowed" }) });
  assert.equal(await c.press("startStop"), "alert");
});

test("start aborted during countdown (back to idle) -> alert", async () => {
  const r = fakeReader("idle");
  const c = new Controller(r, { timings: fast, run: async () => { setTimeout(() => r.push("starting"), 10); setTimeout(() => r.push("idle"), 50); return { ok: true }; } });
  assert.equal(await c.press("startStop"), "alert");
});

test("Tella not running: no keystroke sent (it would hit the front app)", async () => {
  const r = fakeReader("not_running"); let n = 0;
  const c = new Controller(r, { timings: fast, run: async () => { n++; return { ok: true }; } });
  assert.equal(await c.press("startStop"), "alert");
  assert.equal(await c.press("pauseResume"), "alert");
  assert.equal(n, 0);
});

test("double press: second press while pending is ignored, one command sent", async () => {
  const r = fakeReader("recording"); let n = 0;
  const c = new Controller(r, { timings: fast, run: async () => { n++; setTimeout(() => r.push("paused"), 30); return { ok: true }; } });
  const [a, b] = await Promise.all([c.press("pauseResume"), c.press("pauseResume")]);
  assert.deepEqual([a, b], ["ok", "busy"]);
  assert.equal(n, 1);
  // a start/stop press during a pending pause is ignored too
});

test("pause, resume, stop-while-paused", async () => {
  const r = fakeReader("recording");
  let next;
  const c = new Controller(r, { timings: fast, run: async () => { setTimeout(() => r.push(next), 20); return { ok: true }; } });
  next = "paused"; assert.equal(await c.press("pauseResume"), "ok");
  next = "recording"; assert.equal(await c.press("pauseResume"), "ok");
  next = "paused"; assert.equal(await c.press("pauseResume"), "ok");
  next = "idle"; assert.equal(await c.press("startStop"), "ok");
  assert.equal(r.current.state, "idle");
});

test("pause key does nothing while idle or counting down", async () => {
  for (const s of ["idle", "starting"]) {
    const r = fakeReader(s); let n = 0;
    const c = new Controller(r, { timings: fast, run: async () => { n++; return { ok: true }; } });
    assert.equal(await c.press("pauseResume"), "ignored");
    assert.equal(n, 0);
  }
});

test("unreadable state: toggle sent with brief feedback only", async () => {
  const r = fakeReader("unknown");
  const c = new Controller(r, { timings: fast, run: async () => ({ ok: true }) });
  assert.equal(await c.press("startStop"), "okFeedback");
  assert.equal(startStopImage("unknown", null), "startstop-unknown"); // never the pulse
});

test("view model", () => {
  assert.equal(startStopImage("idle"), "startstop-idle");
  assert.equal(startStopImage("recording"), "pulse");
  assert.equal(startStopImage("paused"), "startstop-paused");
  assert.equal(startStopImage("recording", "startStop"), "startstop-busy");
  assert.equal(pauseResumeImage("idle"), "pauseresume-disabled");
  assert.equal(pauseResumeImage("recording"), "pauseresume-pause");
  assert.equal(pauseResumeImage("paused"), "pauseresume-resume");
  assert.equal(pauseResumeImage("not_running"), "pauseresume-unknown");
});

import { startStopTitle, pauseResumeTitle } from "../src/core.js";
test("titles", () => {
  assert.equal(startStopTitle("idle", null, "idle"), "Record");
  assert.equal(startStopTitle("starting", null, "idle"), "Starting");
  assert.equal(startStopTitle("starting", null, "recording"), "Saving");
  assert.equal(startStopTitle("recording", null, "recording"), "Stop");
  assert.equal(startStopTitle("paused", "startStop", "paused"), "Stopping");
  assert.equal(pauseResumeTitle("paused"), "Resume");
  assert.equal(pauseResumeTitle("recording"), "Pause");
});
