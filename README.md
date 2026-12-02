# Tella Recorder for Elgato Stream Deck

A small macOS Stream Deck plugin with two keys for the [Tella](https://www.tella.tv) Mac app:

- **Start / Stop**: starts or stops a Tella recording.
- **Pause / Resume**: pauses or resumes it.

Both keys follow Tella's **live recording state**, including changes made from Tella's own toolbar. Commands run in the background, so no Terminal window opens and no app is brought to the front.

<p align="center">
  <img src="plugin/com.local.tellarecorder.sdPlugin/imgs/actions/startstop-idle@2x.png" width="96" alt="Idle">
  <img src="plugin/com.local.tellarecorder.sdPlugin/imgs/actions/startstop-rec-4@2x.png" width="96" alt="Recording">
  <img src="plugin/com.local.tellarecorder.sdPlugin/imgs/actions/startstop-paused@2x.png" width="96" alt="Paused">
  <img src="plugin/com.local.tellarecorder.sdPlugin/imgs/actions/pauseresume-pause@2x.png" width="96" alt="Pause">
  <img src="plugin/com.local.tellarecorder.sdPlugin/imgs/actions/pauseresume-resume@2x.png" width="96" alt="Resume">
</p>

> This is an unofficial community plugin. It is not affiliated with Tella or Elgato.

## Requirements

| | Tested with |
|---|---|
| macOS | 12 or later (tested on macOS 27.2, Apple Silicon) |
| Tella for Mac | 2.42 (`tv.tella.Tella`) |
| Elgato Stream Deck app | 7.6.1 (needs 6.5 or later; uses the bundled Node 20) |
| Hardware | Stream Deck XL (any key-based Stream Deck should work) |

Tella's global shortcuts must be the defaults: **⌃⌥R** to start/stop and **⌃⌥P** to pause/resume (Tella → Settings → Shortcuts).

## Install

1. Download **TellaRecorder.streamDeckPlugin** from the [latest release](https://github.com/everydaywithaiteam/tella_plugin_for_elgato_streamdeck/releases/latest) (a copy is also in [`release/`](release/)) and double-click it. In Stream Deck, click **Install**.
2. Turn on Accessibility for Stream Deck: **System Settings → Privacy & Security → Accessibility → Elgato Stream Deck**. The plugin needs it to send Tella's shortcuts and to read Tella's state (see [Permissions](#permissions)). If it's missing, the keys turn grey, and the first press opens the macOS prompt.
3. In Stream Deck, open the **Tella Recorder** category and drag **Start / Stop** and **Pause / Resume** onto two keys.
4. Leave the key **Title** fields empty. The plugin sets short, state-aware labels, and a title you type replaces them.

## What the keys show

| Tella state | Start / Stop key | Pause / Resume key |
|---|---|---|
| Idle | red record dot · **Record** | dimmed pause bars · **Pause** (press does nothing) |
| 3-second countdown | red ring with dots · **Starting** | dimmed · **Pause** |
| Recording | white stop square with a **pulsing** red ring · **Stop** | lilac pause bars · **Pause** |
| Paused | steady stop square · **Stop** | lilac play triangle · **Resume** |
| Finishing after a stop | red ring with dots · **Saving** | dimmed · **Pause** |
| Tella not running | grey · **Tella off** | grey |
| No Accessibility permission | grey · **No access** | grey |

All artwork sits in the top 70% of the key, so the label underneath stays readable. The recording pulse is 8 bundled PNG frames cycled with `setImage`. Stream Deck can't play an animated GIF sent through `setImage`.

### Press behavior

- A press counts as successful **only when Tella's own state confirms the change**. A successful command exit is not taken as proof. For example, a start must reach Tella's countdown within 3 seconds and then reach "recording".
- If Tella doesn't react, the key shows Stream Deck's ⚠ alert and the icons stay on the last confirmed state.
- Presses made while a command is still pending are ignored, so a quick double press sends only one command.
- If Tella isn't running, nothing is sent: the shortcut would otherwise land in whatever app is in front. The key shows ⚠.
- If Tella is running but its state can't be read, the plugin still sends the shortcut and shows a brief ✓. The pulsing ring only ever appears for confirmed recording.

## How it works

```
Stream Deck app ──(WebSocket, Elgato SDK)──► bin/plugin.js (Node 20)
                                              │  serialized command queue
                                              │  osascript → System Events keystroke ⌃⌥R / ⌃⌥P
                                              │
                                              └─► bin/tellastate --watch 300   (Swift, Accessibility)
                                                     reads Tella's menu-bar status menu every 300 ms
                                                     prints one JSON line whenever the state changes
```

- **Commands**: exactly the same `osascript` keystroke calls the original Stream Deck `.command` scripts used (see [`existing_commands/`](existing_commands/)), run directly as background processes.
- **State**: Tella has no AppleScript dictionary and no documented state API. Its **menu-bar status menu**, though, exposes two items through macOS Accessibility, with stable identifiers `statusBarStartStopRecording` and `statusBarPauseResumeRecording`. Their titles ("Start/Stop Recording", "Pause/Resume Recording") and enabled flags identify idle, countdown, recording and paused. The helper reads them **without opening the menu or changing focus**. See [docs/state-detection.md](docs/state-detection.md) for the evidence.

More detail is in [docs/architecture.md](docs/architecture.md).

## Permissions

| Permission | Granted to | Why |
|---|---|---|
| Accessibility | Elgato Stream Deck | Sending ⌃⌥R / ⌃⌥P through System Events, and reading Tella's status-menu items. The plugin and its helper run as child processes of Stream Deck, so macOS attributes both to Stream Deck. |

No network access, no Screen Recording permission, and no Automation permission for Tella itself.

## Build from source

You need Node 20 or later, the Xcode Command Line Tools (`swiftc`, `lipo`), and Python 3 with Pillow (only for regenerating icons).

```bash
cd plugin
npm install
npm test          # unit tests (controller logic, view model, titles)
npm run icons     # optional: regenerate key art into the .sdPlugin/imgs folder
npm run pack      # builds the Swift helper + JS bundle, validates, writes dist/*.streamDeckPlugin
```

Stream Deck won't reinstall a plugin with the same version number, so bump `Version` in `plugin/com.local.tellarecorder.sdPlugin/manifest.json` before installing a new build.

For quick iteration, `npx streamdeck dev` turns on developer mode, and `npx streamdeck restart com.local.tellarecorder` reloads the plugin after you copy a new `bin/plugin.js` into the installed plugin folder.

## Testing

See [docs/testing.md](docs/testing.md) for the full test matrix and its results:
- unit tests,
- a live harness that drives the real Tella app,
- hardware checks.

## Project layout

```
release/TellaRecorder.streamDeckPlugin   installer (v1.0.3)
plugin/
  com.local.tellarecorder.sdPlugin/      plugin folder: manifest, images (bin/ is built)
  src/core.js                            state reader, command queue, view model, titles
  src/plugin.js                          Stream Deck SDK wiring, rendering, pulse animation
  helper/tellastate.swift                Accessibility state reader (universal binary)
  scripts/                               helper build, icon generator, bundle smoke test
  test/core.test.js                      unit tests
  test/live.mjs                          live harness against the real Tella app
probe/                                   the one-off tools used to investigate Tella's Accessibility tree
existing_commands/                       the original Terminal-based scripts and title artwork
docs/                                    state detection, architecture, testing, original brief
```

## Known limitations

- **macOS only**: Windows isn't supported. The plugin depends on macOS Accessibility and `osascript`.
- **UI-dependent detection**: state comes from Tella's menu-bar menu, so a future Tella release that renames or removes those items could break it. The keys would then show grey/neutral icons rather than guessing.
- **Shortcuts are fixed**: the plugin sends ⌃⌥R / ⌃⌥P. If you change Tella's shortcuts, change `COMMANDS` in `plugin/src/core.js` to match.
- **Just after launch**: right after Tella starts, it may briefly ignore its global shortcuts. The plugin reports this as a failed start (⚠) instead of showing a recording that isn't happening.
- **Countdown taps**: a press during the countdown or while Tella is finishing a recording is refused (⚠), because the shortcut's effect at those moments hasn't been verified.

See [CHANGELOG.md](CHANGELOG.md) for version history.

## License

[MIT](LICENSE) © 2026 Everyday With AI. You're free to use, modify and share it. Issues and pull requests are welcome.
