# Changelog

## 1.0.3 — 2026-12-01
- Each key now shows a short label for what a press will do, based on the current state: **Record / Stop / Starting / Saving** and **Pause / Resume**. The previous fixed titles were too long for the key.
- Default title font size 12.

## 1.0.2 — 2026-12-01
- The stop confirmation now waits up to 30 s, because Tella can spend several seconds finishing a recording.
- Shorter default titles.
- Log level set to info.

## 1.0.1 — 2026-12-01
- Fixed a crash at load time: the esbuild ESM bundle couldn't `require` Node built-ins used by `ws`, so the bundle now gets a `createRequire` banner.

## 1.0.0 — 2026-12-01
- First version:
  - Start/Stop and Pause/Resume actions,
  - a shared Accessibility state reader,
  - a serialized, confirmation-based command queue,
  - a pulsing recording ring,
  - bundled title-safe artwork.
