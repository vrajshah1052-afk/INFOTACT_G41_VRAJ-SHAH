"""
AeroTwin - Task 2: physics check measured from the CSV data.

Fits dp/dx (from p_exact) and d2u/dy2 (from u_exact), then tests
    mu * d2u/dy2 - dp/dx = 0
The earlier version substituted dP/dx into itself, so it was always zero
and never looked at pressure.
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(ROOT))
from config_loader import load_config

_p = load_config()["physics"]
MU, H, DPDX = (float(_p[k]) for k in ("mu", "H", "dPdx"))
TOL = 1e-6   # relative tolerance for noise-free data


def fit_physics(df, u_col="u_exact", p_col="p_exact"):
    """Return (dp/dx, mu*d2u/dy2) estimated from data. u depends on y only."""
    dpdx = np.polyfit(df["x"], df[p_col], 1)[0]
    viscous = MU * 2 * np.polyfit(df["y"], df[u_col], 2)[0]
    return float(dpdx), float(viscous)


def check_grid(grid):
    dpdx, viscous = fit_physics(grid)
    walls = grid[np.isclose(grid["y"], 0) | np.isclose(grid["y"], H)]
    result = {
        "dPdx_config": DPDX,
        "dPdx_from_pressure_data": dpdx,
        "mu_d2u_dy2_from_velocity_data": viscous,
        "relative_momentum_residual": abs(viscous - dpdx) / abs(DPDX),
        "relative_pressure_error": abs(dpdx - DPDX) / abs(DPDX),
        "max_wall_velocity": float(walls["u_exact"].abs().max()),
        "n_points": int(len(grid)),
    }
    ok = (result["relative_momentum_residual"] < TOL
          and result["relative_pressure_error"] < TOL
          and len(walls) > 0 and result["max_wall_velocity"] < TOL)
    result["status"] = "PASSED" if ok else "FAILED"
    return result


def check_sensors(sensors):
    """Same estimate from the noisy sensors. Information only, no pass/fail."""
    dpdx, viscous = fit_physics(sensors, "u_sensor", "p_sensor")
    return {
        "n_sensors": int(len(sensors)),
        "dPdx_estimate": dpdx,
        "mu_d2u_dy2_estimate": viscous,
        "dPdx_error_pct": 100 * abs(dpdx - DPDX) / abs(DPDX),
        "viscous_error_pct": 100 * abs(viscous - DPDX) / abs(DPDX),
    }


def check_walls(combined):
    walls = combined[combined["point_type"].isin(["wall_bottom", "wall_top"])]
    bad = walls[(walls["u_bc"] != 0) | (walls["v_bc"] != 0)]
    return {"wall_points_checked": int(len(walls)), "violations_found": int(len(bad)),
            "status": "PASSED" if len(walls) and not len(bad) else "FAILED"}


def main():
    grid = check_grid(pd.read_csv(ROOT / "data/poiseuille_full_grid.csv"))
    sensors = check_sensors(pd.read_csv(ROOT / "data/poiseuille_sparse_sensors.csv"))
    walls = check_walls(pd.read_csv(HERE / "pinn_training_points_combined.csv"))
    passed = grid["status"] == walls["status"] == "PASSED"
    report = {
        "step": "physics_residual_check",
        "governing_equation": "mu * d2u/dy2 - dP/dx = 0 (plane Poiseuille flow)",
        "grid_check": grid,
        "sensor_estimate": sensors,
        "combined_training_file_boundary_check": walls,
        "overall_status": "PASSED" if passed else "FAILED",
    }
    (HERE / "physics_residual_report.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))
    sys.exit(0 if passed else 1)


if __name__ == "__main__":
    main()
