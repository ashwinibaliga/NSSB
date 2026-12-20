import unittest

from r2_evaluate import detect_fall_pattern, evaluate_samples


def fall_window():
    readings = [
        (0, 1.00, 70),
        (1_000, 1.02, 72),
        (2_000, 0.99, 71),
        (3_000, 2.50, 75),
        (4_000, 1.02, 104),
        (5_000, 1.01, 103),
        (6_000, 1.00, 102),
        (7_000, 1.02, 101),
    ]
    return [
        {"timestamp_ms": timestamp, "motion_g": motion, "heart_rate": heart_rate}
        for timestamp, motion, heart_rate in readings
    ]


class R2DetectionTests(unittest.TestCase):
    def test_detects_impact_hr_rise_and_post_impact_inactivity(self):
        self.assertTrue(detect_fall_pattern(fall_window()))

    def test_rejects_impact_without_heart_rate_change(self):
        samples = fall_window()
        for sample in samples[3:]:
            sample["heart_rate"] = 72
        self.assertFalse(detect_fall_pattern(samples))

    def test_rejects_hr_rise_without_sudden_impact(self):
        samples = fall_window()
        samples[3]["motion_g"] = 1.04
        self.assertFalse(detect_fall_pattern(samples))

    def test_reports_confusion_counts_from_labelled_windows(self):
        positive = fall_window()
        negative = [
            {"timestamp_ms": index * 1_000, "motion_g": 1.0, "heart_rate": 72}
            for index in range(8)
        ]
        grouped = {
            "fall-positive": positive,
            "fall-negative": negative,
            "normal-positive": positive,
            "normal-negative": negative,
        }
        labels = {
            "fall-positive": "fall",
            "fall-negative": "fall",
            "normal-positive": "normal",
            "normal-negative": "normal",
        }
        report = evaluate_samples(grouped, labels, expected_falls=2, expected_normal=2)
        self.assertEqual(report["confusion_matrix"], {"tp": 1, "fp": 1, "tn": 1, "fn": 1})
        self.assertEqual(
            report["metrics"],
            {
                "sensitivity": 0.5,
                "specificity": 0.5,
                "accuracy": 0.5,
                "false_alarm_rate": 0.5,
            },
        )

    def test_refuses_to_report_metrics_for_incomplete_dataset(self):
        with self.assertRaisesRegex(ValueError, "Expected exactly 40 fall and 40 normal"):
            evaluate_samples({}, {})


if __name__ == "__main__":
    unittest.main()
