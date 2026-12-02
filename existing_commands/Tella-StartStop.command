#!/bin/bash
# Tella: Start/Stop recording (sends Control+Option+R)
osascript -e 'tell application "System Events" to keystroke "r" using {control down, option down}'
# Close the Terminal window this script opened
osascript -e 'tell application "Terminal" to close (every window whose name contains "Tella-StartStop")' >/dev/null 2>&1 &
exit 0
