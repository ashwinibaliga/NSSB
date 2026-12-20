# Worker, Supervisor, and Admin accounts

The existing React app uses one common authentication screen with Login and
Register modes and a Worker / Supervisor / Admin selector. Firebase
Authentication stores the email/password credential; passwords are never
written to Realtime Database. Forgot Password uses Firebase's password reset
email flow.

Registration uses Firebase Authentication plus direct Realtime Database
writes. The Realtime Database rules permit a signed-in user to create only
their own pending profile, with an email matching their Auth token. A role
selected in the browser never grants dashboard access:

- Admin requests remain pending until an existing Admin approves the request
  from the existing Admin Dashboard, or a Firebase project owner provisions
  approval. Admin registration cannot add the user to `/admins`.
- Supervisor requests are listed in the Admin Dashboard and must be approved
  there before sign-in or joining-code use.
- Worker requests remain pending until an Admin approves them. The database
  rules verify the submitted active Supervisor code and approved Supervisor
  before allowing the Worker profile and assignment to be saved. Supervisors
  see only approved assigned Workers.

## Supervisor joining codes

After a Supervisor profile is created, the client uses the browser's
cryptographically secure random-number generator to reserve a unique
`NSSB-XXXXXXXX` code in Realtime Database. Security rules allow only that
Supervisor to reserve or remove their own code mapping. The Supervisor sees it
on `/supervisor`, can copy it, and can request a replacement. A Worker can read
only an exact code path, and the rules validate that its mapping, active code,
and approved Supervisor profile all agree before allowing registration.

Workers must submit a valid code when registering. The profile write rule
checks the code index and approved Supervisor again, then binds the new
pending Worker profile to one `supervisorUid`. A separate rule permits that
Worker to add only their own assignment at
`/supervisorAssignments/{supervisorUid}/{workerUid}: true`. Workers cannot
change their profile or supervisor after creation; Admins retain assignment
management permissions.

## Realtime Database paths

```text
/users/{uid}                            private account/profile
  role                                  worker | supervisor | admin
  requestedRole                         registration request
  approvalStatus                        pending | approved | rejected
  workerId                              Worker UID-derived ID
  supervisorUid                         set only on initial Worker creation
  supervisorCode                        submitted Worker code; never supervisor-readable
/supervisorProfiles/{supervisorUid}/joiningCode
/supervisorCodes/{code}                 code -> supervisor UID; no list/read at parent
/supervisorAssignments/{supervisorUid}/{workerUid}
/safety_band                            existing ESP32 feed; Admin only
/workerSensors/{workerUid}/latest       server-mirrored latest reading/heartbeat
/workerAlerts/{workerUid}/{alertId}     server-mirrored genuine alerts
/workerSafetyHistory/{workerUid}/events/{eventKey}
```

Only the account owner and Admins can read full user profiles. A Supervisor can
read only the assigned worker's name, Worker ID, role, and approval state, plus
that assigned worker's mirrored sensors, alerts, and history. A Worker can
read an exact joining-code mapping only when its Supervisor is approved; the
code-index parent cannot be listed. The Admin Dashboard keeps its existing
shared feed and approval workflow; it also approves pending Supervisor and
Admin requests.

## ESP32 heartbeat and history requirements

There is **no ESP32 firmware source in this repository**. The existing
`/safety_band` connection is a shared feed and cannot identify which Worker
owns a band. The Admin feed remains unchanged. To enable per-worker monitoring,
update firmware to include the authenticated Worker's `workerUid` and
`workerId` in every `/safety_band` sensor/heartbeat update. `workerId` must
match that Worker profile. The Function timestamps each accepted update using
the Firebase event time and mirrors it to
`/workerSensors/{workerUid}/latest`; the browser never invents live readings.

For durable graph history, send each confirmed fall or normal-activity event
with a stable, unique `eventId`, timestamp, and `eventType` of `FALL_DETECTED`
or `NORMAL_ACTIVITY` (or the matching explicit boolean). Do not allocate a new
event ID when retrying the same event. Real emergency alerts should likewise
include `workerUid`, matching `workerId`, and a stable alert ID. A cancelled
history event is recorded only on a real alert transition to `cancelled`.
Server-side transactions hash IDs and prevent duplicate history entries on
function retries/reconnects.

For the default 60-second timeout, have firmware send a heartbeat at least
every 30 seconds. Keep the existing ESP32 Firebase Authentication identity and
existing sensor logic; add the assigned worker identity and heartbeat values
to the existing feed. For example:

```json
{
  "workerUid": "<worker Firebase Auth UID>",
  "workerId": "NSSB-<worker UID>",
  "heartRate": 76,
  "motionG": 1.02,
  "eventType": "HEARTBEAT"
}
```

For a confirmed incident, write its event ID and event type in that same
existing feed (or the existing `/emergencyAlerts/{alertId}` format):

```json
{
  "workerUid": "<worker Firebase Auth UID>",
  "workerId": "NSSB-<worker UID>",
  "eventId": "<stable unique ID reused for retries>",
  "eventType": "FALL_DETECTED",
  "timestampMs": 1790000000000
}
```

The default sensor timeout is **60 seconds**. Set
`VITE_SENSOR_OFFLINE_TIMEOUT_SECONDS` to another positive number to adjust it.
Both Worker and Supervisor views use the latest server-mirrored sensor
timestamp, not Firebase login state. A Firebase listener updates the view when
readings change, and the UI checks the timeout every five seconds.

The Admin dashboard provisions the ten requested names as profile-only records
under `/workerDirectory`. These records have no Firebase Authentication
accounts, emails, passwords, sensor readings, or generated safety history.
They are deduplicated against registered worker accounts by name and Worker ID.
When an approved `ashwini01@gmail.com` Supervisor exists, new directory records
are assigned to that account; otherwise they remain unassigned until an Admin
selects an approved Supervisor. The joined-worker total counts unique approved
Worker IDs with a live Firebase supervisor assignment.

Supervisors can see assigned approved directory profiles, but the profiles
cannot sign in or receive sensor events unless a real Auth-backed worker
account is registered. All worker detail graphs, including Sandeepan Boss's,
remain empty until REAL events arrive from that worker's Firebase history.
Directory profiles and sensor/event data remain separate.

## Deploy and verify

1. Enable Email/Password in Firebase Authentication.
2. Publish `database.rules.json`; keep the existing ESP32 Auth UID placeholder
   configured as described in `README.md`.
3. Registration and Supervisor code generation do not require a Cloud
   Function. Deploy Functions only for the existing TTS and sensor-mirroring
   features if they are used:

   ```powershell
   firebase deploy --only database,functions
   ```

4. Register an Admin request and approve it using an existing Admin or a
   trusted project owner. Use that Admin to approve Supervisor and Worker
   registrations.
5. Register a Supervisor; approve it; sign in; and copy the displayed code.
   Register a Worker using that code and approve the Worker. Confirm it appears
   only in that Supervisor's roster.
6. With compatible ESP32 firmware sending identity and heartbeat updates,
   verify ACTIVE, wait beyond the timeout for INACTIVE, then send another
   heartbeat to see ACTIVE return. Exercise fall, normal, and cancelled
   events with unique stable IDs and verify only that Worker's REAL graph
   changes.
7. Verify Worker accounts see only their own feed/history, Supervisors cannot
   open unassigned Worker details, and Admins still use the existing `/admin`
   dashboard.

Live cloud execution and hardware behavior still require deployment and the
firmware identity/heartbeat update; the repository alone cannot demonstrate
those external steps.
