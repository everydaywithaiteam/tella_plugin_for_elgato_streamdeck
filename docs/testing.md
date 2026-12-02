# Testing

## Unit tests

```bash
cd plugin && npm test
```

The tests use `node:test` with a fake state helper and a fake command runner, so they need neither Tella nor Stream Deck. There are 11 tests:
- a start is confirmed only after Tella reports `recording`,
- **failed start**: the command runs but Tella never reacts → ⚠, state stays idle,
- **failed start**: `osascript` errors (for example, no Accessibility) → ⚠,
- a start aborted during the countdown → ⚠,
- Tella not running → ⚠, and **no keystroke is sent**,
- **double press**: one command is sent, and the second press returns `busy`,
- pause → resume → pause → stop while paused,
- the Pause key does nothing while idle or counting down,
- unreadable state → the toggle is sent with a brief ✓, and the pulse never appears,
- image view model,
- title view model.

`npm run smoke` loads the bundled `bin/plugin.js` outside Stream Deck to catch module-load errors.

## Live harness

```bash
cd plugin
node test/live.mjs press startStop            # or pauseResume
node test/live.mjs press pauseResume --double # two presses 80 ms apart
```

The harness runs the plugin's real `Controller` with:
- the real `tellastate` helper,
- the real `osascript` commands,
- the running Tella app.

It prints every state transition with timestamps. The only thing it skips is Stream Deck's key-down event.

## Results (2026-12-01, Tella 2.42, Stream Deck 7.6.1, Stream Deck XL)

| Check | Method | Result |
|---|---|---|
| Start | harness + key images in the Stream Deck app | idle → starting → recording in about 4.5 s; red dot → pulsing ring with stop square; Pause key goes from dimmed to lilac |
| Pause / Resume | harness | confirmed in 0.3 s and 0.6 s; Resume triangle ↔ Pause bars |
| Stop while paused | harness | paused → starting (finishing) → idle in about 3.6 s; both keys return to idle |
| Pause / Resume / Stop from **Tella's own toolbar** | Accessibility press on the toolbar | both keys followed within about 1 s, with no Stream Deck press |
| Quick double press | harness `--double` | one command sent, second press ignored |
| Plugin reload while recording | `streamdeck restart` | keys back to recording within 50 ms |
| Failed start, Tella not running | Tella quit | keys grey; press → ⚠, no keystroke sent |
| Failed start, Tella running | happened right after relaunching Tella | Tella ignored ⌃⌥R; plugin showed ⚠ after 3 s and stayed idle |
| Pulse animation | several screenshots taken 300 ms apart | ring brightness changes between frames |
| State labels | key images in the Stream Deck app | Record → Stop / Pause → Resume → Saving → Record |
| Terminal never opens | — | the plugin never invokes Terminal; commands run as background `osascript` |
| Installer | double-click `.streamDeckPlugin` | installs and upgrades in place; the placed keys keep their positions |
| **Physical keys** | pressed by hand on the Stream Deck XL | start, pause, resume and stop all work |

## Not covered

- **Physical ⚠ and ✓ overlays**: the alert and OK overlays on the hardware weren't photographed. They're standard Stream Deck feedback.
- **Long recordings**: finishing after a stop was observed taking up to about 7 s. The stop confirmation waits up to 30 s.
