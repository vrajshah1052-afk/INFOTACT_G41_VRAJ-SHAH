"""Physics + data checks on the committed datasets. Run: python -m pytest -q"""
from pathlib import Path

import numpy as np
import pandas as pd
import yaml

ROOT = Path(__file__).resolve().parents[1]
CFG = yaml.safe_load((ROOT / "config.yaml").read_text())
P = CFG["physics"]
MU, H, L, DPDX, RHO = (float(P[k]) for k in ("mu", "H", "L", "dPdx", "rho"))


def read(rel):
    return pd.read_csv(ROOT / rel)


def test_flow_is_laminar():
    u_mean = -DPDX * H**2 / (12 * MU)
    assert 0 < RHO * u_mean * H / MU < 2000


def test_pressure_drops_along_flow():
    df = read("data/poiseuille_full_grid.csv")
    slope = np.polyfit(df["x"], df["p_exact"], 1)[0]
    assert slope < 0
    assert np.isclose(slope, DPDX)


def test_velocity_satisfies_momentum_equation():
    df = read("data/poiseuille_full_grid.csv")
    line = df[df["x"] == df["x"].min()].sort_values("y")
    coeff = np.polyfit(line["y"], line["u_exact"], 2)[0]
    assert np.isclose(MU * 2 * coeff, DPDX)


def test_boundary_conditions():
    df = read("preprocessing/pinn_training_points_combined.csv")
    walls = df[df["point_type"].isin(["wall_bottom", "wall_top"])]
    assert (walls[["u_bc", "v_bc"]] == 0).all().all()
    inlet = df.loc[df["point_type"] == "inlet", "p_bc"]
    outlet = df.loc[df["point_type"] == "outlet", "p_bc"]
    assert np.allclose(inlet, 0.0)
    assert np.allclose(outlet, DPDX * L)


def test_inputs_are_normalized():
    df = read("preprocessing/pinn_training_points_combined.csv")
    assert df[["x_norm", "y_norm"]].stack().between(0, 1).all()
