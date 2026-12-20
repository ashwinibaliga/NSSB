# Night Shift Safety Band (NSSB)

A smart wearable safety monitoring system designed to improve the safety of night-shift workers through sensor-based monitoring, real-time data updates, and a centralized web dashboard.

The project integrates an ESP32-based wearable device with a responsive React/Vite web application using Firebase Authentication and Firebase Realtime Database.

---

## 1. Problem Statement

Night-shift workers may face safety risks due to fatigue, workplace accidents, falls, and medical emergencies. During emergencies, workers may be unable to request assistance themselves.

The Night Shift Safety Band aims to address these challenges through wearable sensor technology, emergency-status monitoring, GPS information, and an administrator monitoring dashboard.

## 2. Key Features

1. **Fall Detection:** Uses motion sensor readings to identify possible falls.
2. **Unconsciousness Monitoring:** Uses available heart-rate and movement information to identify potential emergencies.
3. **Electric Shock Detection:** Designed to identify possible electric-shock-related events through sensor readings.
4. **Emergency Cancel Window:** Planned functionality to allow workers to cancel false alarms.
5. **Automatic Escalation:** Designed to escalate emergency notifications to designated contacts.
6. **Location Tracking:** Displays available GPS coordinates and location information.
7. **Manual SOS:** Supports emergency SOS information received from the wearable device.
8. **Admin Dashboard:** Allows authorized administrators to monitor sensor information and manage worker accounts.
9. **Worker Dashboard:** Provides approved workers access to their dashboard.
10. **Registration and Approval:** Allows workers to register and administrators to approve or reject registration requests.

**Implementation note:** Emergency escalation, ambulance integration, and physical-device alert functionality require hardware and end-to-end testing before being considered fully operational.

## 3. Technologies Used

### Frontend
- React
- JavaScript
- HTML
- CSS
- Vite

### Backend and Database
- Firebase Authentication
- Firebase Realtime Database

### Hardware Components
- ESP32 – Main microcontroller.
- MPU6050 – Accelerometer and gyroscope.
- MAX30102 – Heart-rate sensor.
- Active Buzzer – Audio alerts.
- Push Button – Manual input.
- OLED Display – Displays device information.

## 4. System Workflow

1. The ESP32 wearable device collects sensor information.
2. Sensor readings are sent to Firebase Realtime Database under `/safety_band`.
3. The React application subscribes to the database and displays available sensor readings.
4. Administrators can monitor the shared sensor feed and manage worker profiles.
5. Workers can register and wait for administrator approval.
6. Approved workers can access the Worker Dashboard.
7. Pending and rejected workers cannot access the Worker Dashboard.

## 5. Installation and Run Instructions

### Prerequisites

Before running the project, install:

- Node.js
- npm
- Git
- Access to the existing Firebase project

### Step 1: Clone the Repository

```bash
git clone https://github.com/ashwinibaliga/NSSB.git
```

### Step 2: Navigate to the Project Folder

```bash
cd NSSB
```

### Step 3: Install Dependencies

```bash
npm install
```

### Step 4: Configure Environment Variables

Create a `.env` file in the project root.

Copy the required Firebase configuration values from `.env.example` into the `.env` file.

Refer to the Environment Variables section below.

### Step 5: Start the Development Server

```bash
npm run dev
```

Open the local URL displayed in the terminal by Vite.

### Step 6: Create a Production Build

```bash
npm run build
```

### Step 7: Preview the Production Build

```bash
npm run preview
```

## 6. Environment Variables

The application uses the following Firebase environment variables:

| Variable | Purpose |
|---|---|
| `VITE_FIREBASE_API_KEY` | Firebase API configuration |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase authentication domain |
| `VITE_FIREBASE_DATABASE_URL` | Realtime Database URL |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project identifier |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase storage configuration |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase messaging configuration |
| `VITE_FIREBASE_APP_ID` | Firebase application identifier |

### Environment Setup

1. Locate `.env.example` in the project folder.
2. Copy its contents into a new `.env` file.
3. Enter the appropriate Firebase configuration values.
4. Save the file.
5. Restart the development server if it is already running.

**Security:** Never commit `.env` files, Firebase service-account keys, passwords, or other private credentials to GitHub. Browser-side Firebase configuration must not contain service-account private keys.

## 7. Testing Instructions

The following checks can be performed to verify the application.

### A. Application Setup Test

Run:

```bash
npm install
npm run dev
```

Verify that the application starts and the login page loads.

### B. Production Build Test

Run:

```bash
npm run build
```

Verify that Vite completes the production build without errors.

### C. Production Preview Test

Run:

```bash
npm run preview
```

Verify that the production build can be opened in the browser.

### D. Authentication Testing

1. Open the application.
2. Verify that the Admin and Worker portal options are displayed.
3. Test Worker registration using valid details.
4. Verify that new Worker accounts receive pending approval status.
5. Test login using valid credentials.

### E. Admin Approval Testing

1. Log in using an authorized Admin account.
2. Open the worker management or approval section.
3. Verify that pending Worker registrations are displayed.
4. Test the approve and reject actions.
5. Verify that approval status is updated.

### F. Dashboard Access Testing

1. Verify that approved Workers can access the Worker Dashboard.
2. Verify that pending Workers cannot access it.
3. Verify that rejected Workers cannot access it.
4. Verify that unauthorized users cannot access Admin functionality.

### G. Sensor Data Testing

1. Connect the existing ESP32 sensor feed to Firebase.
2. Verify that the application receives available readings from `/safety_band`.
3. Check the displayed heart-rate and motion information.
4. Verify available SOS, fall-status, and GPS information.
5. Confirm that missing sensor values are displayed as unavailable.

**Note:** These are verification procedures, not claims that every test has already passed. Hardware-dependent functionality must be tested using the actual device.

### Available npm Commands

| Command | Description |
|---|---|
| `npm install` | Installs project dependencies |
| `npm run dev` | Starts the development server |
| `npm run build` | Creates a production build |
| `npm run preview` | Previews the production build |

The current project configuration does not define a separate automated test script.

## 8. System Architecture

The application follows a frontend, Firebase service, and hardware integration architecture.

### Architecture Overview

```text
       ESP32 Wearable Device
                |
                v
       Sensor Data Collection
                |
                v
     Firebase Realtime Database
          /safety_band
                |
                v
       React / Vite Application
                |
        +-------+-------+
        |               |
        v               v
   Admin Portal    Worker Portal
        |               |
        v               v
  Worker Approval   Worker Dashboard
  and Management    (Approved Users)
        |
        v
  Firebase Authentication
  and User Profiles
```

### Project Folder Structure

```text
NSSB/
│
├── public/
│
├── src/
│   ├── components/
│   │
│   ├── firebase/
│   │
│   ├── layouts/
│   │
│   ├── pages/
│   │
│   ├── services/
│   │
│   └── styles/
│
├── database.rules.json
├── .env.example
├── firebase.json
├── index.html
├── package.json
├── package-lock.json
├── vite.config.js
└── README.md
```

### Architecture Components

- **Components:** Contains reusable interface elements, status indicators, sensor displays, and loading components.
- **Firebase:** Handles Firebase initialization and configuration.
- **Layouts:** Provides application layouts and authentication-related structure.
- **Pages:** Contains portal selection, registration, approval management, and dashboards.
- **Services:** Handles Firebase Authentication and Realtime Database operations.
- **Styles:** Contains responsive application styling.
- **Database Rules:** Defines access permissions for Firebase Realtime Database.

## 9. Firebase Authentication and User Management

The application uses Firebase Authentication with Email/Password authentication.

### Login and Registration

- The login page provides separate Admin and Worker portal options.
- Workers register using their name, age, Gmail address, and password.
- Worker registration creates a profile with `role: "worker"` and `approvalStatus: "pending"`.
- Administrators can approve or reject Worker registrations.
- Workers cannot assign themselves the Admin role.

### First Admin Setup

The first administrator must be configured by the Firebase project owner.

1. Register an account using the Admin request option.
2. Copy the account's Firebase Authentication UID.
3. Update the corresponding Realtime Database profile:

```text
role: "admin"
approvalStatus: "approved"
approved: true
```

The `/admins/{uid}` entry can also be maintained for compatibility with existing owner-managed accounts.

## 10. Firebase Realtime Database Structure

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

The `approvalStatus` field is the current account approval field.

Supported statuses:

- `pending`
- `approved`
- `rejected`

Existing profiles using the `approved` boolean are supported as a compatibility fallback.

## 11. Firebase Realtime Database Security Rules

The project includes `database.rules.json` to control database access.

Before publishing the rules:

1. Replace `REPLACE_WITH_EXISTING_ESP32_FIREBASE_AUTH_UID` with the UID of the Firebase Authentication account already used by the ESP32.
2. Open Firebase Console.
3. Navigate to Realtime Database.
4. Select the Rules section.
5. Review and publish the rules.

The rules are designed to:

- Deny public database reads and writes.
- Allow authorized administrators to read and manage worker profiles.
- Allow workers to read their own profiles.
- Restrict sensor writes to the authorized ESP32 account.
- Prevent users from granting themselves administrator approval.

## 12. Sensor Data

The application subscribes to the `/safety_band` database path and displays available sensor values, including:

- Heart rate
- Finger detection
- Motion readings
- SOS status
- Fall status
- Heart-rate alert
- Latitude
- Longitude
- Altitude
- City
- Region
- Country

Missing sensor information is displayed as unavailable.

The Admin Dashboard monitors the current shared sensor feed and does not assume individual device assignments to workers.

## 13. Simulation and Development Testing

The hardware development and simulation activities include:

- ESP32 sensor connectivity testing.
- MPU6050 motion and stillness monitoring.
- Fall-detection logic testing.
- Firebase integration for sensor data.
- Dashboard testing for available sensor readings.

Physical hardware and emergency-alert functionality require further verification with the actual wearable device before being considered fully operational.

## 14. Future Improvements

- Complete physical wearable prototype testing.
- Improve false-alarm prevention.
- Test the emergency cancel button and buzzer.
- Integrate and verify cloud-based emergency notifications.
- Improve GPS-based emergency location sharing.
- Conduct real-world testing under controlled conditions.

## 15. References

- OSHA worker fatigue guidelines.
- NIOSH (CDC) shiftwork safety resources.
- NCRB India accident statistics.
- National Safety Council fatigue resources.

---

## Conclusion

The Night Shift Safety Band combines wearable sensor technology, Firebase services, and a responsive web dashboard to support night-shift worker safety.

The application provides authentication, role-based access, worker registration and approval, and real-time sensor monitoring capabilities. The system is designed to provide a foundation for future hardware integration and emergency assistance improvements.
