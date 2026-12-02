# Architecture

## Components

| File | Role |
|---|---|
| `plugin/src/plugin.js` | Entry point bundled to `bin/plugin.js`. Registers the two actions with the Elgato SDK (`@elgato/streamdeck` v2, Node 20), renders images and titles, and runs the pulse animation. |
| `plugin/src/core.js` | SDK-independent logic: `TellaState` (state reader), `Controller` (command queue and confirmation), and the pure view functions `startStopImage`, `pauseResumeImage`, `startStopTitle`, `pauseResumeTitle`. |
| `plugin/helper/tellastate.swift` | Universal (arm64 + x86_64) command-line helper that reads Tella's state through Accessibility. |
| `plugin/com.local.tellarecorder.sdPlugin/manifest.json` | Plugin manifest: two keypad actions with `DisableAutomaticStates`, not allowed in multi-actions. |

## State reader

`TellaState` keeps one long-running `tellastate --watch 300` process alive while at least one of the plugin's keys is visible. It stops the process 3 seconds after the last key disappears, and restarts it after 1 second if it exits unexpectedly.

The helper:

1. Finds Tella with `NSRunningApplication` (bundle id `tv.tella.Tella`). If Tella isn't found, the state is `not_running`.
2. Checks `AXIsProcessTrusted()`. If that fails, the state is `no_access`.
3. Walks `AXExtrasMenuBar` (Tella's menu-bar status item), at most 4 levels deep, to find the two menu items with identifiers `statusBarStartStopRecording` and `statusBarPauseResumeRecording`. It reads their `AXTitle` and `AXEnabled`, and never opens the menu.
4. Maps the two items to a state:

| Start/Stop item | Pause/Resume item | State |
|---|---|---|
| "Start Recording", enabled | — | `idle` |
| "Start Recording", disabled | — | `starting` (countdown, or finishing after a stop) |
| "Stop Recording" | "Pause Recording" | `recording` |
| "Stop Recording" | "Resume Recording" | `paused` |
| items not found | | `unknown` |

5. Prints one JSON line whenever the state or the item text changes. Any line written to its stdin forces an immediate re-read, which the plugin uses right after each press.

## Command flow

`Controller.press(kind)`:

1. If a command is already pending, returns `busy`. The press is ignored and nothing is sent.
2. Asks the reader for a fresh snapshot.
3. Decides from the **confirmed** state:

| Key | State | Action | Success condition |
|---|---|---|---|
| Start/Stop | `idle` | send ⌃⌥R | `starting` or `recording` within 3 s, then `recording` within 20 s |
| Start/Stop | `recording` / `paused` | send ⌃⌥R | `idle` within 30 s |
| Start/Stop | `starting` | refuse (⚠) | — |
| Pause/Resume | `recording` → `paused`, or `paused` → `recording` | send ⌃⌥P | target state within 4 s |
| Pause/Resume | `idle` / `starting` | ignore | — |
| either | `not_running` / `no_access` | refuse (⚠), send nothing | — |
| either | `unknown` | send, then a brief ✓ | command ran (no state claim) |

The keystroke is the exact command from the original scripts:

```
osascript -e 'tell application "System Events" to keystroke "r" using {control down, option down}'
osascript -e 'tell application "System Events" to keystroke "p" using {control down, option down}'
```

## Rendering

- Images are bundled PNGs (144 px and @2x), preloaded as data URLs. A `setImage` is sent only when a key's image actually changes.
- The pulse runs only for confirmed `recording`: 8 frames, one every 150 ms, which makes a 1.2 s cycle.
- Titles are set with `setTitle`. `lastStable` remembers the last confirmed idle, recording or paused state, so `starting` can be labeled **Starting** (before recording) or **Saving** (after a stop).

## Icons

`plugin/scripts/make_icons.py` draws every key image with Pillow, using colors sampled from the original Tella title icons:

| Element | Color |
|---|---|
| background | `#160526` |
| red | `#FC054E` |
| lilac | `#D5A9FC` |
| ink | `#1D0042` |

All art stays within y < 100 of 144, which keeps the bottom 30% free for the label.
