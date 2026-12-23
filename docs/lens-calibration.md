# Setting up a new camera: lens calibration

Every camera lens bends straight lines a little, most near the edges and corners of the frame. On a phone the edges can move by 10 to 40 pixels. The calibration plate fixes scale and perspective, but it can't see this bending, so a tool far from the plate can come out a fraction of a percent off.

Lens calibration measures the bending once for each camera and saves it as a **camera** in the app's camera library. After that, pick the camera when you add a tool photo and the app straightens out the lens before it measures anything.

You do this once per camera, and again only if you change the zoom, switch to another lens on the same phone (wide, main or telephoto), or change the photo's shape (for example from 4:3 to 16:9).

## What you need

- The **calibration plate**, printed in dark, opaque filament at 100% infill (see the README's *Calibration plate* section). The quick method needs **four to six** plates.
- The **light panel**, switched on. The app finds the plate by its glowing holes.
- For the guided method: a book or block about 3 to 5 cm thick, to prop the plate up for the tilted shots.

## Pick a method

The Cameras tab has two ways to calibrate.

| | **Quick: one photo, several plates** | **Guided: 12 photos, one plate** |
| --- | --- | --- |
| Best for | A camera on a fixed stand, arm or mount above the panel | A phone or camera held by hand |
| Plates needed | 4 to 6 | 1 |
| Photos | 1 | 12 |
| Time | About a minute | About 10 minutes |
| What it measures | The lens bending and its centre. The focal length is set to a typical value. | The lens bending, its centre and the focal length, from tilted shots. |
| Limits | Tied to this camera position and zoom: retake the photo if the camera moves or zooms. Less suited to any future height correction for tall tools, which needs the real focal length. | None for normal use. |

Both give the same correction for tracing tools. If you're not sure, use the guided method.

## Before every shot

- **Same settings as for tool photos.** Use the same camera, the same lens and zoom, and hold the camera the same way (landscape or portrait) as when you photograph tools. Don't use a "wide" or "macro" mode unless you use it for tools too.
- **The whole plate in the photo**, with a little space around it.
- **Sharp.** Tap to focus on the plate. A blurry photo raises the error.
- **Every hole glowing.** Avoid glare or reflections on the plate, and don't let a shadow or your hand cover any hole.
- **Plate size:** in the guided shots the plate should span about a quarter to a third of the photo's width (about half for the close-up).

The app checks each photo as soon as you add it and tells you what to fix: move the plate further into a corner, tilt it more, move closer, and so on.

## Quick method: one photo of several plates

![Five plates: one in each corner of the frame and one in the middle](lens-shots/plates.svg)

1. Fix the camera where it will stay for tool photos, at the zoom you'll use.
2. Lay four to six plates flat on the lit panel: one in each **corner of the camera's view** and one in the **middle**. Look at the camera's screen while you place them: what matters is where they are in the photo, not on the panel. Each plate must be fully in the photo.
3. On the **Cameras** tab, choose **Quick: one photo, several plates**, press **Take or choose the photo** and take or pick the photo.
4. The app finds the plates and shows them on a map of the frame. It names any corner or the middle that has no plate, and any plate with missing holes. Three plates are the fewest it accepts, with a warning.
5. Type a **Camera name** (for example *Bench stand, 1x*), press **Calibrate**, check the result (see *Reading the result* below), and press **Save camera**.

If you move the camera or change the zoom, take the photo again and save it as a new camera.

## Guided method: 12 photos of one plate

Choose **Guided: 12 photos, one plate** on the Cameras tab. The app shows one shot at a time, with a picture of what the photo should look like. Press **Take or choose this shot**. When the shot passes it moves on to the next one by itself. If a shot gets a warning, the notes say what to change. You can retake it, or keep it and go on.

You can also take all twelve photos first and add them at once with **Add several photos at once**. The app works out which photo is which shot.

The pictures show the photo as you see it on the camera's screen: the grey rectangle is the frame, the dark shape is the plate, and a **green edge** marks the edge to lift toward the camera.

### Flat shots (1 to 5)

Lay the plate flat on the panel and hold the camera square to it.

| | Shot | What the photo should look like |
| --- | --- | --- |
| ![](lens-shots/c.svg) | **1. Centre, flat** | Plate in the middle of the frame. |
| ![](lens-shots/tl.svg) | **2. Top-left corner, flat** | Plate tucked into the top-left corner of the frame, close to both edges but fully in view. |
| ![](lens-shots/tr.svg) | **3. Top-right corner, flat** | The same, in the top-right corner. |
| ![](lens-shots/br.svg) | **4. Bottom-right corner, flat** | The same, in the bottom-right corner. |
| ![](lens-shots/bl.svg) | **5. Bottom-left corner, flat** | The same, in the bottom-left corner. |

The corner shots matter most: that's where the lens bends the image most. Get the plate as far into each corner as you can while keeping every hole in the photo. It's often easier to keep the plate still and aim the camera so the plate lands in the corner.

### Tilted shots (6 to 11)

Lift one edge of the plate about 30° by resting it on the book or block. The other edge stays on the panel. The holes still need to glow, so keep the plate over the lit area.

| | Shot | What the photo should look like |
| --- | --- | --- |
| ![](lens-shots/t.svg) | **6. Top edge, tilted** | Plate along the top edge of the frame, its top edge lifted. |
| ![](lens-shots/r.svg) | **7. Right edge, tilted** | Plate along the right edge of the frame, its right edge lifted. |
| ![](lens-shots/b.svg) | **8. Bottom edge, tilted** | Plate along the bottom edge of the frame, its bottom edge lifted. |
| ![](lens-shots/l.svg) | **9. Left edge, tilted** | Plate along the left edge of the frame, its left edge lifted. |
| ![](lens-shots/ct.svg) | **10. Centre, top lifted** | Plate in the middle, its top edge lifted. |
| ![](lens-shots/cl.svg) | **11. Centre, left lifted** | Plate in the middle, its left edge lifted. |

The tilt is what lets the app measure the focal length. About 30° is right. The app accepts roughly 15° to 60°. Instead of tilting the plate, you can tilt the camera by the same amount.

### Close-up (12)

| | Shot | What the photo should look like |
| --- | --- | --- |
| ![](lens-shots/cc.svg) | **12. Centre, close up** | Plate flat in the middle, with the camera closer so the plate spans about half the photo's width. |

### Then calibrate

The map under the shots shows every plate found so far, so you can see which parts of the frame are covered. **Calibrate** unlocks once 6 shots are usable, but all 12 give the most reliable result. Type a **Camera name** (for example *Pixel 8, main lens*), press **Calibrate**, check the result, and press **Save camera**.

## Reading the result

After **Calibrate**, the app shows the **average error**: on average, how far (in pixels) each hole is from where the fitted lens puts it.

| Average error* | Verdict | What to do |
| --- | --- | --- |
| under 0.6 px | Excellent | Save it. |
| 0.6 to 1.2 px | Good | Save it. |
| 1.2 to 2.5 px | Usable | Save it, or retake blurry shots for a better one. |
| over 2.5 px | Poor | Retake the shots it lists, and check the plate is flat and fully in frame. |

\* For a 4000-pixel-wide photo. For smaller photos the app scales the limits down to match.

The app also lists any shot (or plate) that fits much worse than the others. That's usually a blurred photo, a plate that moved during the shot, or a warped plate. Retake it and calibrate again. The result also shows how far the correction moves the edges of the frame, which tells you how much your lens bends.

## Using the camera

Saving a camera picks it for new photos straight away. On the **Capture** tab, **Camera used** shows which camera the app corrects for. Change it whenever you switch cameras. Choose **No lens correction** to turn it off.

When a photo is corrected, the Capture tab says so, for example *Lens corrected for Bench stand: edges moved up to 23.4 px*. The straightened photo, the plate's fit and the traced outlines all use the corrected photo.

- **Photo size:** a camera works on photos of the same shape (width to height ratio) as its calibration photos, at any size. A photo of a different shape isn't corrected, and the app tells you so.
- **Portrait and landscape:** a camera calibrated in landscape still works on portrait photos from the same camera (the correction is turned to match). It's slightly more exact to calibrate the way you usually shoot.
- **Saving the library:** cameras are kept with the app's settings: in `prefs.json` in the desktop app's library folder, in your Claude account, or in the browser. **Back up library (.json)** includes them, and **Restore** brings them back. After restoring on another device, pick the camera under **Camera used**.
- **Rename or delete** a camera in the **Camera library** list on the Cameras tab. Deleting takes two taps.

## Troubleshooting

| Problem | Try this |
| --- | --- |
| *No plate found* | The whole plate must be in the photo, in focus, and lit from behind. Light coming through the plastic hides the holes: print at 100% infill in dark filament. |
| *Only 32 of 35 holes were found* | A hole is cut off by the edge of the frame, covered, or blurred. Move the plate slightly inward. |
| A corner shot keeps warning *Move the plate further…* | Aim the camera so the plate sits closer to that corner. The plate's centre needs to be in the outer 30% of the frame on both sides. |
| A tilted shot warns *Tilt the plate more* | Use a thicker block, or tilt the camera instead. |
| *This photo is turned the other way* | Hold the camera the same way (all landscape or all portrait) for every shot. |
| *This photo is … but the earlier ones are …* | The photo size changed, for example from switching lens or zoom. Use the same settings, or press **Start over**. |
| The error is high | Retake the shots it lists. Keep the camera still, and make sure the plate is flat when it should be. |
