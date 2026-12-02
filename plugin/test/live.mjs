// Live harness: runs the plugin's real Controller + real tellastate helper + real osascript commands.
// Usage: node test/live.mjs press startStop|pauseResume [--double]
import { Controller, TellaState } from "../src/core.js";
const [, , cmd, kind, flag] = process.argv;
const reader = new TellaState(new URL("../com.local.tellarecorder.sdPlugin/bin/tellastate", import.meta.url).pathname);
const t0 = Date.now(); const ts = () => `${((Date.now() - t0) / 1000).toFixed(2)}s`;
reader.on("change", (s) => console.log(`${ts()} state -> ${s.state}`));
reader.start();
await reader.waitFor(() => reader.fresh, 3000);
console.log(`${ts()} before: ${reader.current.state}`);
const c = new Controller(reader, { log: (m) => console.log(`${ts()} log: ${m}`) });
const presses = flag === "--double" ? [c.press(kind), new Promise((r) => setTimeout(() => r(c.press(kind)), 80))] : [c.press(kind)];
const results = await Promise.all(presses); console.log(`${ts()} results: ${JSON.stringify(results)}`);
await new Promise((r) => setTimeout(r, 600));
console.log(`${ts()} after: ${reader.current.state}`);
reader.stop(); process.exit(0);
