# VC-Logger

A plugin for [Vencord](https://github.com/Vendicated/Vencord) that tracks and logs voice channel activity

Ever wanted to know who joined, left, or moved around in the voice channel you are currently sitting in? VC-Logger silently monitors the voice channel you are actively connected to and provides a neat logs, interactive UI to view the history

## Features

- **Activity Tracking**: Logs when users join, leave, or move between voice channels while you are connected
- **Privacy Focused**: Only tracks activity in the voice channel you are *currently* connected to it does not track channels you aren't in, and all logs are kept strictly locally on your machine
- **Interactive UI**: 
  - Groups logs by voice channels into clean, collapsible accordions
  - **Clickable User Profiles:** Click any username in the logs to open their standard Discord profile popout
  - **Quick Actions:** Easily "Join" or "View" voice channels directly from the log viewer
- **Exporting**: Export your logs to a JSON file for safekeeping
- **Search & Filtering**: Search through your logs by username, action type, or channel name
- **Auto-Cleanup**: Intelligently manages memory by capping logs at 500 entries.


## Installation

1. Make sure you have [Vencord](https://github.com/Vendicated/Vencord) installed from source
2. Clone or download this repository into your `Vencord/src/userplugins/` folder as `VC-logger`
3. Run `pnpm build` in your Vencord directory
4. Restart Discord and enable **VC-Logger** in your Vencord Plugins settings.

## Usage

1. Join any voice channel
2. The plugin will automatically start logging events (Join, Leave, Move In, Move Out) for other users
3. Click the **Log Viewer** button (the list icon) located in your Voice Controls panel at the bottom left next to your mute/deafen buttons
4. View the history You can expand each channel's accordion, click names to see profiles, or clear/export the data. Log recording stops the moment you disconnect from voice.

---
*Note: This plugin only captures voice states provided to your client by Discord when you are in a channel. It does not bypass any Discord limitations or perform unauthorized API requests. All data is transient and kept locally within your client until cleared or Discord restarts*



