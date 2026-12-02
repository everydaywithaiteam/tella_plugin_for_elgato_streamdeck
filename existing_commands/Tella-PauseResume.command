#!/bin/bash
# Tella: Pause/Resume recording (sends Control+Option+P)
osascript -e 'tell application "System Events" to keystroke "p" using {control down, option down}'
# Close the Terminal window this script opened
osascript -e 'tell application "Terminal" to close (every window whose name contains "Tella-PauseResume")' >/dev/null 2>&1 &
exit 0
