<<<<<<< HEAD
# Night Shift Safety Band

Responsive React/Vite safety dashboard using the existing Firebase Authentication and Realtime Database project. It keeps the ESP32 feed at `/safety_band` and only displays readings received from the band.

## Run locally

1. Run `npm install` in this folder.
2. Keep the existing `.env` Firebase values. For a fresh local checkout, copy `.env.example` to `.env` and enter the values from the existing Firebase project.
3. Confirm Firebase Authentication Email/Password is enabled. Review and publish `database.rules.json` as described below.
4. Run `npm run dev` and open the local URL printed by Vite. Use `npm run build` for a production build.

The app reads `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_DATABASE_URL`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, and `VITE_FIREBASE_APP_ID`. Never put a Firebase service-account key in the browser app.

## Realtime Database structure

```text
/admins/{uid} = true
/users/{uid}
  name
  email
  workerId
  role                 "worker" | "admin"
  requestedRole        "worker" | "admin"
  approvalStatus       "pending" | "approved" | "rejected"
  approved             legacy compatibility boolean
  registeredAt         server timestamp
  approvedAt           server timestamp
  approvedBy           approving admin's Firebase Auth UID
  rejectedAt           server timestamp
  rejectedBy           rejecting admin's Firebase Auth UID
/safety_band           existing ESP32 sensor feed
```

`approvalStatus` is the current status field. For existing profiles that only have `approved`, the app continues to read that boolean as a fallback. Approval writes keep the compatibility boolean synchronized. No existing account or sensor data needs to be deleted.

## Login and registration

- `/login` presents separate Admin and Worker portal choices. Admin login verifies the authenticated UID's `/users/{uid}` profile, `role: "admin"`, and owner-controlled approval status. Workers register with Gmail and password, then sign in with those credentials.
- Worker registration collects name, age, Gmail, and password. The Firebase Auth UID keys a profile with `role: "worker"` and `approvalStatus: "pending"`; Workers cannot request or assign themselves the Admin role.
- Admin registration remains a separate owner-approved process. Admins can approve or reject Worker registrations. Approval decisions are written to Realtime Database with a server timestamp and the acting Admin UID. Pending and rejected Workers cannot open the Worker Dashboard.
- An Admin request does not create Admin access. A Firebase project owner must set that authenticated user's profile to `role: "admin"`, `approvalStatus: "approved"`, and `approved: true`. Client database rules permit only the initial pending profile write, so the registrant cannot grant their own approval. `/admins/{uid}: true` remains supported for existing owner-managed accounts.

## First admin

An owner must set up an Admin in Firebase Console using that account's Firebase Authentication UID:

1. Register through the app, selecting **Admin request**.
2. Copy that account's UID from Firebase Authentication.
3. In Realtime Database, update `/users/{UID}/role` to `admin`, `/users/{UID}/approvalStatus` to `approved`, and `/users/{UID}/approved` to `true`. Optionally maintain `/admins/{UID}` as boolean `true` for compatibility with existing owner tooling.

Client writes to `/admins` are denied. Add further Admin accounts using the same owner-managed process. The rules grant Admin data access only when the signed-in user's own profile is approved with the Admin role, or the UID is explicitly listed under `/admins`.

## Firebase Realtime Database rules

In `database.rules.json`, replace `REPLACE_WITH_EXISTING_ESP32_FIREBASE_AUTH_UID` with the UID of the Firebase Authentication account the ESP32 already uses. Then publish the rules in Firebase Console → Realtime Database → Rules. The ESP32 keeps its Firebase Authentication method and can write `/safety_band` only when authenticated as that UID. No other account can write sensor data. The rules deny public reads and writes, allow admins to read/manage worker profiles, and let workers read their own profile. Applying these rules replaces the prior public sensor-write rule; do not leave a public rule active.

## Existing profiles

Existing profiles using `approved: true/false` remain readable. The application maps `true` to approved and `false` to pending if `approvalStatus` is absent. Existing worker IDs display as unavailable until an admin adds them. An Admin profile must have `role: "admin"` and an approved status; an `/admins/{uid}: true` entry remains compatible with existing owner tooling.

## Sensor data

The app subscribes to `/safety_band` and displays available `heartRate`, `fingerDetected`, `motionG`, `sos`, `fall`, `hrAlert`, `latitude`, `longitude`, `altitude`, `city`, `region`, and `country` values. Missing data is displayed as unavailable. The admin dashboard monitors the current shared feed; it does not infer per-worker device assignment.

## Project layout

```text
src/
  components/   reusable access, status, sensor, and loading components
  firebase/     Firebase initialization using the existing environment variables
  layouts/      authentication layout
  pages/        portal selection, registration, approvals, and dashboards
  services/     Firebase Authentication and Realtime Database operations
  styles/       responsive application styling
database.rules.json
```
=======
# # Night Shift Safety Band
 
A smart wearable device that detects falls, unconsciousness, and electric shock in night-shift workers, then automatically alerts emergency contacts with GPS location.
 
## Problem Statement
 
Night-shift workers face 30% higher injury rates due to fatigue, with limited help available when accidents occur. National data shows 24,000+ fall deaths and 12,971 electrocution deaths annually in India alone.
 
## Key Features
 
1. **Fall Detection**: Monitors sudden impact followed by stillness using motion sensors
2. **Unconsciousness Detection**: Combines abnormal heart rate with no movement
3. **Electric Shock Detection**: Detects violent jerks with heart rate spikes
4. **10-Second Cancel Window**: Worker can press button to cancel false alarms
5. **Automatic Escalation**: Alerts first contact, then second if no response
6. **Ambulance Connection**: Sends location to nearest ambulance service
7. **Manual SOS Button**: Worker can manually trigger help
 
## How It Works
 
1. Continuously monitors motion, heart rate, and GPS
2. Detects three events: fall (impact + stillness), unconsciousness (no movement + abnormal pulse), or electric shock (violent jerk + heart rate spike)
3. Vibrates for 10 seconds to give worker chance to cancel
4. If unanswered, escalates to first contact → second contact → ambulance → hospital
5. Sends live GPS location to emergency services
 
## Components Used
 
- ESP32 (main controller)
- MPU6050 (accelerometer/gyroscope)
- MAX30102 (heart rate sensor)
- ACTIVE BUZZER
- PUSH BUTTON
- OLED DISPLAY
 
## Why This Solution?
 
- Detects multiple emergency types simultaneously
- Gives worker 10 seconds to cancel false alarms
- Full chain from worker to hospital
- Low-cost (~2,000-3,000 INR) prototype
- Solves critical safety gap for night-shift workers
 
## Simulation Results
 
- ESP32 successfully connected to MPU6050 sensor (simulation)
- Sensor detects stillness vs motion accurately
- Fall detection logic being tested in simulation
 
## Next Steps
 
- Build physical prototype with actual hardware
- Cancel button and active buzzer testing
- Implement cloud alert system with GPS location
- Test with real fall scenarios and false alarm prevention
 
## References
 
- OSHA worker fatigue guidelines
- NIOSH (CDC) shiftwork safety
- NCRB India 2022 accident statistics
- National Safety Council fatigue data
>>>>>>> 8f250c778c0ef372b22f241c95dca8d8c9b1f82b
