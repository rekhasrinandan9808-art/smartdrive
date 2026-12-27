# What has been built

SmartDrive AI is a prototype: a React app (also packaged for Android with Capacitor) and a Python FastAPI server. The car is simulated.

## Road safety
- **Map:** MapLibre with OpenFreeMap (OpenStreetMap data), your position and pothole pins coloured by size.
- **RoadShadow:** reports within 15 m merge into one hazard. Confidence rises with each different device (3 = 100%). Hazards can be marked resolved.
- **CarFit (experimental):** score = assumed pothole depth / ground clearance x speed / 30. Shows low, medium or high risk and speaks an advisory speed, never above the legal limit.
- **Camera detection:** sends one frame a second to the server. Works once trained YOLO models are added.
- **Traffic signs:** a speed-limit sign changes the legal limit. Demo buttons work without a model.

## Vehicle control and security
- **Owner login:** PIN, then the device gets its own signing key.
- **Command gateway:** commands are signed, expire after 30 s and cannot be replayed. Doors do not unlock while moving.
- **Voice and buttons:** windows, door locks, AC. Voice alone is never authentication.
- **Drive simulator:** chase view with hold-to-drive controls, gears and speed gauge.
- **Security lab:** replay, expired and forged commands are refused.
- **Anti-theft:** alerts for forced door, towing and repeated wrong PINs.
- **Offline tracking:** alerts and locations wait while offline, then sync with their original times.

## ESP32 module
- Settings tab for address, key and pins, plus a connection test. Off by default.
- Approved commands are forwarded to the board, signed with a one-time value. A starter Arduino sketch is included.

## Extras
- **Driver alert:** MediaPipe warns when eyes stay closed for 1.5 s.
- **Vehicle health:** simulated fuel, battery, temperature and tyre pressure.

## Not done or not verified
- No trained pothole or sign model is included.
- The Android project has not been compiled or run on a device.
- Voice, camera, drowsiness and Supabase are untested.
- PostGIS is not used. The ESP32 sketch is untested on hardware. Security is demo level.
