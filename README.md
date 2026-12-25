# Outer Loop

An original arcade street racing game for Mac: four cars, three tracks, drifting, nitro, pickups and hazards.
All cars, tracks, art, sound and music are made in code. No real brands.

![Pickups on Saltline Harbour](preview.jpg)

## Install

- [Download for Apple chip (M1 and later)](https://github.com/almog-ship-it/outer-loop/releases/latest/download/Outer-Loop-Mac-Apple-chip.zip)
- [Download for Intel](https://github.com/almog-ship-it/outer-loop/releases/latest/download/Outer-Loop-Mac-Intel.zip)

Needs macOS 13 or later.

**First launch.** The app is not notarized by Apple, so macOS blocks it the first time:

1. Open the zip and move Outer Loop to Applications.
2. Open it once. When macOS says it can't be verified, choose **Done**.
3. Go to System Settings > Privacy & Security, scroll down, and choose **Open Anyway** next to Outer Loop.
4. Confirm. From then on it opens normally.

<div dir="rtl">

### התקנה ופתיחה ראשונה

- [הורדה למק עם שבב Apple (M1 ומעלה)](https://github.com/almog-ship-it/outer-loop/releases/latest/download/Outer-Loop-Mac-Apple-chip.zip)
- [הורדה למק עם Intel](https://github.com/almog-ship-it/outer-loop/releases/latest/download/Outer-Loop-Mac-Intel.zip)

צריך macOS 13 ומעלה. האפליקציה לא עברה אישור (notarization) של אפל, ולכן המק חוסם אותה בפעם הראשונה:

1. פותחים את קובץ ה-zip וגוררים את Outer Loop לתיקיית Applications.
2. פותחים אותה פעם אחת. כשהמק מודיע שאי אפשר לאמת אותה, לוחצים Done.
3. נכנסים ל-System Settings ואז Privacy & Security, גוללים למטה ולוחצים Open Anyway ליד Outer Loop.
4. מאשרים. מכאן היא נפתחת כרגיל.

</div>

## Controls

| Action | Keys |
| --- | --- |
| Steer | Left / Right, or A / D |
| Accelerate, brake | Up / Down, or W / S |
| Handbrake (drift) | Space |
| Nitro (extra gas) | Shift or N |
| Camera, look back | C, B |
| Reset car, pause | R, Esc |

Game controllers work too. Pickups and hazards can be turned off in Settings.

## Build

Needs Node.js 22 or later.

```sh
cd build && npm install && cd ..
build/bundle.sh                       # js/ -> app/
build/node_modules/.bin/electron app  # run it
build/ship.sh arm64                   # or x64: a zip in dist/
```

## Where things are

- `js/`: the game. `main.js` is the flow, menus, cameras and HUD; `physics.js` the handling and rivals; `track.js` the circuits;
  `car.js`, `world.js`, `sky.js`, `textures.js` and `fx.js` the graphics; `items.js` and `itemview.js` the pickups and hazards; `audio.js` all sound.
- `app/`: the Mac app shell (Electron).
- `build/`: build scripts and checks. `node build/sim.mjs`, `drift.mjs` and `items.mjs` test the driving without graphics.
  The other `.mjs` files drive the real game in Chrome and expect `python3 -m http.server 8123` running in this folder.

## Credits

[three.js](https://threejs.org) (MIT), [Electron](https://www.electronjs.org) (MIT), Barlow Condensed by The Barlow Project Authors (SIL Open Font License 1.1). Licence texts are in `licenses/`.
