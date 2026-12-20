# Night Shift Safety Band

A smart wearable safety system designed to protect night-shift workers by monitoring health and movement conditions and displaying available emergency sensor information through a real-time dashboard.

The project combines an ESP32-based wearable device with a responsive React/Vite web application using Firebase Authentication and Realtime Database.

## Problem Statement

Night-shift workers can face safety risks due to fatigue, accidents, falls, and medical emergencies. In situations where workers cannot request help themselves, timely detection and access to emergency information are important.

The Night Shift Safety Band aims to improve worker safety through wearable sensors, emergency alerts, GPS information, and a centralized monitoring dashboard.

## Key Features

1. **Fall Detection:** Uses motion sensor readings to identify possible falls.
2. **Unconsciousness Monitoring:** Combines available heart-rate and movement information to identify potential emergencies.
3. **Electric Shock Detection:** Intended to identify possible electric-shock-related events through sensor readings.
4. **Emergency Cancel Window:** Provides a planned opportunity for workers to cancel false alarms.
5. **Automatic Escalation:** Designed to escalate emergency notifications to designated contacts.
6. **Location Tracking:** Displays available GPS coordinates and location information.
7. **Manual SOS:** Supports emergency SOS information from the wearable device.
8. **Admin Dashboard:** Allows authorized administrators to monitor sensor information and manage worker accounts.
9. **Worker Dashboard:** Allows approved workers to access their dashboard.
10. **Registration and Approval:** Workers can register, while administrators review registration requests.

## How It Works

1. The ESP32 wearable device collects sensor information.
2. Sensor readings are sent to the Firebase Realtime Database under `/safety_band`.
3. The web application subscribes to the database and displays available sensor readings.
4. Administrators can monitor the shared sensor feed and manage worker profiles.
5. Workers can access the application after their accounts are approved.

## Components Used

### Hardware

- ESP32 – Main microcontroller.
- MPU6050 – Accelerometer and gyroscope.
- MAX30102 – Heart-rate sensor.
- Active Buzzer – Audio alerts.
- Push Button – Manual input.
- OLED Display – Displays device information.

### Software

- React
- Vite
- JavaScript
- Firebase Authentication
- Firebase Realtime Database
- HTML and CSS

## Run Locally

1. Install Node.js.
2. Open the project folder in a terminal.
3. Install dependencies:

   `npm install`

4. Configure the Firebase environment variables.
5. Start the development server:

   `npm run dev`

6. Open the local URL displayed by Vite.

To create a production build:

`npm run build`

## Environment Variables

The application uses the following Firebase environment variables:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_DATABASE_URL`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

For a fresh local setup, copy `.env.example` to `.env` and enter the appropriate Firebase configuration values.

Never expose Firebase service-account keys or other private credentials in the browser application.

## Login and Registration

- The login page provides separate Admin and Worker portal options.
- Workers can register using their name, age, Gmail address, and password.
- Worker accounts are initially assigned the `pending` approval status.
- Administrators can approve or reject worker registrations.
- Only approved workers can access the Worker Dashboard.
- Admin access is controlled through owner-managed Firebase account permissions.
- Workers cannot grant themselves administrator access.

## First Admin Setup

An owner must configure the first administrator through Firebase Console:

1. Register an account using the Admin request option.
2. Copy the account's Firebase Authentication UID.
3. Update the corresponding Realtime Database profile:
   - `role: "admin"`
   - `approvalStatus: "approved"`
   - `approved: true`

The `/admins/{uid}` compatibility entry can also be maintained for existing owner-managed accounts.

## Firebase Realtime Database Structure

The application uses the following database paths:

```text
/admins/{uid} = true

/users/{uid}
  name
  email
  workerId
  role
  requestedRole
  approvalStatus
  approved
  registeredAt
  approvedAt
  approvedBy
  rejectedAt
  rejectedBy

/safety_band
  Existing ESP32 sensor feed
```

The `approvalStatus` field is the current account approval field. Existing profiles using the `approved` boolean remain supported as a compatibility fallback.

## Firebase Realtime Database Security Rules

The project includes `database.rules.json` for controlling access to Firebase Realtime Database.

Before publishing the rules:

1. Replace `REPLACE_WITH_EXISTING_ESP32_FIREBASE_AUTH_UID` with the Firebase Authentication UID already used by the ESP32.
2. Open Firebase Console.
3. Navigate to Realtime Database → Rules.
4. Review and publish the rules.

The rules are designed to:

- Deny public database reads and writes.
- Allow authorized administrators to manage worker profiles.
- Allow workers to read their own profiles.
- Restrict sensor writes to the existing ESP32 authentication account.
- Prevent users from granting themselves administrator approval.

## Sensor Data

The application subscribes to the `/safety_band` database path and displays available values, including:

- Heart rate
- Finger detection
- Motion readings
- SOS status
- Fall status
- Heart-rate alert
- Latitude and longitude
- Altitude
- City
- Region
- Country

Unavailable sensor values are displayed as unavailable.

The Admin Dashboard monitors the current shared sensor feed. It does not assume individual device assignments to workers.

## Project Layout

```text
src/
  components/   Reusable UI and status components
  firebase/     Firebase initialization
  layouts/      Authentication layouts
  pages/        Registration, approvals and dashboards
  services/     Firebase operations
  styles/       Application styling

database.rules.json
```

## Simulation and Testing

The hardware development and simulation work includes:

- ESP32 sensor connectivity testing.
- MPU6050 motion and stillness monitoring.
- Fall-detection logic testing.
- Firebase integration for sensor data.
- Dashboard testing for available sensor readings.

Hardware and emergency-alert functionality should be tested with the actual device before being considered fully operational.

## Future Improvements

- Complete physical wearable prototype testing.
- Improve false-alarm prevention.
- Test the emergency cancel button and buzzer.
- Integrate and verify cloud-based emergency notifications.
- Improve GPS-based emergency location sharing.
- Conduct real-world testing under controlled conditions.

## References

- OSHA worker fatigue guidelines.
- NIOSH (CDC) shiftwork safety resources.
- NCRB India accident statistics.
- National Safety Council fatigue resources.
