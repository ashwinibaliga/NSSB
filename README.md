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
2. Copy its
