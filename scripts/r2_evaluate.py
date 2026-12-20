#!/usr/bin/env python3
"""Evaluate the R2 fall detector against labelled sensor windows."""

import argparse
import csv
import json
import math
import statistics
from collections import Counter, defaultdict
from pathlib import Path


BASELINE_SAMPLES = 3
IMPACT_G = 2.2
IMPACT_CHANGE_G = 0.8
HEART_RATE_RISE_BPM = 20
HEART_RATE_RISE_RATIO = 0.2
HEART_RATE_WINDOW_MS = 5_000
INACTIVITY_WINDOW_MS = 10_000
INACTIVITY_SAMPLES = 3
INACTIVITY_DURATION_MS = 2_000
RESTING_G_TOLERANCE = 0.12
MOVEMENT_DELTA_G = 0.08
REQUIRED_COLUMNS = {"sample_id", "label", "timestamp_ms", "motion_g", "heart_rate"}


def has_post_impact_inactivity(samples, impact_index):
    impact_time = samples[impact_index]["timestamp_ms"]
    quiet_run = []

    for index in range(impact_index + 1, len(samples)):
        sample = samples[index]
        if sample["timestamp_ms"] - impact_time > INACTIVITY_WINDOW_MS:
            break
        near_resting_magnitude = abs(sample["motion_g"] - 1) <= RESTING_G_TOLERANCE
        stable_from_previous = (
            not quiet_run
            or abs(sample["motion_g"] - samples[index - 1]["motion_g"]) <= MOVEMENT_DELTA_G
        )

        if near_resting_magnitude and stable_from_previous:
            quiet_run.append(sample)
            if (
                len(quiet_run) >= INACTIVITY_SAMPLES
                and quiet_run[-1]["timestamp_ms"] - quiet_run[0]["timestamp_ms"]
                >= INACTIVITY_DURATION_MS
            ):
                return True
        else:
            quiet_run = []
    return False


def detect_fall_pattern(samples):
    if len(samples) < BASELINE_SAMPLES + 4:
        return False

    for index in range(BASELINE_SAMPLES, len(samples)):
        current = samples[index]
        previous = samples[index - 1]
        if (
            current["motion_g"] < IMPACT_G
            or abs(current["motion_g"] - previous["motion_g"]) < IMPACT_CHANGE_G
        ):
            continue

        baseline_heart_rate = statistics.median(
            sample["heart_rate"]
            for sample in samples[index - BASELINE_SAMPLES:index]
        )
        required_heart_rate_rise = max(
            HEART_RATE_RISE_BPM, baseline_heart_rate * HEART_RATE_RISE_RATIO
        )
        heart_rate_peak = max(
            (
                sample["heart_rate"]
                for sample in samples[index:]
                if sample["timestamp_ms"] - current["timestamp_ms"]
                <= HEART_RATE_WINDOW_MS
            ),
            default=baseline_heart_rate,
        )
        if heart_rate_peak - baseline_heart_rate < required_heart_rate_rise:
            continue
        if has_post_impact_inactivity(samples, index):
            return True
    return False


def read_samples(csv_path):
    grouped = defaultdict(list)
    labels = {}
    with csv_path.open("r", encoding="utf-8-sig", newline="") as source:
        reader = csv.DictReader(source)
        missing_columns = REQUIRED_COLUMNS - set(reader.fieldnames or [])
        if missing_columns:
            raise ValueError(f"CSV is missing required columns: {', '.join(sorted(missing_columns))}")

        for line_number, row in enumerate(reader, start=2):
            sample_id = (row.get("sample_id") or "").strip()
            label = (row.get("label") or "").strip().lower()
            if not sample_id:
                raise ValueError(f"Line {line_number}: sample_id is required.")
            if label not in {"fall", "normal"}:
                raise ValueError(f"Line {line_number}: label must be 'fall' or 'normal'.")
            if sample_id in labels and labels[sample_id] != label:
                raise ValueError(f"Sample {sample_id!r} has inconsistent labels.")
            labels[sample_id] = label

            try:
                timestamp_ms = int(row["timestamp_ms"])
                motion_g = float(row["motion_g"])
                heart_rate = float(row["heart_rate"])
            except (TypeError, ValueError):
                raise ValueError(f"Line {line_number}: sensor values must be numeric.") from None
            if timestamp_ms < 0:
                raise ValueError(f"Line {line_number}: timestamp_ms cannot be negative.")
            if not math.isfinite(motion_g) or not 0 <= motion_g <= 32:
                raise ValueError(f"Line {line_number}: motion_g must be finite and between 0 and 32.")
            if not math.isfinite(heart_rate) or not 20 <= heart_rate <= 250:
                raise ValueError(f"Line {line_number}: heart_rate must be between 20 and 250.")

            grouped[sample_id].append(
                {
                    "timestamp_ms": timestamp_ms,
                    "motion_g": motion_g,
                    "heart_rate": heart_rate,
                }
            )

    for sample_id, samples in grouped.items():
        samples.sort(key=lambda sample: sample["timestamp_ms"])
        timestamps = [sample["timestamp_ms"] for sample in samples]
        if len(timestamps) != len(set(timestamps)):
            raise ValueError(f"Sample {sample_id!r} contains duplicate timestamps.")
    if not grouped:
        raise ValueError("CSV contains no labelled sensor samples.")
    return grouped, labels


def evaluate_samples(grouped, labels, expected_falls=40, expected_normal=40):
    counts = Counter(labels.values())
    if counts["fall"] != expected_falls or counts["normal"] != expected_normal:
        raise ValueError(
            f"Expected exactly {expected_falls} fall and {expected_normal} normal "
            f"samples; found {counts['fall']} fall and {counts['normal']} normal."
        )

    results = []
    confusion = Counter()
    for sample_id in sorted(grouped):
        actual = labels[sample_id]
        predicted = "fall" if detect_fall_pattern(grouped[sample_id]) else "normal"
        outcome = (
            "TP" if actual == "fall" and predicted == "fall"
            else "FN" if actual == "fall"
            else "FP" if predicted == "fall"
            else "TN"
        )
        confusion[outcome] += 1
        results.append(
            {
                "sample_id": sample_id,
                "actual": actual,
                "predicted": predicted,
                "outcome": outcome,
            }
        )

    tp, fp, tn, fn = (confusion[key] for key in ("TP", "FP", "TN", "FN"))
    total = tp + fp + tn + fn
    metrics = {
        "sensitivity": tp / (tp + fn),
        "specificity": tn / (tn + fp),
        "accuracy": (tp + tn) / total,
        "false_alarm_rate": fp / (fp + tn),
    }
    return {
        "version": "r2-v1",
        "data_source": "labelled_sensor_windows",
        "sample_counts": {
            "fall": counts["fall"],
            "normal": counts["normal"],
            "total": total,
        },
        "thresholds": {
            "baseline_samples": BASELINE_SAMPLES,
            "impact_g": IMPACT_G,
            "impact_change_g": IMPACT_CHANGE_G,
            "heart_rate_rise_bpm": HEART_RATE_RISE_BPM,
            "heart_rate_rise_ratio": HEART_RATE_RISE_RATIO,
            "heart_rate_window_ms": HEART_RATE_WINDOW_MS,
            "inactivity_window_ms": INACTIVITY_WINDOW_MS,
            "inactivity_samples": INACTIVITY_SAMPLES,
            "inactivity_duration_ms": INACTIVITY_DURATION_MS,
            "resting_g_tolerance": RESTING_G_TOLERANCE,
            "movement_delta_g": MOVEMENT_DELTA_G,
        },
        "metrics": metrics,
        "confusion_matrix": {"tp": tp, "fp": fp, "tn": tn, "fn": fn},
        "results": results,
    }


def main():
    parser = argparse.ArgumentParser(
        description="Evaluate the fall detector using labelled, time-series sensor CSV data."
    )
    parser.add_argument("csv_file", type=Path, help="CSV containing labelled sensor windows")
    parser.add_argument(
        "--json-output",
        type=Path,
        help="also save the actual evaluation report as JSON for the Admin dashboard",
    )
    args = parser.parse_args()

    try:
        grouped, labels = read_samples(args.csv_file)
        report = evaluate_samples(grouped, labels)
        output = json.dumps(report, indent=2, sort_keys=True)
        if args.json_output:
            args.json_output.write_text(output + "\n", encoding="utf-8")
        print(output)
    except (OSError, ValueError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
