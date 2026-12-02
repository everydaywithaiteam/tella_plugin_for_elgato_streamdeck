// Loads the bundled plugin outside Stream Deck to catch module-load errors (it will then fail to connect, which is expected).
import { spawn } from "node:child_process";
const p = spawn(process.execPath, ["com.local.tellarecorder.sdPlugin/bin/plugin.js", "-port", "1", "-pluginUUID", "x", "-registerEvent", "registerPlugin", "-info", JSON.stringify({ application: { platform: "mac", version: "7.6.1", language: "en" }, plugin: { uuid: "com.local.tellarecorder", version: "1.0.0.0" }, devices: [], devicePixelRatio: 2, colors: {} })]);
let err = ""; p.stderr.on("data", (d) => (err += d));
setTimeout(() => { p.kill(); if (/Dynamic require|SyntaxError|Cannot find|ReferenceError/.test(err)) { console.error(err); process.exit(1); } console.log("smoke ok"); }, 1500);
