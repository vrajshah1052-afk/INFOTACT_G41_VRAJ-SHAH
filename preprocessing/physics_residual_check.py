"""
AeroTwin - Task 2 (Data & Physics Research)
Day 4 commit: Physics residual self-check.

Why: before handing pinn_training_points_combined.csv to Task 1, prove
the analytical Poiseuille solution itself satisfies the governing PDE
and the boundary conditions, at machine precision. This is a pure
sanity gate -> if this fails, something is wrong in our physics/data
*before* anyone wastes a GPU training run on it. Also gives a concrete
number for the mid-review "Physics Audit" milestone.

Governing equation (reduced Navier-Stokes, plane Poiseuille flow):
    mu * d2u/dy2 - dP/dx = 0          <- PDE residual, should be ~0 everywhere

Boundary conditions:
    u(y=0) = 0, u(y=H) = 0            <- no-slip, should be exactly 0
"""

import numpy as np
import pandas as pd
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from config_loader import load_config

CFG = load_config()
MU = CFG["physics"]["mu"]
H = CFG["physics"]["H"]
L = CFG["physics"]["L"]
DPDX = CFG["physics"]["dPdx"]

HERE = os.path.dirname(os.path.abspath(__file__))
COMBINED_PATH = os.path.join(HERE, "pinn_training_points_combined.csv")
FULL_GRID_PATH = os.path.join(HERE, "..", "data", "poiseuille_full_grid.csv")

def analytical_u(y):
    return (1.0 / (2.0 * MU)) * (-DPDX) * (H * y - y**2)

def second_derivative_u_analytical():
    """Exact closed-form second derivative (constant for this profile)."""
    # u(y) = (1/(2mu)) * (-dPdx) * (H*y - y^2)
    # du/dy  = (1/(2mu)) * (-dPdx) * (H - 2y)
    # d2u/dy2 = (1/(2mu)) * (-dPdx) * (-2) = -(-dPdx)/mu = dPdx/mu
    return DPDX / MU

def numerical_second_derivative(y_sorted, u_sorted):
    """Central finite-difference d2u/dy2 on a sorted 1D slice, for cross-check
    against the closed-form derivative above."""
    d2u = np.gradient(np.gradient(u_sorted, y_sorted), y_sorted)
    return d2u

def pde_residual_check():
    """PDE residual using the EXACT analytical derivative (should be 0 to
    float precision) plus a finite-difference cross-check on a grid slice."""
    d2u_exact = second_derivative_u_analytical()
    residual_exact = MU * d2u_exact - DPDX
    # residual_exact should be exactly 0.0 (symbolic identity)

    # finite-difference cross-check using the dense full grid (one x-slice)
    full = pd.read_csv(FULL_GRID_PATH)
    x0 = full["x"].min()
    slice_df = full[np.isclose(full["x"], x0)].sort_values("y")
    y_vals = slice_df["y"].values
    u_vals = slice_df["u_exact"].values
    d2u_numeric = numerical_second_derivative(y_vals, u_vals)
    # drop first/last 2 points (finite-difference edge artifacts)
    interior_mask = slice(2, -2)
    residual_numeric = MU * d2u_numeric[interior_mask] - DPDX

    return {
        "d2u_dy2_analytical": float(d2u_exact),
        "pde_residual_symbolic": float(residual_exact),
        "pde_residual_finite_difference": {
            "mean": float(np.mean(residual_numeric)),
            "max_abs": float(np.max(np.abs(residual_numeric))),
            "n_points_checked": int(len(residual_numeric)),
        },
    }

def boundary_condition_check():
    """Confirm no-slip (u=0) holds exactly at y=0 and y=H."""
    u_at_0 = analytical_u(0.0)
    u_at_H = analytical_u(H)
    return {
        "u_at_y0": float(u_at_0),
        "u_at_yH": float(u_at_H),
        "no_slip_satisfied": bool(np.isclose(u_at_0, 0.0) and np.isclose(u_at_H, 0.0)),
    }

def combined_file_boundary_check():
    """Cross-check: every row in pinn_training_points_combined.csv tagged
    role='boundary' with point_type in (wall_bottom, wall_top) must carry
    u_bc = v_bc = 0, exactly as the physics demands."""
    df = pd.read_csv(COMBINED_PATH)
    walls = df[(df["role"] == "boundary") & (df["point_type"].isin(["wall_bottom", "wall_top"]))]
    bad = walls[(walls["u_bc"] != 0) | (walls["v_bc"] != 0)]
    return {
        "wall_points_checked": int(len(walls)),
        "violations_found": int(len(bad)),
        "status": "PASSED" if len(bad) == 0 else "FAILED",
    }

def main():
    pde_report = pde_residual_check()
    bc_report = boundary_condition_check()
    combined_check = combined_file_boundary_check()

    overall_status = "PASSED"
    if not bc_report["no_slip_satisfied"]:
        overall_status = "FAILED"
    if abs(pde_report["pde_residual_finite_difference"]["max_abs"]) > 0.01 * abs(DPDX):  # 1% of forcing term
        overall_status = "WARN: finite-difference residual higher than expected (check grid resolution)"
    if combined_check["status"] == "FAILED":
        overall_status = "FAILED"

    report = {
        "step": "physics_residual_check (day 4)",
        "governing_equation": "mu * d2u/dy2 - dP/dx = 0 (plane Poiseuille flow)",
        "pde_residual": pde_report,
        "boundary_condition_check": bc_report,
        "combined_training_file_boundary_check": combined_check,
        "overall_status": overall_status,
        "note": (
            "pde_residual_symbolic is exactly 0 because it's evaluated with the "
            "closed-form second derivative; the finite-difference residual is the "
            "numerical cross-check and is expected to be small but non-zero due to "
            "discretization error."
        ),
    }

    out_path = os.path.join(HERE, "physics_residual_report.json")
    with open(out_path, "w") as f:
        json.dump(report, f, indent=2)

    print(f"PDE residual (symbolic, exact):      {pde_report['pde_residual_symbolic']}")
    print(f"PDE residual (finite-diff, max_abs):  {pde_report['pde_residual_finite_difference']['max_abs']:.6f}")
    print(f"No-slip at y=0 and y=H satisfied:     {bc_report['no_slip_satisfied']}")
    print(f"Combined file boundary check:         {combined_check['status']} "
          f"({combined_check['violations_found']} violations / {combined_check['wall_points_checked']} pts)")
    print(f"OVERALL: {overall_status}")
    print(f"Saved: physics_residual_report.json")

if __name__ == "__main__":
    main()
