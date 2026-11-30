from __future__ import annotations

from py_progress.bayesian import infer_day_of_week


def test_infer_day_of_week_uses_utc() -> None:
    # 2026-01-17 is a Saturday.
    assert infer_day_of_week("2026-01-17T23:30:00Z") == "weekend"
    # 00:30+05:30 is still the previous UTC day, a Saturday.
    assert infer_day_of_week("2026-01-18T00:30:00+05:30") == "weekend"
    # 05:30+05:30 is Monday 00:00 UTC.
    assert infer_day_of_week("2026-01-19T05:30:00+05:30") == "weekday"
    # Naive timestamps are treated as UTC, not the host timezone.
    assert infer_day_of_week("2026-01-17T23:30:00") == "weekend"


def test_infer_day_of_week_defaults_to_weekday() -> None:
    assert infer_day_of_week(None) == "weekday"
