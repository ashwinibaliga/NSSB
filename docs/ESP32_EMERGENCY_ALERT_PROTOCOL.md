# ESP32 emergency alert delivery contract

This repository does not contain ESP32 firmware. The Admin dashboard now listens
at Realtime Database `/emergencyAlerts`; firmware must implement the sender side
below before this can be considered an end-to-end device delivery feature.

## Required sender behavior

- Keep the existing ESP32 Firebase Auth identity and Wi-Fi connection. Do not
  grant anonymous database access. Deploy `database.rules.json` and replace its
  existing ESP32 UID placeholder with the device's Firebase Auth UID.
- On SOS activation, confirmed fall, or 30 seconds of no movement after an
  incident, create one stable, random alert ID and write one child at
  `/emergencyAlerts/{alertId}`. Include `workerUid`, worker name/assigned ID and
  email when known, `alertType` (`manual_sos`, `fall`, or `no_movement`),
  `activatedAt` as an NTP-synchronized Unix epoch in milliseconds,
  `receivedAt` as the Firebase Realtime Database server timestamp sentinel,
  `deliveryStatus: "sent"`, and `status: "confirmed"`. Include `latitude` and
  `longitude` only when a valid fix is available. Do not wait for reverse
  geocoding.
- Do not write an emergency child for a cancelled event. If the product's
  cancellation UX requires a cancellation record, mark it `status: "cancelled"`
  before confirmation; the dashboard filters/removes cancelled records.
- Persist the exact alert ID and payload in device storage before attempting the
  write. Retry that same ID after reconnect, with bounded backoff, until Firebase
  confirms the write. Never allocate another ID for a retry. On confirmed write,
  persist that state locally and remove the local queued item. Surface exhausted
  retries as `deliveryStatus: "failed"`; a failed/offline write is not delivered.
- A Firebase write acknowledgement means Firebase received the alert. The
  dashboard separately writes `dashboardReceivedAt`, `dashboardDeliveryMs`,
  and `slaStatus` after it displays a new event. Only that acknowledgement means
  the Admin dashboard received it.

## Test/demo

The Admin dashboard's “Test SOS” and “Test simulated fall” buttons write
`testOnly: true` records through the same live Firebase path. They test the
dashboard/listener/acknowledgment path only; they do not test ESP32 Wi-Fi,
firmware queuing, sensor detection, or the device-to-Firebase interval.

For meaningful SLA testing, run multiple real device activations with NTP time
and an Admin browser open, then review each dashboard delivery measurement. A
missing activation timestamp is shown as not measured; no time is synthesized.
