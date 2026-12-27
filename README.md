# SmartDrive AI (Team NEXGEN)

A demo web app: pothole warnings matched to your car, voice control of a simulated car, and theft alerts that survive going offline.

## What you need
Python 3.10+, Node.js 20.19+, Chrome or Edge, and internet (`npm install`, map tiles, voice recognition and the face model use it).

## Run it
Terminal 1 (server):

    cd api
    python -m venv .venv
    .venv\Scripts\activate          # Mac/Linux: source .venv/bin/activate
    pip install -r requirements.txt
    uvicorn main:app --port 8000

Terminal 2 (app):

    cd web
    npm install
    npm run dev

Open http://localhost:5173. The demo owner PIN is 1234 (set SMARTDRIVE_PIN to change it).

### On a phone (same Wi-Fi)
Use `npm run phone` instead of `npm run dev`, open the https "Network" address it prints, and accept the certificate warning.

## Run as an Android app (Android Studio)
You need Android Studio 2025.2.1 or newer and Node.js 22+. The app still uses the server on your laptop.

1. Start the server so the phone can reach it (change the PIN):

        cd api
        set SMARTDRIVE_PIN=4821          # Windows cmd. PowerShell: $env:SMARTDRIVE_PIN="4821"  Mac/Linux: export SMARTDRIVE_PIN=4821
        uvicorn main:app --host 0.0.0.0 --port 8000

2. Build the app and copy it into the Android project:

        cd web
        npm install
        npm run android

3. In Android Studio choose Open, select the `web/android` folder and wait for Gradle sync to finish.
4. Pick a phone (USB debugging on) or an emulator and press Run.
5. In the app, tap the settings button (top right), type the server address and press Connect:
   - Emulator: `http://10.0.2.2:8000` (already filled in)
   - Real phone: `http://<laptop IP>:8000`. Find the IP with `ipconfig` (Windows) or `ifconfig` (Mac/Linux). Put both on your own phone hotspot and allow Python through the firewall.
6. Allow camera, location and microphone when asked.

The zip may hold an older web build inside `web/android`. Always run `npm run android` before pressing Run, or you will see the old screens.

To make an APK to share: Build menu > Build APK(s) (the wording varies by Android Studio version).
After changing anything in `web/src`, run `npm run android` again.
Use this only on a network you trust: traffic to the laptop is not encrypted.

## The new look
- **Layout:** small title, floating tab bar at the bottom, server address in the settings popup.
- **Style:** bright liquid-glass theme, bubble pop-ups for alerts and command results, soft animations (off if the phone asks for reduced motion).
- **Font:** DM Sans, bundled in `web/src/fonts` (SIL Open Font License). System pop-ups such as Android's speech dialog still use the phone's font.
- **Map:** MapLibre GL with the free OpenFreeMap "liberty" style (no key). Full screen, "my location" button, coloured pothole pins, slide-up card. Needs internet and a WebView with WebGL2.
- **Simulator:** same chase view in daytime colours, with new steering keys, pedals, gear switch and STOP.
- **Fixed:** alerts waiting on an offline car are now saved, so switching tabs or closing the app no longer loses them.

### First build after this update
Run `npm install` again (Leaflet was removed, MapLibre added; `package-lock.json` updates itself, so do not use `npm ci` the first time), then `npm run android`.

### What has and has not been checked
Checked in desktop Chromium, with your server code running on a stand-in for FastAPI, and stand-ins for MapLibre, Capacitor, speech, text to speech and the face model:
- 32 feature checks at 320, 360, 390 and 412 px: login, commands, unlock popup, simulator, offline alerts, attacks, CarFit, pothole report and resolve, signs, settings, ESP32 screen.
- No overlapping or clipped controls at those widths, plus 390x640, landscape and desktop sizes.

**Not checked:** `npm install`, the Vite build or dev server, the real MapLibre map and OpenFreeMap tiles, `cap sync`, Android Studio, a real phone, real voice, camera and face model, a real ESP32 or Supabase, and `test_app.py` with real FastAPI.

Before presenting, run it on your phone and check: the map draws with roads and labels; pins stay in place while you pan and zoom; "my location" asks permission and moves there; nothing sits under the status bar; holding Accelerate works; voice works.

## Dark mode
Settings (top right) > Dark mode. The choice is remembered.

## Host it (Render + Supabase)
Not yet tried on real accounts.
1. Supabase: new project, run `api/supabase.sql` in the SQL editor, copy the Project URL and a Secret key.
2. Push this folder to GitHub.
3. Render: New > Web Service. Root Directory `api`, Build `pip install -r requirements.txt`, Start `uvicorn main:app --host 0.0.0.0 --port $PORT`. Set SMARTDRIVE_PIN, SUPABASE_URL and SUPABASE_SERVICE_KEY.
4. Optional: put the Render address in `web/src/api.js` in place of `http://10.0.2.2:8000`, then run `npm run android`.

## Email login (optional)
Off unless the server has SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. In Supabase turn off "Confirm email" for demos, and turn off new sign-ups once your testers have accounts. Remove SUPABASE_PUBLISHABLE_KEY to switch login off. The account controls who can use the server; the owner PIN still controls the car. All accounts share the same data.

## Training in Colab
Upload `api/train_colab.ipynb` to Google Colab and follow it.

## Google sign-in, hidden server address, My vehicle
- Server address: put your Render address in `web/src/config.js`. The box is then hidden (tap the "Settings" title 7 times to show it). This hides it from view only; it is not secret.
- Google: in Google Cloud create an OAuth client of type "Web application" with redirect URI `https://<project>.supabase.co/auth/v1/callback`; publish the consent screen. In Supabase enable the Google provider with that ID and secret, and add `com.nexgen.smartdrive://login` to the redirect URLs. On Render set `GOOGLE_LOGIN=1`. Run `npm install` again (adds @capacitor/app).
- My vehicle: optional, any make, model and year. CarFit uses the entered clearance, or a typical value for the body type.

## Change the app icon
Android Studio: right-click `app` > New > Image Asset > Launcher Icons, keep the name `ic_launcher`, choose your square PNG (1024x1024), Next, Finish, then Run.

## Demo script
1. Road safety tab: tap "large" on the card to report a pothole. A pin drops on the map; tap the pin for details or to mark it resolved.
2. Slide the card up. Keep speed at 30 and switch SUV to sedan: medium becomes high, advisory 20 becomes 15.
3. My car tab: log in, press "Speak a command", say "open window".
4. Take the car offline, simulate a break-in (1 waiting), reconnect: the alert arrives with both times.
5. Hold "Accelerate", then take the car offline. Press "Simulate towing", wait, reconnect: the trail and alert arrive.
6. Toggle the tyre fault on the health panel.
7. Driver alert tab: start the camera and close your eyes for 2 seconds (first load needs internet).
8. Road safety tab: slide the card up and press "Demo: 30 sign". The speed-limit sign on the map changes to 30.

## Real pothole detection (phase 4)
Without a model the camera shows video but detects nothing; use the report buttons.
1. Download a pothole dataset in YOLOv8 format from Roboflow Universe. Check its licence.
2. On Google Colab (GPU): `pip install ultralytics`, upload `api/train.py` and the dataset, then run `python train.py data.yaml`.
3. Put `pothole.pt` in `api/models/`.
4. `pip install -r requirements-ai.txt`, then restart the server.

## Optional: Supabase (not yet tried against a real project)
1. Create a project and run `api/supabase.sql` in its SQL editor.
2. Set SUPABASE_URL and SUPABASE_SERVICE_KEY before starting the server. Never put the service key in the web folder or GitHub.

## Traffic sign model
Same steps as potholes: get a traffic sign dataset whose class names include the number (for example "speed_limit_30") and "stop", train with `train.py`, then save the result as `api/models/signs.pt`.

## ESP32 module (for later)
The app works without a board. When you have one:
1. Open `firmware/smartdrive_esp32/smartdrive_esp32.ino` in Arduino IDE. Set the Wi-Fi name, password and a long SHARED_KEY, then upload. Connect LEDs (with resistors) to pins 25, 26 and 27.
2. Read the board's IP address in Serial Monitor (115200).
3. Put the board and laptop on the same hotspot. Log in on "My car", open the "ESP32" tab, enter the address and key, Save, then Test connection.
4. Tick "Send commands to the ESP32", Save, and try "open window".

Check the pins against your exact board. Driving controls are never sent to hardware.

## New in this version
Chase-view driving adapted from AEGIS Drive AI (hold to drive), offline location track, security lab (replay, expired and forged attacks) and CarFit for any car ("Other car" takes your ground clearance).

## Test
    cd api
    pip install httpx
    python test_app.py

## Split between two people
| Person | Files | Owns |
| --- | --- | --- |
| A | api/road.py, web/src/Road.jsx, web/src/MapView.jsx, web/src/Driver.jsx, api/train.py | Detection, map, CarFit, drowsiness |
| B | api/car.py, web/src/Car.jsx, web/src/DriveView.jsx, web/src/Track.jsx, web/src/Health.jsx | Security, voice, simulator, offline alerts |

Shared: api/main.py, api/store.py, web/src/main.jsx, api.js, style.css, toast.jsx, Settings.jsx, icons.jsx.

## Honest limits (say these if judges ask)
- Data is in a local SQLite file unless you set up Supabase. PostGIS is not used: distance is calculated in Python.
- Camera detection of potholes and signs needs trained models. The ESP32 sketch has not been compiled or tried on a board.
- Vehicle health and suspicious-activity rules are simulated and simple.
- Login is one demo PIN. The device key is sent once at login, so use HTTPS outside your own laptop. Sessions end when the server restarts.
- Commands are signed (HMAC); encryption comes from HTTPS, not from the signature.
- CarFit uses assumed pothole depths and example clearances. It is experimental and advisory only.
- The car is simulated. No public-road remote driving.
- The map needs internet; there is no offline map.
