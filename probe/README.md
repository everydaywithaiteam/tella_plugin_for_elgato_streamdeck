# Probe tools

One-off tools used to investigate Tella's Accessibility tree before building the plugin. They aren't part of the plugin.

| Tool | Purpose |
|---|---|
| `axdump.swift` | Dumps Tella's windows and menu-bar extras with role, title, value, identifier and enabled state. `./axdump [depth]` |
| `tellastate.swift` | First version of the state reader (one JSON line). The plugin's version is in `plugin/helper/`. |
| `axpress.swift` | Presses a button in Tella's recording toolbar by identifier (`pause.fill`, `play.fill`) or index (`#0` = stop). Used to test the "change from Tella's own UI" case. |

Build one with `swiftc -O axdump.swift -o axdump`. Whatever runs it (for example your terminal app) needs Accessibility permission.
