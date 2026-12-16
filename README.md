# Webcam Vanish

A real-time webcam effect. Hold a hand pose and you **vanish** in a shockwave and a puff of smoke, leaving only the room behind you. Hold another pose and you **reappear**.

It runs in the browser and works in **Teams, Zoom, Google Meet** and other call apps through **OBS Virtual Camera**. All processing happens on your computer; no video is uploaded anywhere.

---

## Contents
1. [Requirements](#1-requirements)
2. [Quick start (Windows, one click)](#2-quick-start-windows-one-click)
3. [First-time setup in OBS](#3-first-time-setup-in-obs)
4. [Select the camera in Teams or Zoom](#4-select-the-camera-in-teams-or-zoom)
5. [Using it](#5-using-it)
6. [Try it in a browser only (no OBS)](#6-try-it-in-a-browser-only-no-obs)
7. [Manual OBS setup](#7-manual-obs-setup-if-you-dont-use-startbat)
8. [Troubleshooting](#8-troubleshooting)
9. [Tuning](#9-tuning)
10. [How it works](#10-how-it-works)

---

## 1. Requirements
- **Windows 10/11.** The effect page itself works on any OS; `start.bat` is Windows only.
- **[Node.js](https://nodejs.org)** (LTS), used to serve the page locally.
- **[OBS Studio](https://obsproject.com)** 28 or newer. Only needed for video calls.
- A webcam and a reasonably modern GPU.

## 2. Quick start (Windows, one click)
1. Download or clone this repository.
2. **Close OBS** if it is open. Check the system tray too.
3. Double-click **`start.bat`**.

`start.bat` will:
- check that Node.js and OBS are installed
- wait until OBS is fully closed. OBS must start with webcam access for the effect to work.
- on first run only, install an OBS scene collection called **VanishCam** with the page already added. It never overwrites your edits.
- start the local page server (`http://localhost:5173`) in a minimized window
- open OBS with webcam access, the VanishCam scene, and **Virtual Camera already on**

> **Always open OBS with `start.bat`.** If you open OBS the normal way, the page shows *"Camera permission denied"*.

## 3. First-time setup in OBS
You only do this once. OBS remembers it.

1. In OBS, right-click the **Vanish cam** source → **Interact**.
2. Click inside the window and press **H** to show the control panel.
3. **Capture the background:** click **Capture empty room (5 s)** and step fully out of view. Make sure no one else is in view either. Come back when it says *"Room captured ✓"*.
   - Instead, you can click **Set background image…** (or drag/paste an image) and use a photo of the room taken from the webcam's position.
4. **Record your vanish pose:** press **V**. Get into the pose during the 3-second countdown, then hold it for 1.5 s while it records. Move your hands slightly so it learns small variations.
5. **Record your appear pose:** press **A** and do the same with a different pose.
6. Press **H** to hide the panel and close the Interact window.

## 4. Select the camera in Teams or Zoom
Do this once; the app remembers it.

- **Teams:** ⋯ → **Settings** → **Devices** → **Camera** → **OBS Virtual Camera**
- **Zoom:** **Settings** → **Video** → **Camera** → **OBS Virtual Camera**
- **Google Meet:** ⋮ → **Settings** → **Video** → **OBS Virtual Camera**

If **OBS Virtual Camera** is not in the list, make sure OBS shows **Stop Virtual Camera** (bottom right), then fully quit the call app (tray icon → Quit) and reopen it.

> **Don't pick your normal webcam** in the call app. OBS is already using it, so you'd get a black screen.

## 5. Using it

### Every call
1. Double-click **`start.bat`**.
2. Join your call. The camera is already set to OBS Virtual Camera.
3. Hold your **vanish** pose to disappear; hold your **appear** pose to come back.
4. When finished, close OBS and the minimized **Vanish Cam server** window.

### Poses
| Action | Default pose (until you record your own) |
|---|---|
| Vanish | Both hands together, index and middle fingers up, ring and pinky curled |
| Appear | One open palm toward the camera |

- Hold a pose for about **0.25 s** to trigger it.
- After a trigger, drop the pose before it can fire again. There's a 1 s gap between triggers.
- While you're visible it only looks for the vanish pose; while you're hidden, only the appear pose.

### Keys
Press these in OBS's **Interact** window, or in the browser page.
| Key | Action |
|---|---|
| **H** | Show/hide the control panel (call mode) |
| **V** | Record vanish pose |
| **A** | Record appear pose |
| **C** | Clear recorded poses (back to the default poses) |
| **B** | Use the automatic background (clears the captured room or image) |

### Control panel
| Field | Meaning |
|---|---|
| State | `VISIBLE`, `VANISHING`, `HIDDEN` or `APPEARING` |
| FPS · ms/frame | Speed. Aim for ≥ 25 fps. |
| Match | How close your hands are to the pose it's waiting for. Lower is closer; fires below **0.4**. |

### Backgrounds
| Option | Result |
|---|---|
| **Capture empty room** | Sharpest. Shows the real wall behind you. Recapture if the lighting or camera position changes. |
| **Set background image** | Any picture, scaled to fill the frame. |
| **Automatic** (default, key **B**) | Learns the room as you move. The spot directly behind you is filled with blended colours from the area around it, so it looks softer. |

## 6. Try it in a browser only (no OBS)
```powershell
npx serve -l 5173 .
```
Open **http://localhost:5173** in Chrome or Edge and allow the camera.

- `http://localhost:5173` shows the mirrored preview with the control panel. Good for practicing poses.
- `http://localhost:5173/?obs` is **call mode**: clean full-frame video, not mirrored, no panel (press **H** to toggle it).

Poses and backgrounds are saved per browser, so OBS and Chrome keep separate copies.

## 7. Manual OBS setup (if you don't use `start.bat`)
1. Start the server: `npx serve -l 5173 .` in this folder. Keep it running.
2. Right-click your OBS shortcut → **Properties** → **Target**, and add ` --enable-media-stream` after the closing quote. Always start OBS from this shortcut.
3. In OBS: **Sources** → **+** → **Browser**.
   - URL `http://localhost:5173/?obs`
   - Width 1920, Height 1080 (match your OBS canvas)
   - Tick **Control audio via OBS**
   - Untick **Shutdown source when not visible**
4. Right-click the source → **Transform** → **Fit to screen**.
5. Click **Start Virtual Camera**.
6. Do the [first-time setup](#3-first-time-setup-in-obs) and [select the camera](#4-select-the-camera-in-teams-or-zoom).

## 8. Troubleshooting
| Problem | Fix |
|---|---|
| *"Camera permission denied"* in OBS | OBS was opened without `start.bat` (or without `--enable-media-stream`). Close OBS, including the tray icon, and run `start.bat`. |
| Black preview in Teams/Zoom | The call app is set to your real webcam. Choose **OBS Virtual Camera**. |
| OBS Virtual Camera not listed | Click **Start Virtual Camera** in OBS, then fully quit and reopen the call app. |
| OBS source goes black after the call app opens | The call app grabbed the real webcam first. Select OBS Virtual Camera in it, close it, run `start.bat` first, then open the call app. |
| Blank/white OBS source | The page server isn't running. Run `start.bat`, or keep the **Vanish Cam server** window open. |
| *"Camera is in use by another app"* | Close other apps using the webcam (Camera app, browser tabs, another call app). |
| You can still see yourself after vanishing | Capture the empty room again with nobody in view, or use a background image. |
| Blurry patch where you were | You're on the automatic background. Use **Capture empty room**. |
| Pose triggers by accident | Record the pose again, or lower `MATCH_THRESHOLD` / raise `HOLD_MS` (see [Tuning](#9-tuning)). |
| Pose is hard to trigger | Record it again in the same lighting and position, or raise `MATCH_THRESHOLD`. |
| Choppy video | Close GPU-heavy apps, lower the OBS FPS to 24–30, or keep the browser source at 1280×720. |

## 9. Tuning
| Setting | File | Default | Effect |
|---|---|---|---|
| `MATCH_THRESHOLD` | `gestures.js` | `0.4` | Lower is stricter pose matching |
| `HOLD_MS` | `gestures.js` | `250` | How long a pose must be held |
| `COOLDOWN_MS` | `main.js` | `1000` | Minimum time between triggers |
| `TRANSITION_MS` | `main.js` | `400` | Length of the fade in/out |
| `WAVE_MS` | `effects.js` | `700` | Shockwave duration |
| ripple `0.08` in `drawWaves` | `effects.js` | `0.08` | Shockwave distortion strength |

After editing, reload the page. In OBS: right-click the source → **Refresh**.

## 10. How it works
- **[MediaPipe](https://ai.google.dev/edge/mediapipe) Hand Landmarker** finds 21 points per hand every frame.
- **Pose matching** (`gestures.js`) normalizes the hand points for position and distance, and compares them with your recorded samples. It also checks which fingers are up.
- **MediaPipe Selfie Segmenter** separates you from the room. It is used to fade you in and out and to learn the background.
- **Effects** (`effects.js`): a shockwave ring that bends the image, a smoke burst, a flash, and a whoosh sound.
- Everything is drawn on a `<canvas>` with plain JavaScript. There's no build step.

```
index.html        page and control panel
main.js           camera, models, background, state machine, rendering
gestures.js       pose recording, matching and trigger timing
effects.js        shockwave, smoke, flash, sound
start.bat         one-click launcher for Windows + OBS
obs/VanishCam.json  OBS scene collection installed by start.bat
```
