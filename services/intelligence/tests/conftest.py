"""Shared isolation for the service test suite."""

import pytest

from app.security import reset_rate_limits


@pytest.fixture(autouse=True)
def _clear_rate_limits() -> None:
    reset_rate_limits()
    yield
    reset_rate_limits()
