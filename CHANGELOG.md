# Changes

What each release added. Each version's notes are copied onto its GitHub release by `.github/scripts/release-notes.js`, so add a section here (newest first, `## <version>` as in `desktop/package.json`) before a release is merged.

## 1.2.0

Fixes and small improvements from an end-to-end audit of the app.

- **STL files are closed solids** where pockets touch the board edge or each other, or labels overlap pockets. These could leave gaps in the mesh before.
- **SVG and DXF pockets line up with the board.** They were up to 0.8 mm off, so export them again if you use them. The STL wasn't affected.
- **Split boards:** dovetail clearance is even on every face, and joints no longer cut loose chips or leave thin strips. If you reprint one piece of a board printed with an older version, its joints fit slightly differently.
- **Undo and Redo** on the board (Ctrl+Z, Ctrl+Y).
- **The library backup now includes your boards.** Restore adds what is missing and says what it couldn't read.
- **Changes are no longer lost** when you close the app or switch boards right after an edit, and the app says so when the browser's storage is full.
- **Windows app:** renaming a folder by upper or lower case only no longer risks its tools, a missing library folder (an unplugged USB stick) is reported instead of starting an empty library, and damaged files are listed.
- **Scale:** the app warns when the calibration plate and the background size disagree by more than 2%, and a saved scale correction applies only at the size it was made for.
- **Capture:** hand edits stay on their tool when you calibrate or move a corner, saving again skips unchanged tools, and names and settings survive slider changes. Custom background sizes no longer count as paper, so tick Ignore shadows for a custom paper size.
- **Lens calibration** says when no shot reached the edges of the frame, where the correction would be a guess.
- **Board:** a tool deleted from the library is marked instead of vanishing, Duplicate copies holes and labels, Flip mirrors holes, and a wobbly tap no longer moves a tool.
- **Phone:** the photo and the new board scroll into view.

## 1.1.3

- **The panel's frame is no longer traced as tools.** The app finds the lit panel (or paper) in each photo and only traces inside it, shown by a red dashed line.
- **Outlines touching the panel edge are skipped.** The list says how many, with a **Show them** button to bring them back unticked.
- **Shiny parts on matte tools are kept,** such as a box cutter's metal nose: grey notches up to 12 mm wide in an outline are filled.
- **Add and Erase brushes** on the straightened view fix an outline by hand (1 to 15 mm brush), with **Undo** and **Clear edits**.

## 1.1.2

- **Shiny tool setting for each outline.** Polished tools mirror the panel along their sides, which made their outlines and pockets too small. Shiny tool traces the outer edge of the grey halo and fills highlight streaks.
- **Shiny tools are spotted automatically** and marked **Looks reflective**; untick it if the guess is wrong. Saved tools keep the setting.
- **Clearance slider for each outline** on the Capture tab, and a clearance slider in the Library.

## 1.1.1

- **First full release with lens calibration** (from 1.1.0-beta.1).
- **Board view:** the selected tool's depth, rotation and other settings open right beside it on the board (a bottom sheet on phones), a handle turns the tool, and the board stays on screen. **Classic** switches back to the old layout.
- **Smoother pocket walls:** outlines are traced between pixels and smoothed without changing their size, with an **Outline smoothness** slider.

## 1.1.0-beta.1

- **Lens calibration:** a Cameras tab with a camera library, a quick one-photo calibration with several plates for fixed cameras, and a guided 12-photo calibration for handheld cameras.
- **Camera used** on the Capture tab takes the lens distortion out of each photo before measuring.

## 1.0.3

- **Calibration plate:** a printable plate (STL from the Capture tab) that the app finds in each photo and uses to set the scale and straighten the photo. The corner handles are kept as a fallback.

## 1.0.2

- No changes to how the app works: the source was split into modules, and automated tests run on every change.

## 1.0.1

- **Tool folders,** for example one per station.
- **Auto-generate a board** from a folder or picked tools: packing, board sizing, finger holes, name labels and a station or workcell label.
- **Board labels** card with one switch for all tool labels, and **Pack & size board**.

## 1.0.0

- First release: capture, shape library, board design, tiling with dovetail joints, and the browser, installable and Windows desktop versions.
