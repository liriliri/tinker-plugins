# tinker-bg-remover

A background removal plugin for [TINKER](https://github.com/liriliri/tinker), powered by [@imgly/background-removal](https://github.com/imgly/background-removal-js).

![Screenshot](https://raw.githubusercontent.com/liriliri/tinker-plugins/master/packages/tinker-bg-remover/screenshot.png)

## Features

- **Local processing** — the model runs on your machine, no image is uploaded
- **Two cutout modes**
  - **AI cutout** — segmentation model, works on any photo
  - **Green screen** — chroma key for a solid-color backdrop, with soft edges
- **Small & Medium** model sizes
- **Drag & drop** or file picker to load images
- **PNG export** for transparent results
- **Remembered settings** — mode, model size and green screen parameters are restored on the next run
- **Runs in TINKER and in the browser** — the same build works as a desktop plugin and as a web page

## Installation

Play directly in [browser](https://tinker.lirilili.io/plugins/bg-remover), or install via TINKER: download from `https://tinker.lirilili.io/`, then run `npm i -g tinker-bg-remover`.

## Usage

### AI cutout

The segmentation model is not bundled with the plugin. It is fetched from the
imgly CDN on first use (about 84 MB for Small, 167 MB for Medium) and the
plugin shows download progress while it runs.

1. Open an image via drag & drop or the folder button
2. Select model size (Small or Medium)
3. Click "Remove Background"
4. Save the result as PNG

### Green screen

Runs entirely on the CPU, no model download.

1. Open an image via drag & drop or the folder button
2. Switch the mode to "Green Screen"
3. Pick the backdrop color — click the wand to detect it from the border, use
   the color swatch, or pick a pixel straight from the image
4. Adjust the controls if needed
5. Click "Remove Green Screen" to apply the settings
6. Save the result as PNG

The matte is solved per pixel against the local backdrop and subject colors, so
semi-transparent edges such as hair keep their real coverage instead of a
hard cut, and the backdrop color is removed from those edges (no green rim).

| Control | Effect |
| --- | --- |
| Tolerance | how far a color may drift from the key color and still count as backdrop |
| Softness | width of the transition band around the subject |
| Edge color | strength of the foreground color recovery that removes the key cast |
| Spill | removes the key color bleeding into the edge pixels |
| Edge refine | edge-aware smoothing of the matte |
| Shrink / Feather | pull the matte away from the outline, or soften it |
