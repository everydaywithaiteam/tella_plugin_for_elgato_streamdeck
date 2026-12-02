# Tella state detection: findings

Tested 2026-12-01 with Tella 2.42 (`tv.tella.Tella`), Elgato Stream Deck 7.6.1, a Stream Deck XL and macOS 27.2.

## Starting point: the original commands

The plugin replaced two Stream Deck keys that opened Terminal to run these scripts (copies are in [`existing_commands/`](../existing_commands/)):

| Script | Underlying command |
|---|---|
| `Tella-StartStop.command` | `osascript -e 'tell application "System Events" to keystroke "r" using {control down, option down}'` |
| `Tella-PauseResume.command` | `osascript -e 'tell application "System Events" to keystroke "p" using {control down, option down}'` |

The rest of each script only closed the Terminal window. Tella registers these keys as global hotkeys in its preferences:
- `KeyboardShortcuts_startStopRecording` = ⌃⌥R (Carbon key code 15, modifiers 6144)
- `KeyboardShortcuts_pauseResumeRecording` = ⌃⌥P (key code 35)

Because they're global, the keystrokes work no matter which app is in front. The plugin runs the same `osascript` lines as background processes.

## Is there a supported interface?

No:
- Tella has no AppleScript dictionary.
- Tella registers a `tella://` URL scheme, but it has no documented commands or state queries, and a registered scheme alone doesn't establish any.

## Accessibility: all three states are readable

Tella's **menu-bar status menu** is exposed through Accessibility, under the app's `AXExtrasMenuBar`. Its items can be read **without opening the menu or changing focus**, and two of them carry stable `AXIdentifier`s:

| Tella state | `statusBarStartStopRecording` | `statusBarPauseResumeRecording` |
|---|---|---|
| **Idle** | "Start Recording", enabled | "Pause Recording", disabled |
| **Countdown / finishing** (transitional) | "Start Recording", **disabled** | "Pause Recording", disabled |
| **Recording** | "Stop Recording", enabled | "Pause Recording", enabled |
| **Paused** | "Stop Recording", enabled | "Resume Recording", enabled |
| Tella not running | — (no process) | — |

Tella's floating recording toolbar is readable too, but the plugin doesn't use it. It's a window with identifier `main`:
- buttons `pause.fill` / `play.fill`,
- a timer text such as `0:09  Paused`.

It only exists while a recording session is open, which makes the menu-bar items the more dependable signal.

## Live results

Another app was in front for every step, and Tella never took focus.

| Step | Trigger | State sequence observed | Latency |
|---|---|---|---|
| Start | ⌃⌥R | idle → starting (3 s countdown) → **recording** | about 4 s including the countdown |
| Pause | ⌃⌥P | **paused** | under 0.5 s |
| Resume | ⌃⌥P | **recording** | about 1 s |
| Pause | Tella toolbar Pause button | **paused** | under 1 s |
| Resume | Tella toolbar Resume button | **recording** | under 1.5 s |
| Stop | Tella toolbar Stop button | starting (finishing) → **idle** | 1–7 s, depending on the recording |
| Quit Tella | — | **not_running** | immediate |
| Relaunch Tella | — | unknown (menu not built yet) → **idle** | under 1 s after launch |

The toolbar buttons were pressed with the Accessibility press action, which does the same thing as a click.

## Permission

Reading the menu and sending keystrokes both need **Accessibility** permission for the process that runs them. For the plugin that's **Elgato Stream Deck**: the Node plugin and the Swift helper are its child processes, so macOS attributes them to Stream Deck.

## Probe tools

The investigation used the throwaway tools in [`probe/`](../probe/):
- `axdump` dumps Tella's Accessibility tree,
- `tellastate` is the first version of the reader,
- `axpress` presses Tella toolbar buttons for testing.
