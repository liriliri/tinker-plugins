# tinker-sound-effect

A local text-to-sound-effect plugin for [TINKER](https://github.com/liriliri/tinker), powered by [audio.cpp](https://github.com/0xShug0/audio.cpp) via `audiocpp-static`.

![Screenshot](https://raw.githubusercontent.com/liriliri/tinker-plugins/master/packages/tinker-sound-effect/screenshot.png)

## Features

- **Local SFX generation** with Stable Audio 3 Small SFX (Q8 / F16 GGUF)
- **English text prompts** with optional negative prompt
- **Duration control** (1–30s) for each generation
- **Auto model download** via Downloader into `~/.tinker/models/` when missing
- **Generation queue** with WaveSurfer preview, play, and save as WAV
- **MCP tools** `list_models`, `download_model`, `generate`, `list_audios`, and `cancel_generate` for agent / CLI automation

## Installation

Download and install TINKER from `https://tinker.liriliri.io/`, then run `npm i -g tinker-sound-effect`.

## Usage

1. Describe a sound in English (e.g. “A wooden door creaks open slowly in a quiet hallway”)
2. Optionally set a negative prompt, duration, model, and download source
3. Click **Generate** — missing models start downloading automatically
4. Preview queued results in the audio list; save WAV when ready

Prompts work best in English. Runtime data lives in `~/.tinker/tinker-sound-effect/` (logs / outputs). Models are shared under `~/.tinker/models/`.
## MCP

The plugin exposes MCP tools so agents can drive it from the Tinker CLI:

```bash
tinker tools tinker-sound-effect
tinker call tinker-sound-effect --tool list_models
tinker call tinker-sound-effect --tool generate --args '{"text":"A wooden door creaks open slowly in a quiet hallway","duration_sec":5}'
```

- `list_models` — models with install status
- `download_model` — queue a model download (needs the Tinker downloader plugin)
- `generate` — generate a WAV from an English prompt and return the file path
- `list_audios` — sound effects generated in the current session
- `cancel_generate` — cancel the running generation

