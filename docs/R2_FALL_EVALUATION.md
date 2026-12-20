# R2 fall and collapse evaluation

## What this repository can detect

This repository contains no ESP32 firmware and `/safety_band` is a shared
latest-reading feed, not a sensor-history log. The Admin dashboard therefore
keeps a short, in-memory window of actual Firebase updates and evaluates it in
the browser. It requires acceleration magnitude (`motionG`, in g, with a
stationary device near 1g) and heart rate (`heartRate`, in bpm). If axis values
are sent instead, `accelX/Y/Z`, `ax/ay/az`, or `axG/ayG/azG` are accepted and
their magnitude is calculated.

The provisional candidate rule uses three pre-impact heart-rate readings,
an impact of at least 2.2g with a change of at least 0.8g, a heart-rate rise of
at least 20 bpm or 20% within five seconds, and three stable readings near 1g
spanning at least two seconds after impact. These thresholds need calibration
against labelled samples and the actual sensor's units and update rate.

The browser result is a local candidate only. It does not create or write an
emergency alert to Firebase. A production alarm requires the ESP32 firmware or
a trusted backend to run the detector and publish a confirmed alert through
the existing authorized alert path. Do not treat this prototype as a medical
or life-safety certified detector.

## Collecting labelled samples

The R2 Admin section can capture 10-second windows from incoming Firebase
updates and download a CSV. Each capture includes three pre-capture readings
for baseline and only readings actually received from the band; it does not
generate or write live sensor values.

1. Connect the real band and verify that heart rate and acceleration are
   updating in the Admin dashboard.
2. Click **Capture fall window** or **Capture normal window** immediately
   before the labelled activity. Capture includes the last three valid
   readings as baseline, then ends after ten seconds. At least seven valid
   readings are needed to save a window.
3. Collect 40 distinct fall-pattern windows and 40 normal-activity windows.
   Use controlled, supervised staged movements on an appropriate soft mat
   with a spotter; do not induce real falls or expose anyone to electrical
   hazards. Normal windows should include representative walking, sitting,
   bending, and lifting so the test includes hard negatives.
4. Download the labelled CSV. Each row is one real reading; rows sharing
   `sample_id` form a single window. Keep `timestamp_ms` increasing and do not
   combine readings from different people or sensor placements in one window.
   The required CSV columns are:

   ```text
   sample_id,label,timestamp_ms,motion_g,heart_rate
   ```

5. Run the evaluation from the project root:

   ```powershell
   python scripts\r2_evaluate.py path\to\r2-labelled-sensor-windows.csv --json-output r2-evaluation.json
   ```

   The script refuses to calculate headline metrics unless the CSV contains
   exactly 40 distinct `fall` windows and 40 distinct `normal` windows. The
   JSON report contains each sample's prediction, sensitivity, specificity,
   accuracy, false-alarm rate, and TP/FP/TN/FN counts.
6. In the Admin dashboard, load the generated `r2-evaluation.json` to display
   the measured metrics, confusion matrix, and per-window evaluation table.
   Reports are validated against their 80 sample outcomes before display.

Sensitivity is TP/(TP+FN), specificity is TN/(TN+FP), accuracy is
(TP+TN)/80, and false-alarm rate is FP/(FP+TN). Until the labelled dataset has
been collected and evaluated, the dashboard intentionally shows “Not
evaluated” rather than estimated or fabricated results.

## Electrocution scenario

The Admin section's electrocution scenario is **SIMULATION ONLY**. Its local,
fixed demonstration represents a heart-rate spike followed by inactivity; it
does not use live sensor readings, write to Firebase, or detect real
electrocution. Never test this scenario with real electrical exposure.
