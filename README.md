# Tool board maker

An app for designing 3D-printable tool boards (shadow boards) for work stations. It runs as a Windows program, as an app you install on a phone, tablet or computer, or in a web browser.

You photograph a tool lying on a light panel or a sheet of paper. The app straightens the photo, traces the tool's outline at true size, and saves it to a shape library, sorted into folders such as one per station. You then lay saved shapes out on a board by hand, or let the app **auto-generate** a board from a folder or from any tools you pick: it packs them onto a board sized to fit, adds a finger hole for each tool, name labels and a station or workcell label. Then you export an STL to print. Boards bigger than your printer bed are split into pieces that lock together with dovetail joints.

It comes in three versions, all built from the same source:

| Version | Best for | Where your data is kept |
| --- | --- | --- |
| **Windows desktop app** (portable `.exe`) | A PC at the bench, or carried on a USB stick, with the library kept as real files you can see and back up | A folder next to the `.exe`: one file per shape and board, plus a photo of every tool |
| **Installable app** | Phones and tablets, so you can take photos where the tools are; also installs on a desktop | Storage on that device |
| **Browser** (`index.html`) | Trying it without installing anything, or the Claude artifact | Browser storage (or your Claude account in the artifact) |

There is no server. All three work without an account.

## Download and run

### Windows desktop app (portable .exe)

1. Open the [latest release](https://github.com/gavinzintel-arch/Tool-Board/releases/latest) and, under **Assets**, download `Tool-Board-Maker-<version>-portable.exe`. Test versions are published as betas: they're marked **Pre-release** on the [releases page](https://github.com/gavinzintel-arch/Tool-Board/releases) and aren't the latest release until a final version follows.
2. Put the `.exe` in its own folder that you can write to, such as `Documents\Tool Board Maker`, the Desktop or a USB stick (not straight into `Program Files`).
3. Double-click it. It's a single file and doesn't install anything.
4. The `.exe` isn't code-signed, so the first time Windows SmartScreen may say "Windows protected your PC". Choose **More info**, then **Run anyway**.

Your shapes, tool photos, boards and settings are saved in a `Tool Board Maker Data` folder that appears next to the `.exe`. To move to another PC, or to back up, copy the `.exe` and that folder together. While it runs, it unpacks itself into the Windows temp folder.

If you'd rather install it with a Start menu shortcut, download `Tool-Board-Maker-Setup-<version>.exe` from the same release instead. The installed version keeps its library in `Documents\Tool Board Maker`.

The desktop app works offline. Exports (STL, SVG, DXF and the library backup) open a normal **Save as** window. It starts in the library's `exports` folder the first time, and after that in the folder you last saved to. **Copy DXF** becomes **Save DXF** and writes a `.dxf` file.

### Installable app (phone, tablet or computer)

1. Open <https://gavinzintel-arch.github.io/Tool-Board/> in your browser.
2. Install it:
   - **Android (Chrome):** menu ⋮ → **Install app** (or **Add to Home screen**).
   - **iPhone and iPad (Safari):** Share → **Add to Home Screen**.
   - **Windows, Mac or Linux (Chrome or Edge):** the install icon at the right end of the address bar.
3. Open it from your home screen or app list.

It opens in its own window with no browser bars and works offline, including the 3D preview. On a phone, the file button in the **Photo** card on the Capture tab offers the camera, so you can photograph the tools on the light panel and trace them on the spot. Updates arrive the next time you open it with a connection; on a slow one it opens the saved copy after 4 seconds.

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
  | `shapes\<id>.json` | One file per saved shape that isn't in a folder: the traced outline in mm, name, clearance, depth and the background it was captured on. |
  | `shapes\<folder>\<id>.json` | Shapes in a tool folder. Each folder in the app is a subfolder here, so you can also sort shapes by moving their files between subfolders in Explorer while the app is closed. |
  | `images\<name>_<id>.jpg` | A colour photo of each tool, cropped from the straightened picture when the shape was saved. It is shown on the shape's Library card and deleted with the shape. |
  | `boards\<id>.json` | One file per board layout. |
  | `prefs.json` | Settings: background presets, calibration, camera profiles (lens calibration), defaults, print bed. |
  | `exports\` | First place offered for exported STL, SVG and DXF files. |

  If the library folder can't be found (for example an unplugged USB stick), the app asks whether to try again or use the default folder this time. Files it can't read are skipped and listed, and a damaged `prefs.json` is kept as `prefs.unreadable.json`.

  To back up, copy the whole folder. To move the library (for example to OneDrive, Dropbox or a network drive so two PCs share it), choose **Change folder…**: an empty folder gets a copy of the current library, and a folder that already has a library is opened as it is. Don't run the app on two PCs against the same folder at the same moment.
- **As a Claude artifact:** shapes, boards and settings are saved to your Claude account, so they follow you between devices. Anything saved in the browser before account storage loaded is copied across automatically.
- **Browser version and installable app:** they are saved in the browser's `localStorage` (keys starting with `tbm.`) on that device. Clearing site data, or uninstalling the app, removes them, so use **Back up library (.json)** on the Library tab to keep a copy, and **Restore** to load it back. A backup made here restores into the desktop app too, and the other way round. **The backup holds your shapes (with their folders), boards and cameras,** not tool photos or other settings such as background presets and saved scale corrections. If the browser's storage fills up, the app says so and keeps the unsaved work open so you can back it up. Tool photos are kept only by the desktop app, where copying the library folder backs up everything.

## Files in this repository

| File | What it is |
| --- | --- |
| `src/` | The app source. Edit these files: `index.html` (the page, with placeholders for the styles and script), `styles.css`, and the script modules in `src/js/` (see below). |
| `index.html` | The built browser version. Generated by `build.py`; don't edit it by hand. |
| `app/` | The installable app (PWA): `index.html`, `three.min.js` and `sw.js` are generated by `build.py`; `manifest.webmanifest` and `icons/` are edited by hand. |
| `desktop/` | The Windows desktop app (Electron): `library.js` reads and writes the library folder, `main.js` runs the app window and connects `library.js` to the page through `preload.js`, `package.json` holds the build settings. |
| `build.py` | Builds `index.html` and `app/` from `src/`. |
| `tests/` | Automated tests: `unit/` (one file per module, in Node) and `e2e/` (the built pages in Chromium and the desktop app in Electron). |
| `package.json` | Only for the tests (Playwright). The app itself has no npm dependencies. |
| `sw.template.js` | The offline cache (service worker) for the installable app. `build.py` stamps a version into it and writes `app/sw.js`. |
| `.github/workflows/` | `pages.yml` publishes `app/` to GitHub Pages; `desktop.yml` builds the Windows `.exe` files and publishes them as a release; `tests.yml` runs the tests on every pull request and push to `main`; `release-notes.yml` copies the notes in `CHANGELOG.md` onto the GitHub releases (with `.github/scripts/release-notes.js`). |
| `CHANGELOG.md` | What each version changed. |
| `calibration-plate/` | The calibration plate's STL, ready to print. The app can also export it. |
| `docs/` | [`lens-calibration.md`](docs/lens-calibration.md), the step-by-step guide to setting up a new camera, with a diagram of every shot in `lens-shots/`. `make-shot-diagrams.js` redraws those diagrams from the app's own code. |
| `vendor/earcut/` | [earcut](https://github.com/mapbox/earcut) 2.2.4 by Mapbox (ISC license), used to triangulate polygons for the STL. |
| `vendor/three/` | [three.js](https://threejs.org) r128 (MIT license), bundled into the installable and desktop apps so the 3D preview works offline. |

## Building

### Browser version and installable app

```sh
python3 build.py
```

Python 3.6 or newer, no extra packages. It joins `src/index.html`, `src/styles.css` and the script modules into one page, pastes the earcut library in place of the `/*EARCUT*/` placeholder and writes:

- `index.html`, the browser version;
- `app/index.html`, the same page with the app manifest and offline cache added and three.js loaded from `app/three.min.js` instead of the CDN;
- `app/three.min.js` and `app/sw.js`. The cache name in `sw.js` changes whenever the page changes, so installed copies pick up the update.

Run it after every change in `src/` and commit `index.html` and `app/` with it (`python3 build.py --check` tells you if you forgot; the **Tests** workflow checks it too). Pushing to `main` republishes the installable app through the **Installable web app** workflow.

### Source modules

The script is split into modules in `src/js/`, one per part of the app. `build.py` joins them, in the order listed in `src/modules.txt`, inside a single `<script>` block, so the built page is still one self-contained file. All modules share that one scope: a module can use anything an earlier module defines, and functions can be called from any module.

| Module | What it does |
| --- | --- |
| `core.js` | Small helpers: `$`, `esc`, `uid`, `r2`, `toast`. |
| `geometry.js` | Image and geometry maths: thresholds, convex hull, homography, outline tracing and simplifying. |
| `storage.js` | The storage adapters: browser `localStorage`, Claude account storage, and the desktop app's library folder (`window.tbmDesktop`). |
| `ui.js` | Saving files (download, Claude downloads or the desktop app's save dialog) and switching tabs. |
| `presets.js` | Background size presets and scale calibration. |
| `calplate.js` | The calibration plate: its STL, and finding one or several plates in a photo (hole centres and the fitted homography). |
| `lens.js` | Lens calibration maths: the distortion model, fitting it to plate photos, correcting a photo, and the guided shot list with its checks and diagrams. |
| `reflective.js` | Shiny tools: spotting a reflective tool, tracing the outer edge of its grey halo, and filling grey notches in matte tools. |
| `capture.js` | Capture tab: loading a photo, taking out the lens distortion, finding the background corners, straightening, tracing the tools, saving outlines. |
| `cameras.js` | Cameras tab: the camera library, the camera picker on the Capture tab, and the quick and guided calibration steps. |
| `library.js` | Library tab: tool cards, search, backup and restore. |
| `folders.js` | Tool folders, picking tools, and the sources for auto-generate. |
| `board.js` | Board tab: boards, items (tools, finger holes, labels), moving, rotating, placing. |
| `autogen.js` | Auto-generate: turning tools, finger holes, name labels and packing the board. |
| `board-labels.js` | Tool labels on/off and the station label. |
| `board-canvas.js` | Drawing the board, dragging and the selected item's settings. |
| `board-view.js` | The Board tab's two layouts: **Board view** (settings beside the selected tool, rotate handle, board kept on screen) and **Classic**. |
| `model.js` | Pocket outlines and depths for the solid model. |
| `tiling.js` | Splitting a board into print-bed tiles with dovetail joints. |
| `mesh.js` | Building the watertight STL mesh of each tile. |
| `export.js` | STL (zip for several tiles), SVG and DXF export. |
| `preview3d.js` | The 3D preview. |
| `main.js` | Starts the app. |

To add a module, create the file in `src/js/` and add it to `src/modules.txt` after the modules it needs at load time.

### Tests

```sh
npm ci                                   # once: installs Playwright
npx playwright install chromium          # once
npm run test:unit                        # Node only, a few seconds
npm run test:e2e                         # the built pages in Chromium
```

`tests/unit/` has test files for most modules, plus the desktop app's library folder and the release notes; the Capture and Cameras tabs, the board drawing and the 3D preview are covered by `tests/e2e/`. The unit tests load the modules from `src/js/` into Node with a stand-in for the page, so they test the source directly, without building. `tests/e2e/` opens the built `index.html` and `app/index.html` in Chromium and runs a whole job: a generated photo of tools on a light panel is traced at true size, saved to the library, packed into a board and exported as a watertight STL; a board bigger than the print bed is tiled; the desktop app's storage is checked with a stand-in library folder; and the installable app is checked to work offline. `tests/e2e/desktop.test.js` starts the real desktop app in Electron (after `npm ci` in `desktop/`; on Linux without a display, run it under `xvfb-run`) and is skipped if Electron is not installed.

### Windows desktop app

The desktop app is [Electron](https://www.electronjs.org) wrapped around `app/index.html`. When it runs inside the desktop app, the page finds `window.tbmDesktop` (set up by `desktop/preload.js`) and switches its storage from the browser to the library folder.

GitHub builds it for you: the **Windows desktop app** workflow runs on every pull request and push that touches the app, and the `.exe` files can be downloaded from the run's **Artifacts**. A push to `main` also publishes them as a release tagged with the `version` in `desktop/package.json`, but only when that version is new: one that is already released is left as it is, so raise the number for each release.

To build or run it yourself (Node.js 22.12 or newer):

```sh
python3 build.py
cd desktop
npm ci
npm start          # run it in a window
npm run dist       # make the installer and portable .exe in desktop/dist/
```

`npm run dist` works on Windows, and also on Linux and macOS without Wine.

## How to use it

The app has three main tabs, **Capture**, **Library** and **Board**, and a **Cameras** tab for setting up a camera once. You can design boards by hand (sections 1, 2 and 4) or auto-generate them (section 3).

### Calibration plate (recommended for the light panel)

The most accurate way to set the scale is a **calibration plate**: a flat, opaque 140 × 100 × 2 mm plate with 35 holes on an exact 20 mm grid (7 × 5). The hole in one corner is bigger (9 mm instead of 5 mm), so the app can tell which corner is which.

1. **Get the STL:** press **Download plate STL** on the Capture tab, or download [`calibration-plate/calibration-plate-140x100mm-v1.stl`](calibration-plate/calibration-plate-140x100mm-v1.stl) from this repository.
2. **Print it** in black or another dark, opaque filament at **100% infill**, flat on the bed. Hold it over the lit panel: only the holes should glow. Light shining through the plastic can stop the app finding it.
3. **Check it** with calipers: the centres of the corner holes should be 120 mm apart on the long side and 80 mm on the short side. The app trusts these distances, so the plate is only as accurate as your printer's XY axes.
4. **Use it:** lay the plate in a corner of the panel, clear of the tools, and leave it there for every photo. Either side can face up, and it can lie at any angle.

When a photo is opened, the app looks for the plate. If it finds it, the Capture tab says so (for example *Plate found: 35 holes, fitted to within 0.02 mm*), the holes are circled in red in the photo view, and the plate is outlined in blue in the straightened view. The scale and the straightening then come from the plate's hole centres, and the corner handles only mark the area to trace. Glow from the panel makes each hole look bigger but leaves its centre where it is, so glow doesn't change the scale. While the plate is in use it is never traced as a tool. A saved **Calibrate scale** correction is not applied to photos with the plate in them.

To go back to the corner handles, untick **Use the plate when it's in the photo** (the plate is then traced like any other dark object, so untick its outline before saving). Photos without the plate work as before.

If the plate and the background size disagree by more than 2%, the app says so under **Calibration plate**. One of the two is wrong: check the plate with calipers and measure the lit area.

### Lens calibration and the camera library (once per camera)

The plate fixes scale and perspective, but not the lens's own bending of straight lines near the edges of the frame. The **Cameras** tab measures that once per camera and keeps the result as a named camera. On the Capture tab, pick it under **Camera used** and every new photo has the lens distortion taken out before the plate and outlines are measured.

- **Quick: one photo, several plates** is for a camera on a fixed mount. Lay four to six plates flat on the panel, one in each corner of the camera's view and one in the middle, and take one photo.
- **Guided: 12 photos, one plate** is for a handheld camera or phone. The app shows a picture of each shot (corners, edges, tilted, close-up) and checks each photo as you add it, saying what to fix if it isn't right.

Then press **Calibrate**, check the average error (under about 1 pixel is good), name the camera and **Save camera**. If the result says it's not reliable near the edges, add shots in the corners it names first. The full walk-through, with a diagram of every shot, is in **[docs/lens-calibration.md](docs/lens-calibration.md)**.

### 1. Capture a tool

1. **Set up the shot.** Lay the tools flat on the light panel or on a sheet of paper. Shoot straight down from as far away as you can and zoom in a little, so tall tools don't look bigger than they are. The whole white area must be in the frame.
2. **Pick the background size** under *White background size*:
   - **Light panel:** 550 × 550 mm. This is the default. If your panel is a different size, measure only the lit area, edge to edge, type the numbers in while **Light panel** is picked and press **Save as preset**, which updates the Light panel preset. Without the calibration plate this size sets the scale, so a panel that is really 570 mm makes every tool about 3.5% too small.
   - **Paper:** Letter, Legal, Tabloid, A4 and A3.
   - **Custom:** for any other background, pick **Custom size**, type a width and height and press **Save as preset**. For another light panel, use a custom size too, or change the Light panel preset. **Ignore shadows (paper)** stays off for custom sizes, so tick it if yours is paper.
3. **Choose the photo** with the file button in the **Photo** card. Under **Camera used**, pick the camera that took it if you've calibrated it (see above). If the calibration plate is in the photo, the app uses it to set the scale (see above). The app finds the four corners of the white area by itself. If a handle is off, drag it onto the corner; a zoom view helps place it exactly. **Auto-find corners** runs the search again.
4. **Check the outlines.** The straightened view shows the photo at true scale with each traced tool. Adjust if needed:
   - **Darkness cut-off** / **Auto cut-off:** how dark a pixel must be to count as tool.
   - **Ignore shadows (paper):** turns on by itself for Letter, Legal, Tabloid, A4 and A3; tick it yourself for a custom paper size. Tool shows in green and ignored shadow in orange. If a shadow still gets in, slide the cut-off left until orange covers it.
   - **Edge smoothing**, **Ignore border** and **Smallest part:** fill in small nicks in what counts as tool, and ignore the background's border and specks.
   - **Panel edge:** only the lit panel (or the paper) is traced, marked by a red dashed line, so the panel's frame is ignored even where the corner handles take some of it in. **Ignore border** keeps that far in from the lit edge. An outline that touches the edge is skipped, because it's the frame or something hanging off the panel; the list says how many were skipped, and **Show them** adds them back, unticked.
   - **Outline smoothness:** how much the traced line itself is smoothed (0.5 mm by default). The outline is traced between pixels from the photo's shading, so it doesn't step from pixel to pixel, and the smoothing doesn't make it bigger or smaller. Raise it if a pocket wall still looks rippled; lower it if sharp corners get too round. It applies to outlines you capture from now on, so to smooth a tool already in the library, capture it again.
   - **Default clearance (offset)** and **Default pocket depth:** starting values for new shapes. Both can be changed per tool later.
5. **Calibrate the scale (recommended once per background, if you don't use the calibration plate).** Each outline shows its tip-to-tip length. Type the tool's real length into **Real length** and press **Calibrate scale**. Every outline is corrected, and the correction is saved for that background preset, so later photos on the same background use it too. It belongs to the size it was made at: if you type a different size, calibrate again. Measure the straight-line distance between the two points farthest apart (for a wrench, end to end).
6. **Fix an outline by hand.** Above the straightened view, pick **Add** or **Erase** and paint over the picture with the brush (1 to 15 mm) to add a missed part or remove something extra; the outline is retraced after each stroke. **Undo** takes back the last stroke and **Clear edits** all of them; **Tick** goes back to tapping outlines. Edits stay on the tool when you calibrate or move the corners; choosing another photo or camera clears them.
7. **Shiny tools and clearance.** A polished or chrome tool mirrors the panel along its sides, so its edge shows as a grey halo and the outline lands inside the real edge, making the pocket too small. Under each outline, **Shiny tool** traces the outer edge of the halo instead and fills the bright streaks. The app ticks it for tools that look reflective and marks them **Looks reflective**; untick it if the guess is wrong, and watch the outline change in the picture. It isn't offered with **Ignore shadows (paper)**. Each outline also has its own **Clearance** slider, which starts at the default. If a tool still comes out tight, dulling it for the photo (painter's tape or a matte spray) also helps.
8. **Save.** Tap outlines in the picture to tick or untick them, name each one, and press **Save checked to library**. The library keeps the exact traced outline; clearance is added only when the shape is placed on a board. Pressing it again skips shapes that haven't changed.

### 2. Manage the library

The Library tab shows every saved shape at real size, with its length, clearance and pocket depth.

- **Fix size:** type a shape's real length and press **Fix size** to rescale it without taking a new photo. Use this for shapes captured before calibration. Boards that already use the shape change with it, so check their layout and warnings afterwards.
- **Clearance** and **Depth** on a card are starting values for the next time the shape is placed. Tools already on a board keep their own; change those on the Board tab.
- **Delete** says how many boards use the shape. On those boards the tool is marked **Deleted tool** and gets no pocket until you remove it or restore the shape from a backup.
- **Folders:** group tools, for example one folder per station or workcell. Type a folder name on a shape's card, or tick **Pick** on several cards, type a name under **Move picked tools to folder** and press **Move**. A new name makes a new folder; a blank name takes the tools out of their folder. **Show** filters the library to one folder, and **Rename** renames the folder shown (onto an existing name, it asks for a second tap and then merges the two). You can also type a folder next to **Save checked to library** on the Capture tab to save new shapes straight into it. In the desktop app each folder is a real subfolder of `shapes`; in the browser and installable app it is stored with each shape and included in the library backup.
- **Back up library (.json)** and **Restore:** save the shapes, boards and cameras to a file and load them back. Tool photos and other settings aren't included (see [Where your data is stored](#where-your-data-is-stored)). Restoring adds what is missing and never changes what is already there.

### 3. Auto-generate a board

On the Library tab, **Auto-generate a board** builds a complete board in one step.

1. **Tools from:** a folder, the tools you ticked with **Pick** (from any folders), or all tools. Choosing a folder in **Show** or picking tools selects them here.
2. **Station / workcell label:** a large label along the top of the board. It starts as the folder's name; type over it for a custom name such as "Cell 12". Untick it to leave it off.
3. **Name label under each tool:** on or off, with style (recessed or raised) and text height.
4. **Finger holes:** a round hole or a slot, or none, and its width. Each hole is placed at the tool's balance point, across its top edge, so a finger can get under the tool. It is attached to the tool and moves with it.
5. **Space between tools**, **Edge margin** and **Thickness**.
6. Press **Generate board**. Each tool is turned so its long side is horizontal, the tools are packed tightly, and the board is sized to fit them, preferring a size that fits the print bed in one piece. It never stands a tool upright to make it fit, so a board can come out a few millimetres over the bed and be split: turn a tool 90° and press **Pack & size board** to try again. The new board opens on the Board tab, named after the station label, and can be edited like any other.

On the Board tab, the **Board labels** card works on every board:

- **Tool name labels** turns all the tools' name labels off or on at once. Labels you edited are kept while hidden and come back in the same place; tools without one get a new name label.
- **Station / workcell label** adds or removes the station label and edits its text. Adding it makes room along the top edge if needed.

**Pack & size board** re-packs the tools on the current board (with their holes and labels) and resizes the board to fit, for example after adding tools or turning labels on.

### 4. Design the board

1. **Board settings:** name, width, height, thickness and edge margin. **New board** and **Delete board** manage several saved boards.
2. **Add tools** from the library list. Drag them into place, or use **Auto-arrange**, then **Shrink board to fit**. **Auto-arrange** keeps the board's width and lays the tools in rows under the station label. **Pack & size board** usually gives a tighter board.
3. **Select a tool** to edit it. In **Board view** (the default, chosen at the top right of the board) its settings open in a panel right beside it on the board, and on a phone as a sheet along the bottom of the screen, so the board stays in sight while you change them. On a computer the board also stays on screen while you scroll the cards on the left. Press **Done** or `Esc` to close the panel. **Classic** keeps the original layout, with the settings at the bottom of the left column; the choice is remembered.
   - **Turn handle (Board view):** drag the round handle above the selected tool around it to turn it, 1° at a time, or 15° steps with Shift held.
   - **Sinks into board:** pocket depth for that tool. Each tool, hole and slot has its own depth, capped so at least 1 mm of floor remains.
   - **Rotation:** −90°, −15°, −1°, +1°, +15°, +90° buttons, a slider, or an exact angle.
   - **Clearance mm**, **Flip** (mirrors attached finger holes too), **Duplicate** (copies attached holes and labels) and **Remove**.
   - **Undo** and **Redo** above the board take back changes to the open board, up to 100 steps, until you close the app.
4. **Finger holes and slots:** choose **Round hole** or **Slot**, set the width (and length for a slot), and press **Add finger hole**. If a tool is selected first, the hole is attached to it and moves and rotates with it.
5. **Labels:** select a tool and press **Add name label** (if it already has one, that label is selected instead), or type text and press **Add label**. Labels can be **Recessed** into the board or **Raised** above it, with their own text height and depth. Keep text about 6 mm tall or more so the letters print cleanly.
6. **Print bed:** set the bed width and depth (default 325 × 325 mm), turn **Dovetail joints between pieces** on or off, and set **Joint clearance** (0 to 1.5 mm, 0.3 mm to start; the gap on every face of the joint) and **Dovetail size** (6 to 40 mm). When the board is bigger than the bed, blue seam lines and dovetails appear, and each piece is named A1, A2, B1 and so on. Seams and dovetails are moved away from pockets where there is room. If a seam still crosses a pocket, the app warns you, and you can drag the tool off the blue line.

**Keyboard shortcuts on the Board tab:** arrow keys nudge 1 mm (Shift for 10 mm), `[` and `]` rotate 1° (Shift for 15°), `R` rotates 90°, `Delete` removes the selection (with its attached holes and labels), `Esc` closes the selected tool's panel. `N` and `Shift+N` select the next or previous item, and `Ctrl+Z` and `Ctrl+Y` undo and redo. Except for undo and redo, they work while the board or a button in the tool's panel has the focus.

In the board view, the shaded area is the pocket including clearance and the dark line is the traced tool. Pockets that overlap merge into one cavity.

### 5. Export

- **Export STL:** a binary STL of the board, in millimetres, with a 3D preview. A board that fits the bed exports as one STL. A board split into pieces exports as one `.zip` with an STL per piece, named after the piece.
- **Export SVG (1:1):** the outlines at true size. Print it at 100% scale and lay the tools on it to check the fit before printing the board. Labels show as dashed boxes, not letters, and the seams of a split board aren't drawn.
- **Copy DXF:** copies an R12 DXF of the board and pocket outlines (units: mm, without labels or seams) to the clipboard. Paste it into a text file named `board.dxf`. It is a copy button rather than a download because the Claude artifact viewer doesn't allow `.dxf` downloads.

## Features

- **Photo to true-size outline:** perspective correction from the four corners of a known-size background, with automatic corner finding and draggable handles with a zoom view.
- **Calibration plate:** a 3D-printable plate with holes at exact spacing. Laid on the light panel in every photo, it is found automatically and sets the scale and perspective from its hole centres, so panel glow and handle placement don't affect the size.
- **Lens calibration and camera library:** measure a camera's lens distortion once, from one photo of several plates or a guided set of 12 photos with instant checks, and pick the camera when adding a photo to take the distortion out.
- **Background presets:** 550 × 550 mm light panel, Letter, Legal, Tabloid, A4, A3, and your own saved sizes.
- **Shadow rejection on paper:** separates the dark tool from the lighter gray shadow around it.
- **Scale calibration:** correct the scale from one tool's known length, saved per background.
- **Auto-generate:** a board from a folder or any picked tools, packed and sized to fit, with finger holes, an on/off switch for all name labels, and a station or workcell label.
- **Tool folders:** group shapes by station or workcell; real subfolders in the desktop app.
- **Shape library:** exact traced outlines at real size, with per-shape clearance and pocket depth, **Fix size** rescaling, and JSON backup and restore of shapes, boards and cameras.
- **Three versions:** browser, installable offline app for phones and desktops, and a Windows `.exe` that keeps the library, boards and tool photos as files in a folder.
- **Board layout:** drag, 1° rotation, flip, duplicate, auto-arrange and shrink to fit.
- **Per-tool pocket depth**, capped to leave at least 1 mm of floor.
- **Finger holes and slots**, optionally attached to a tool.
- **Raised or recessed text labels.**
- **Bed-size tiling** with dovetail joints, a joint clearance setting, and seams placed away from pockets where possible.
- **Exports:** watertight binary STL (or a zip of STLs, one per piece), 1:1 SVG, and DXF via the clipboard.

## How outlines are measured

1. **With the calibration plate:** the photo is searched for bright, round spots inside a dark shape at several brightness cut-offs. The 7 × 5 grid is matched by starting from the big corner hole and its nearest neighbours and growing outwards. Each hole's centre is measured to a fraction of a pixel as its brightness-weighted centre, and a perspective mapping (homography) is fitted to all the centres by least squares. The traced area is the region inside the corner handles, turned so its top edge is level. A plate lying upside down has a mirrored grid; its rows are numbered the other way so the photo is never mirrored.
   **Lens correction (when a camera is picked):** before any of this, the photo is resampled through the camera's distortion model (Brown-Conrady: radial k1, k2 and tangential p1, p2 around a fitted centre), so straight lines in the scene are straight in the photo. The model is fitted Zhang-style: a homography per plate photo gives a first guess of the focal length and each plate's pose, then Levenberg-Marquardt refines the focal length, centre, distortion and every pose together to minimise the distance between the found and predicted hole centres. In the quick one-photo mode each plate keeps its own homography and the focal length is fixed at a typical value, because one flat plane can't separate it from the distortion; the corrected photo is straightened the same either way.
   **Without the plate:** the photo is warped so the four corner handles map onto a rectangle of the background's real size, giving a known number of pixels per millimetre.
2. Corner finding places the background's edge where brightness is halfway between the room and the background, so a faint glow around a light panel isn't counted as panel.
3. The automatic darkness cut-off sits halfway between the tool's darkness and the background's brightness, so backlight glow trims as little as possible off the tool's ends.
4. Each dark region is traced, smoothed and stored in millimetres. The calibration factor for the background, if one is saved, is applied on top (not when the plate is used).

## Accuracy and testing notes

- On synthetic test photos taken at an angle, outlines on a light panel came out within about 0.4 mm. On paper, a heavy one-sided shadow on a 100 × 25 mm block measured 100.5 × 25.5 mm with shadow rejection on (101.8 × 26.7 mm without it).
- Every STL, including each tiled piece, was checked to be a closed, watertight solid. A 620 × 480 mm board split into 4 pieces; the largest piece, dovetails included, was 322 × 252 mm.
- **Calibration plate:** on synthetic photos at an angle, with noise, blur and holes swollen by glow, the plate was found every time and distances across the whole 550 mm panel came out within 0.1% (within about 0.15% when the plate sits in a corner and the distance runs to the far corner). With the lit area made 2% too big by glow, tools measured 2% short from the corners alone and within 0.5 mm with the plate.
- **Lens calibration:** on synthetic photos (960 × 720) rendered through a strongly bending lens (frame edges moved by up to 68 px), the guided 12 shots recovered the lens to within 0.12 px anywhere in the frame and one photo of five plates to within 0.26 px, with an average hole error under 0.05 px. A plate in a corner of the frame fit its straight grid to within 0.25 mm before correction and 0.02 mm after. Real photos have blur and noise, so expect an average error of a few tenths of a pixel.
- **First test print:** a wrench about 169.9 mm long was saved as 166.2 mm, 2.2% short. That points to the light panel's lit area being taken as about 6 mm bigger on each side than it really is, from edge glow or a lit frame. In response the corner finder and the darkness cut-off were changed to the halfway thresholds described above, and **Calibrate scale** and **Fix size** were added. The glow couldn't be reproduced in synthetic photos, so it isn't yet confirmed that the threshold change removes the full 2.2%. Calibrating once on the light panel with a tool of known length is the reliable fix.

## Known limits

- **Auto-generate packs bounding boxes.** Each tool, with its hole and label, takes a rectangle, so oddly shaped tools such as an L-shaped hex key leave some unused space. Drag tools closer by hand if you want a tighter board, then press **Shrink board to fit**.
- **Finger holes go on the top edge at the balance point.** For some tools a different spot grips better; drag the hole, or select it and change its size.

- **Holes inside a tool are filled solid.** The ring end of a box wrench, for example, becomes part of the pocket rather than leaving a post in the middle.
- **Tall tools look bigger** if the camera is close, because their top surface is nearer the lens. Shoot from as far away as possible and zoom in.
- **Without the calibration plate, the scale depends on the corner handles** sitting exactly on the corners of the white area, particularly on the square light panel.
- **Lens distortion is corrected only for a calibrated camera.** Without one, phone cameras bend straight lines slightly near the edges of the frame, so tools far from the plate can be off by a fraction of a percent. Calibrate the camera on the Cameras tab, or shoot from farther away with a little zoom. A camera profile fits photos of the same shape as its calibration photos; changing zoom or lens needs a new calibration. A quick (one-photo) calibration holds only for that camera position. The plate sits about 1 mm lower than the middle of a typical tool's edge, which matters only if the camera is close.
- **The backup file doesn't include tool photos or settings** such as background presets. The desktop app's library folder holds everything.
- **Shapes keep the scale they were saved with.** Changing a preset or calibrating later doesn't change shapes already in the library; use **Fix size** for those.
- **Shadows on paper** are reduced but can still creep in under hard, low-angle light. Soft, overhead light from more than one direction works best.
- **Seams can cross pockets** when a board is too crowded for the seam to move clear. The app warns when this happens.
- **DXF is clipboard-only** in the browser version and installable app. The desktop app saves it as a file.
- **The browser version needs internet** for three.js and the web fonts. The installable app needs it only for the first visit, and the desktop app not at all (without internet it falls back to system fonts).
- **Tool photos are saved only by the desktop app.** The browser and installable app keep outlines only, because browser storage is too small for photos.
- **The desktop app is Windows-only as released.** Electron can also build for macOS and Linux, but no builds are published for them.
- A custom preset saved earlier under the light panel name overrides the built-in 550 × 550 mm size until you save it again with the new numbers.

## Version history

Each release's notes are also on its [GitHub release](https://github.com/gavinzintel-arch/Tool-Board/releases), copied from [CHANGELOG.md](CHANGELOG.md).

- **1.2.0:** fixes from an end-to-end audit: closed STL solids and stronger tile joints, SVG and DXF pockets lined up with the board, no lost edits, boards in the backup file, and safer library files on Windows. Adds undo and redo on the board, and a warning when the calibration plate and the background size disagree.
- **1.1.3:** the panel's frame is no longer traced as tools. Only the lit panel (or paper) is traced, found in each photo, and outlines that touch its edge are skipped, with a **Show them** button to bring them back. Shiny parts on a matte tool (such as a box cutter's metal nose) no longer leave a notch: grey gaps up to 12 mm wide in an outline are filled. **Add** and **Erase** brushes on the straightened view fix an outline by hand, with **Undo** and **Clear edits**.
- **1.1.2:** shiny tools. A polished tool mirrors the light panel along its sides, which showed as a grey halo and made its outline (and pocket) too small. Each found outline now has a **Shiny tool** setting that traces the outer edge of the halo and fills highlight streaks; the app ticks it for tools that look reflective (a wide halo, or streaks inside the tool), and you can untick it. Each outline also gets its own **Clearance** slider on the Capture tab, and the library's clearance is a slider too. Saved shapes keep their shiny setting.
- **1.1.1:** the first full release with lens calibration (from 1.1.0-beta.1). Board view on the Board tab: the selected tool's depth, rotation and other settings open right beside it on the board (a bottom sheet on phones), a handle on the board turns the tool, and the board stays on screen while the left column scrolls; **Classic** switches back to the earlier layout. Smoother pocket walls: outlines are traced between pixels and smoothed without changing their size, with an **Outline smoothness** slider on the Capture tab.
- **1.1.0 (beta, 1.1.0-beta.1):** lens calibration: a Cameras tab with a camera library, a quick one-photo calibration with several plates for fixed cameras, and a guided 12-photo calibration with shot diagrams and instant checks for handheld cameras; the Capture tab's **Camera used** takes the lens distortion out of each photo before measuring. Setup guide in [docs/lens-calibration.md](docs/lens-calibration.md).
- **1.0.3:** the calibration plate: a printable plate (STL from the Capture tab) that the app finds in each photo and uses to set the scale and perspective from its hole centres, with the corner handles kept as a fallback.
- **1.0.2:** no changes to how the app works. The source is split into modules (`src/`), the desktop app's folder storage moved into `desktop/library.js`, and automated tests run on every change.
- **1.0.1:** tool folders, auto-generate a board from a folder or picked tools (packing, board sizing, finger holes, name labels, station or workcell label), the **Board labels** card with one switch for all tool labels, and **Pack & size board**.
- **1.0.0:** first release: capture, library, board design, tiling with dovetails, and the browser, installable and Windows desktop versions.

## License

The app code has no license file yet, so all rights are reserved by the repository owner. earcut is under the ISC license (`vendor/earcut/LICENSE`) and three.js under the MIT license (`vendor/three/LICENSE`). The desktop app bundles Electron, under the MIT license.
