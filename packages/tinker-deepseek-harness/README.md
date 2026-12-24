# tinker-deepseek-harness

Runs the [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) web UI (`dsh web`) inside [TINKER](https://github.com/liriliri/tinker).

![Screenshot](https://raw.githubusercontent.com/liriliri/tinker-plugins/master/packages/tinker-deepseek-harness/screenshot.png)

## Features

- **Zero-setup start** — checks whether `dsh` is installed and installs `@deepseek-ai/dsh` globally when it is missing
- **Embedded UI** — the DeepSeek Harness browser UI loads in a `webview`, so the harness stays in one window
- **Isolated session** — the web UI keeps its own `persist:dsh` partition, so sign-in survives restarts
- **Lifecycle control** — the server is started on launch and stopped with the plugin window; the toolbar can restart it or open the same URL in the system browser
- **Sign-in in the system browser** — the harness sign-in opens a blank tab and navigates it afterwards, so the plugin captures the real authorization address and hands it to the system browser
- **Native look** — the toolbar is painted with the harness' own design tokens, so it matches the embedded UI in light and dark mode

## Installation

Download and install TINKER from `https://tinker.liriliri.io/`, then run `npm i -g tinker-deepseek-harness`.

## Requirements

Node.js and npm are required, because the plugin installs the harness with `npm install -g @deepseek-ai/dsh`. The `dsh` binary is looked up in `PATH` first and in the global npm prefix afterwards, so a global install that is not on `PATH` is still detected.

## Usage

1. Open the plugin — it checks for `dsh` and installs the harness if needed
2. The local server starts on a free port and the DeepSeek Harness UI loads
3. Use the toolbar to copy the server URL, open it in the system browser, restart the server, or reinstall the harness
