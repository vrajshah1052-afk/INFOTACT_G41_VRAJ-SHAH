from pathlib import Path

import pandas as pd

from preprocessing.physics_residual_check import check_grid

GRID = Path(__file__).resolve().parents[1] / "data/poiseuille_full_grid.csv"


def test_real_data_passes():
    assert check_grid(pd.read_csv(GRID))["status"] == "PASSED"


def test_reversed_pressure_is_caught():
    bad = pd.read_csv(GRID)
    bad["p_exact"] *= -1
    assert check_grid(bad)["status"] == "FAILED"
