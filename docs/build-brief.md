# Tella Stream Deck plugin build brief

Build a small, local macOS plugin for my Elgato Stream Deck. I currently use two Stream Deck keys that open Terminal to run commands for the Tella Mac app. Replace those keys with **Start / Stop** and **Pause / Resume** actions that run in the background and change their icons when Tella changes recording state.

## Inputs

- Use my two existing Stream Deck commands or scripts as the starting point. Locate them in my setup, or ask me for their exact contents if you can't find them. Check what each one actually invokes before choosing how to run it.
- Target the Tella and Stream Deck versions installed on my Mac. Tella 2.42 was previously observed, with bundle ID `tv.tella.Tella`. Verify what is installed now.
- Reuse the style of my `tella-start-stop-title.png` and `tella-pause-resume-title.png` if available. Use simple 144 × 144 PNGs and keep the bottom 30% clear for Stream Deck labels.

## Key behavior

| Confirmed Tella state | Start / Stop key | Pause / Resume key |
|---|---|---|
| Idle | Red record dot. Press to start. | Dimmed pause bars. Press does nothing. |
| Recording | Red button with a white stop square. Press to stop. | Lilac pause bars. Press to pause. |
| Paused | Red button with a white stop square. Press to stop. | Lilac play triangle. Press to resume. |
| Temporarily unknown | Neutral icon while the plugin checks again. If state stays unavailable, give brief feedback when sending a verified toggle. | Same behavior. Only send a toggle whose behavior is established for the current setup. |

Use static images that change with state for version one. During a command, give immediate, brief press feedback, then update the icons after reading Tella's state. Command success only confirms that the command ran. If a start fails or times out, show the last freshly confirmed state or the neutral icon and give brief error feedback.

## Build plan

1. **Prove control and detection on this Mac.** Run the existing command logic without opening Terminal, with another app in front. Look first for a supported recorder-state interface. If needed, inspect Tella's macOS Accessibility controls for a dependable distinction between idle, recording, and paused. Check all three states without opening a menu or moving focus just to read status. Record which signals work and how they behave if Tella quits or a recording stops from its own UI. A registered `tella://` scheme alone does not establish which commands or state queries are supported.
2. **Build one plugin with two actions and one shared state reader.** Use the official Stream Deck SDK. Run the verified commands directly in a background process. If the existing scripts ask Terminal to run something, invoke that underlying command instead. Refresh state when a key appears, immediately after a press, and while either key is visible so both keys also follow changes from Tella itself. Serialize commands and ignore duplicate presses while one is pending. Keep any macOS helper small and include it only if the working detection method needs it.
3. **Handle unavailable state honestly.** If the state probe works for only some states, report which ones. Display those states only when verified. For unobservable states, use neutral icons and brief command feedback where the existing toggle is verified. Never infer recording or pause status from press count or a successful process exit. Keep the first version limited to the two recording keys.
4. **Package for local installation.** Deliver the source, a tested `.streamDeckPlugin` installer, and short instructions for installing and assigning both actions. Document any macOS permissions the chosen approach actually needs, plus the evidence used to detect each state.

## Acceptance checks

- Start, pause, resume, and stop from the physical Stream Deck. Verify both icons at each step and confirm that Terminal never opens.
- Stop while paused. Both keys should return to idle once Tella confirms the recording ended.
- Pause, resume, or stop from Tella itself. Where detection is supported, both keys should catch up without a Stream Deck press.
- Check a failed start, a quick double press, and a plugin reload during a test recording. Verify that the plugin avoids double commands and that the icons reflect confirmed state.
- Check that the labels are legible on the physical keys. Report what was verified on hardware and any remaining limits.

## References

- [Elgato Stream Deck SDK key actions](https://docs.elgato.com/streamdeck/sdk/guides/keys/)
- [Packaging an installable Stream Deck plugin](https://docs.elgato.com/streamdeck/cli/commands/pack/)
- [Apple macOS Accessibility API](https://developer.apple.com/documentation/applicationservices/axuielement_h)
