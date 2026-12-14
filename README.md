# Tool board maker

An app for designing 3D-printable tool boards (shadow boards) for work stations. It runs as a Windows program, as an app you install on a phone, tablet or computer, or in a web browser.

You photograph a tool lying on a light panel or a sheet of paper. The app straightens the photo, traces the tool's outline at true size, and saves it to a shape library. You then lay saved shapes out on a board, add finger holes and labels, and export an STL to print. Boards bigger than your printer bed are split into pieces that lock together with dovetail joints.

It comes in three versions, all built from the same source:

| Version | Best for | Where your data is kept |
| --- | --- | --- |
| **Windows desktop app** (portable `.exe`) | A PC at the bench, or carried on a USB stick, with the library kept as real files you can see and back up | A folder next to the `.exe`: one file per shape and board, plus a photo of every tool |
| **Installable app** | Phones and tablets, so you can take photos where the tools are; also installs on a desktop | Storage on that device |
| **Browser** (`index.html`) | Trying it without installing anything, or the Claude artifact | Browser storage (or your Claude account in the artifact) |

There is no server. All three work without an account.

## Download and run

### Windows desktop app (portable .exe)

1. Open the [latest release](https://github.com/gavinzintel-arch/Tool-Board/releases/latest) and, under **Assets**, download **Tool-Board-Maker-<version>-portable.exe**.
2. Put the `.exe` in its own folder that you can write to, such as `Documents\Tool Board Maker`, the Desktop or a USB stick (not straight into `Program Files`).
3. Double-click it. It's a single file and doesn't install anything.
4. The `.exe` isn't code-signed, so the first time Windows SmartScreen may say "Windows protected your PC". Choose **More info**, then **Run anyway**.

Your shapes, tool photos, boards and settings are saved in a `Tool Board Maker Data` folder that appears next to the `.exe`. To move to another PC, or to back up, copy the `.exe` and that folder together. While it runs, it unpacks itself into the Windows temp folder.

If you'd rather install it with a Start menu shortcut, download **Tool-Board-Maker-Setup-<version>.exe** from the same release instead. The installed version keeps its library in `Documents\Tool Board Maker`.

The desktop app works offline. Exports (STL, SVG, DXF and the library backup) open a normal **Save as** window, starting in the library's `exports` folder. **Copy DXF** becomes **Save DXF** and writes a `.dxf` file.

### Installable app (phone, tablet or computer)

1. Open <https://gavinzintel-arch.github.io/Tool-Board/> in your browser.
2. Install it:
   - **Android (Chrome):** menu ⋮ → **Install app** (or **Add to Home screen**).
   - **iPhone and iPad (Safari):** Share → **Add to Home Screen**.
   - **Windows, Mac or Linux (Chrome or Edge):** the install icon at the right end of the address bar.
3. Open it from your home screen or app list.

It opens in its own window with no browser bars and works offline, including the 3D preview. On a phone, **Choose the photo** on the Capture tab offers the camera, so you can photograph the tools on the light panel and trace them on the spot. Updates arrive the next time you open it with a connection.

To try it locally, serve the folder over HTTP (an installable app can't run from a `file://` address), for example `python3 -m http.server` in the repository root and then open <http://localhost:8000/app/>.

### Browser version

Download `index.html` from this repository (or open the live version as a Claude artifact: <https://claude.ai/artifact/2NC3Eeut3FbrFhGmNrBGqa>) and open it in a desktop browser (Chrome, Edge, Firefox or Safari). It needs an internet connection, because it loads three.js (for the 3D preview) and the Inter and Space Grotesk fonts from public CDNs.

## Where your data is stored

- **Windows desktop app:** in a library folder. The Library tab shows it with **Open folder** and **Change folder…** buttons.
  - **Portable `.exe`:** `Tool Board Maker Data\Library` next to the `.exe`. Its settings file (`config.json`) and the app's own cache sit in `Tool Board Maker Data` too. If you pick another folder on the same drive as the `.exe`, it is remembered relative to the `.exe`, so it still works when the USB stick gets a different drive letter.
  - **Installed version:** `Documents\Tool Board Maker`.

  The library folder holds:

  | Path | Contents |
  | --- | --- |
  | `shapes\<id>.json` | One file per saved shape: the traced outline in mm, name, clearance, depth and the background it was captured on. |
  | `images\<name>_<id>.jpg` | A colour photo of each tool, cropped from the straightened picture when the shape was saved. It is shown on the shape's Library card and deleted with the shape. |
  | `boards\<id>.json` | One file per board layout. |
  | `prefs.json` | Settings: background presets, calibration, defaults, print bed. |
  | `exports\` | Default place for exported STL, SVG and DXF files. |

  To back up, copy the whole folder. To move the library (for example to OneDrive, Dropbox or a network drive so two PCs share it), choose **Change folder…**: an empty folder gets a copy of the current library, and a folder that already has a library is opened as it is. Don't run the app on two PCs against the same folder at the same moment.
- **As a Claude artifact:** shapes, boards and settings are saved to your Claude account, so they follow you between devices. Anything saved in the browser before account storage loaded is copied across automatically.
- **Browser version and installable app:** they are saved in the browser's `localStorage` (keys starting with `tbm.`) on that device. Clearing site data, or uninstalling the app, removes them, so use **Back up library (.json)** on the Library tab to keep a copy, and **Restore** to load it back. A backup made here restores into the desktop app too, and the other way round. Tool photos are kept only by the desktop app.

## Files in this repository

| File | What it is |
| --- | --- |
| `src.html` | The app source: HTML, CSS and JavaScript in one file. Edit this one. |
| `index.html` | The built browser version. Generated by `build.py`; don't edit it by hand. |
| `app/` | The installable app (PWA): `index.html`, `three.min.js` and `sw.js` are generated by `build.py`; `manifest.webmanifest` and `icons/` are edited by hand. |
| `desktop/` | The Windows desktop app (Electron): `main.js` keeps the library in a folder, `preload.js` connects it to the page, `package.json` holds the build settings. |
| `build.py` | Builds `index.html` and `app/` from `src.html`. |
| `sw.template.js` | The offline cache (service worker) for the installable app. `build.py` stamps a version into it and writes `app/sw.js`. |
| `.github/workflows/` | `pages.yml` publishes `app/` to GitHub Pages; `desktop.yml` builds the Windows `.exe` files and publishes them as a release. |
| `vendor/earcut/` | [earcut](https://github.com/mapbox/earcut) 2.2.4 by Mapbox (ISC license), used to triangulate polygons for the STL. |
| `vendor/three/` | [three.js](https://threejs.org) r128 (MIT license), bundled into the installable and desktop apps so the 3D preview works offline. |

## Building

### Browser version and installable app

```sh
python3 build.py
```

Python 3.6 or newer, no extra packages. It pastes the earcut library into `src.html` in place of the `/*EARCUT*/` placeholder and writes:

- `index.html`, the browser version;
- `app/index.html`, the same page with the app manifest and offline cache added and three.js loaded from `app/three.min.js` instead of the CDN;
- `app/three.min.js` and `app/sw.js`. The cache name in `sw.js` changes whenever the page changes, so installed copies pick up the update.

Run it after every change to `src.html` and commit `index.html` and `app/` with it. Pushing to `main` republishes the installable app through the **Installable web app** workflow.

### Windows desktop app

The desktop app is [Electron](https://www.electronjs.org) wrapped around `app/index.html`. When it runs inside the desktop app, the page finds `window.tbmDesktop` (set up by `desktop/preload.js`) and switches its storage from the browser to the library folder.

GitHub builds it for you: the **Windows desktop app** workflow runs on every pull request and push that touches the app, and the `.exe` files can be downloaded from the run's **Artifacts**. A push to `main` also publishes them as a release tagged with the `version` in `desktop/package.json`; raise that number for each new release.

To build or run it yourself (Node.js 20 or newer):

```sh
python3 build.py
cd desktop
npm ci
npm start          # run it in a window
npm run dist       # make the installer and portable .exe in desktop/dist/
```

`npm run dist` works on Windows, and also on Linux and macOS without Wine.

## How to use it

The app has three tabs: **Capture**, **Library** and **Board**.

### 1. Capture a tool

1. **Set up the shot.** Lay the tools flat on the light panel or on a sheet of paper. Shoot straight down from as far away as you can and zoom in a little, so tall tools don't look bigger than they are. The whole white area must be in the frame.
2. **Pick the background size** under *White background size*:
   - **Light panel:** 550 × 550 mm (the measured lit area of the panel). This is the default.
   - **Paper:** Letter, Legal, Tabloid, A4 and A3.
   - **Custom:** type a width and height and press **Save as preset**. For a light panel, measure only the lit area, edge to edge.
3. **Choose the photo.** The app finds the four corners of the white area by itself. If a handle is off, drag it onto the corner; a zoom view helps place it exactly. **Auto-find corners** runs the search again.
4. **Check the outlines.** The straightened view shows the photo at true scale with each traced tool. Adjust if needed:
   - **Darkness cut-off** / **Auto cut-off:** how dark a pixel must be to count as tool.
   - **Ignore shadows (paper):** turns on by itself for paper sizes. Tool shows in green and ignored shadow in orange. If a shadow still gets in, slide the cut-off left until orange covers it.
   - **Edge smoothing**, **Ignore border** and **Smallest part:** clean up jagged edges, the background's border and specks.
   - **Default clearance (offset)** and **Default pocket depth:** starting values for new shapes. Both can be changed per tool later.
5. **Calibrate the scale (recommended once per background).** Each outline shows its tip-to-tip length. Type the tool's real length into **Real length** and press **Calibrate scale**. Every outline is corrected, and the correction is saved for that background preset, so later photos on the same background use it too. Measure the straight-line distance between the two points farthest apart (for a wrench, end to end).
6. **Save.** Tap outlines in the picture to tick or untick them, name each one, and press **Save checked to library**. The library keeps the exact traced outline; clearance is added only when the shape is placed on a board.

### 2. Manage the library

The Library tab shows every saved shape at real size, with its length, clearance and pocket depth.

- **Fix size:** type a shape's real length and press **Fix size** to rescale it without taking a new photo. Use this for shapes captured before calibration.
- **Back up library (.json)** and **Restore:** save and reload the whole library as a file.

### 3. Design the board

1. **Board settings:** name, width, height, thickness and edge margin. **New board** and **Delete board** manage several saved boards.
2. **Add tools** from the library list. Drag them into place, or use **Auto-arrange**, then **Shrink board to fit**.
3. **Select a tool** to edit it:
   - **Sinks into board:** pocket depth for that tool. Each tool, hole and slot has its own depth, capped so at least 1 mm of floor remains.
   - **Rotation:** −90°, −15°, −1°, +1°, +15°, +90° buttons, a slider, or an exact angle.
   - **Clearance mm**, **Flip**, **Duplicate** and **Remove**.
4. **Finger holes and slots:** choose **Round hole** or **Slot**, set the width (and length for a slot), and press **Add finger hole**. If a tool is selected first, the hole is attached to it and moves and rotates with it.
5. **Labels:** select a tool and press **Add name label**, or type text and press **Add label**. Labels can be **Recessed** into the board or **Raised** above it, with their own text height and depth. Keep text about 6 mm tall or more so the letters print cleanly.
6. **Print bed:** set the bed width and depth (default 325 × 325 mm), turn **Dovetail joints between pieces** on or off, and set **Joint clearance** (0.3 mm to start) and **Dovetail size**. When the board is bigger than the bed, blue seam lines and dovetails appear, and each piece is named A1, A2, B1 and so on. Seams and dovetails are moved away from pockets where there is room. If a seam still crosses a pocket, the app warns you, and you can drag the tool off the blue line.

**Keyboard shortcuts on the Board tab:** arrow keys nudge 1 mm (Shift for 10 mm), `[` and `]` rotate 1° (Shift for 15°), `R` rotates 90°, `Delete` removes the selection.

In the board view, the shaded area is the pocket including clearance and the dark line is the traced tool. Pockets that overlap merge into one cavity.

### 4. Export

- **Export STL:** a binary STL of the board, in millimetres, with a 3D preview. A board that fits the bed exports as one STL. A board split into pieces exports as one `.zip` with an STL per piece, named after the piece.
- **Export SVG (1:1):** the outlines at true size. Print it at 100% scale and lay the tools on it to check the fit before printing the board.
- **Copy DXF:** copies a DXF of the outlines (units: mm) to the clipboard. Paste it into a text file named `board.dxf`. It is a copy button rather than a download because the Claude artifact viewer doesn't allow `.dxf` downloads.

## Features

- **Photo to true-size outline:** perspective correction from the four corners of a known-size background, with automatic corner finding and draggable handles with a zoom view.
- **Background presets:** 550 × 550 mm light panel, Letter, Legal, Tabloid, A4, A3, and your own saved sizes.
- **Shadow rejection on paper:** separates the dark tool from the lighter gray shadow around it.
- **Scale calibration:** correct the scale from one tool's known length, saved per background.
- **Shape library:** exact traced outlines at real size, with per-shape clearance and pocket depth, **Fix size** rescaling, and JSON backup and restore.
- **Three versions:** browser, installable offline app for phones and desktops, and a Windows `.exe` that keeps the library, boards and tool photos as files in a folder.
- **Board layout:** drag, 1° rotation, flip, duplicate, auto-arrange and shrink to fit.
- **Per-tool pocket depth**, capped to leave at least 1 mm of floor.
- **Finger holes and slots**, optionally attached to a tool.
- **Raised or recessed text labels.**
- **Bed-size tiling** with dovetail joints, a joint clearance setting, and seams placed away from pockets where possible.
- **Exports:** watertight binary STL (or a zip of STLs, one per piece), 1:1 SVG, and DXF via the clipboard.

## How outlines are measured

1. The photo is warped so the four corner handles map onto a rectangle of the background's real size, giving a known number of pixels per millimetre.
2. Corner finding places the background's edge where brightness is halfway between the room and the background, so a faint glow around a light panel isn't counted as panel.
3. The automatic darkness cut-off sits halfway between the tool's darkness and the background's brightness, so backlight glow trims as little as possible off the tool's ends.
4. Each dark region is traced, smoothed and stored in millimetres. The calibration factor for the background, if one is saved, is applied on top.

## Accuracy and testing notes

- On synthetic test photos taken at an angle, outlines on a light panel came out within about 0.4 mm. On paper, a heavy one-sided shadow on a 100 × 25 mm block measured 100.5 × 25.5 mm with shadow rejection on (101.8 × 26.7 mm without it).
- Every STL, including each tiled piece, was checked to be a closed, watertight solid. A 620 × 480 mm board split into 4 pieces; the largest piece, dovetails included, was 322 × 252 mm.
- **First test print:** a wrench about 169.9 mm long was saved as 166.2 mm, 2.2% short. That points to the light panel's lit area being taken as about 6 mm bigger on each side than it really is, from edge glow or a lit frame. In response the corner finder and the darkness cut-off were changed to the halfway thresholds described above, and **Calibrate scale** and **Fix size** were added. The glow couldn't be reproduced in synthetic photos, so it isn't yet confirmed that the threshold change removes the full 2.2%. Calibrating once on the light panel with a tool of known length is the reliable fix.

## Known limits

- **Holes inside a tool are filled solid.** The ring end of a box wrench, for example, becomes part of the pocket rather than leaving a post in the middle.
- **Tall tools look bigger** if the camera is close, because their top surface is nearer the lens. Shoot from as far away as possible and zoom in.
- **The scale depends on the corner handles** sitting exactly on the corners of the white area, particularly on the square light panel.
- **Shapes keep the scale they were saved with.** Changing a preset or calibrating later doesn't change shapes already in the library; use **Fix size** for those.
- **Shadows on paper** are reduced but can still creep in under hard, low-angle light. Soft, overhead light from more than one direction works best.
- **Seams can cross pockets** when a board is too crowded for the seam to move clear. The app warns when this happens.
- **DXF is clipboard-only** in the browser version and installable app. The desktop app saves it as a file.
- **The browser version needs internet** for three.js and the web fonts. The installable app needs it only for the first visit, and the desktop app not at all (without internet it falls back to system fonts).
- **Tool photos are saved only by the desktop app.** The browser and installable app keep outlines only, because browser storage is too small for photos.
- **The desktop app is Windows-only as released.** Electron can also build for macOS and Linux, but no builds are published for them.
- A custom preset saved earlier under the light panel name overrides the built-in 550 × 550 mm size until you save it again with the new numbers.

## License

The app code has no license file yet, so all rights are reserved by the repository owner. earcut is under the ISC license (`vendor/earcut/LICENSE`) and three.js under the MIT license (`vendor/three/LICENSE`). The desktop app bundles Electron, under the MIT license.
