from __future__ import annotations

import json
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[3]
FIXTURE_ROOT = REPO_ROOT / "tests" / "fixtures" / "pillar-a"
FIXTURE_DIRS = (FIXTURE_ROOT / "progress", FIXTURE_ROOT / "progress-python")


def _find_case(case_name: str, suffix: str) -> Path:
    for directory in FIXTURE_DIRS:
        path = directory / f"{case_name}.{suffix}.json"
        if path.exists():
            return path
    raise FileNotFoundError(f"{case_name}.{suffix}.json")


def _fixture_cases() -> list[str]:
    return sorted(
        {
            path.name.replace(".input.json", "")
            for directory in FIXTURE_DIRS
            for path in directory.glob("*.input.json")
        }
    )


def pytest_generate_tests(metafunc: pytest.Metafunc) -> None:
    if "case_name" in metafunc.fixturenames:
        metafunc.parametrize("case_name", _fixture_cases())


@pytest.fixture
def fixture_input(case_name: str) -> dict:
    return json.loads(_find_case(case_name, "input").read_text())


@pytest.fixture
def fixture_expected(case_name: str):
    return json.loads(_find_case(case_name, "expected").read_text())
