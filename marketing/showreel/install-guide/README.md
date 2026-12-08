# Install guide videos ("Add Reno Ready to your home screen")

A 26-second, 720×1560 walkthrough on an iPhone screen: Safari → Share → Add to Home Screen → Add → the new icon → opens full screen. Calm music, tap and swoosh sounds. Shown in the home-screen guide (`src/components/ui/AddToHomeScreen.tsx`) as `public/install-guide.mp4`.

The Android version (`android.html`, `public/install-guide-android.mp4`): Chrome's ⋮ menu → Add to Home screen → Install app → Install, with the same timings, so `audio.js` serves both (`ANDROID=1` drops the list-scroll swoosh). The guide plays whichever matches the tab (iPhone or Android).

To re-make it (for example after the home page changes):
1. Put a fresh iPhone-size screenshot of the live home page here as `site.png` (780 px wide, e.g. Playwright's iPhone 13 at deviceScaleFactor 2), and `public/icon-512.png` here as `icon.png`.
2. `npm install` in `marketing/showreel` (for gsap), then from this folder:
   - `node audio.js` → `audio.wav`
   - `node render.js stills 6.6,12.3,16.7` to check frames, `node render.js video` → `silent.mp4`
   - `ffmpeg -i silent.mp4 -i audio.wav -c:v libx264 -preset slow -crf 24 -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart -shortest install-guide.mp4`
3. Copy `install-guide.mp4` to `public/`.

Android: the same, with `site-android.png` (Pixel 7 at deviceScaleFactor 2), `ANDROID=1 node audio.js` → `android-audio.wav`, `PAGE=android.html node render.js video` → `android-silent.mp4`, then mux to `install-guide-android.mp4`.

Timings (seconds): intro 0–3, step 1 tap 6.6, step 2 tap 12.3, step 3 tap 16.7, icon appears 18.1, opens 20.4–21, end card 23.5–26. The sounds in `audio.js` use the same times.
