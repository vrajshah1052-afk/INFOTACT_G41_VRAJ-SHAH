"""Export real AeroTwin project data into site/data.js for zero-dependency fast loading."""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
SITE = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

from config_loader import load_config
import nondim as nd


def r(val, digits=6):
    return round(float(val), digits)


def main():
    cfg = load_config()
    p = cfg["physics"]
    mu, H, L, dpdx, rho = (float(p[k]) for k in ("mu", "H", "L", "dPdx", "rho"))
    u_mean = -dpdx * H**2 / (12 * mu)
    reynolds = rho * u_mean * H / mu

    # Load JSON reports
    dataset_card = json.loads((ROOT / "data/dataset_card.json").read_text())
    bc_report = json.loads((ROOT / "preprocessing/preprocess_boundary_report.json").read_text())
    int_report = json.loads((ROOT / "preprocessing/integration_report.json").read_text())
    phys_report = json.loads((ROOT / "preprocessing/physics_residual_report.json").read_text())
    manifest = json.loads((ROOT / "MANIFEST.json").read_text())

    # Load CSVs
    full_grid = pd.read_csv(ROOT / "data/poiseuille_full_grid.csv")
    sensors = pd.read_csv(ROOT / "data/poiseuille_sparse_sensors.csv")
    colloc = pd.read_csv(ROOT / "preprocessing/collocation_points_preprocessed.csv")
    boundary = pd.read_csv(ROOT / "preprocessing/boundary_points_preprocessed.csv")
    noise_study = pd.read_csv(ROOT / "studies/noise_sensor_results.csv")
    place_study = pd.read_csv(ROOT / "studies/sensor_placement_results.csv")

    # Compact arrays for fast parsing
    xs = sorted(full_grid["x"].unique().tolist())
    ys = sorted(full_grid["y"].unique().tolist())
    n_x, n_y = len(xs), len(ys)

    u_res = full_grid["u_sensor"] - full_grid["u_exact"]
    p_res = full_grid["p_sensor"] - full_grid["p_exact"]

    # Grid sorted by (y index, x index) for fast lookup
    grid_sorted = full_grid.sort_values(["y", "x"])
    grid_data = {
        "n_x": n_x,
        "n_y": n_y,
        "xs": [r(v, 5) for v in xs],
        "ys": [r(v, 6) for v in ys],
        "u_exact": [r(v, 6) for v in grid_sorted["u_exact"]],
        "p_exact": [r(v, 6) for v in grid_sorted["p_exact"]],
        "u_sensor": [r(v, 6) for v in grid_sorted["u_sensor"]],
        "p_sensor": [r(v, 6) for v in grid_sorted["p_sensor"]],
    }

    sensors_data = [
        [
            r(row.x, 5),
            r(row.y, 6),
            r(row.u_exact, 6),
            r(row.p_exact, 6),
            r(row.u_sensor, 6),
            r(row.p_sensor, 6),
        ]
        for row in sensors.itertuples(index=False)
    ]

    colloc_data = [
        [r(row.x, 5), r(row.y, 6)]
        for row in colloc.itertuples(index=False)
    ]

    bc_type_map = {"wall_bottom": 0, "wall_top": 1, "inlet": 2, "outlet": 3}
    boundary_data = [
        [
            r(row.x, 5),
            r(row.y, 6),
            bc_type_map[row.type],
            None if pd.isna(row.u_bc) else r(row.u_bc, 6),
            None if pd.isna(row.v_bc) else r(row.v_bc, 6),
            None if pd.isna(row.p_bc) else r(row.p_bc, 6),
        ]
        for row in boundary.itertuples(index=False)
    ]

    # Git log
    commits = []
    try:
        out = subprocess.check_output(
            ["git", "log", "--reverse", "--format=%h|%ad|%s", "--date=short"],
            cwd=ROOT,
            text=True,
        ).strip()
        for line in out.splitlines():
            h, d, s = line.split("|", 2)
            commits.append({"hash": h, "date": d, "subject": s})
    except Exception:
        pass

    # Extract PyTorch snippet from docs/nondimensional_pde.md
    pde_md = (ROOT / "docs/nondimensional_pde.md").read_text(encoding="utf-8")
    snippet = ""
    if "```python" in pde_md:
        snippet = pde_md.split("```python", 1)[1].split("```", 1)[0].strip()

    # Exact verification checks for the residuals
    y_test = np.linspace(0, 1, 50)
    z = np.zeros_like(y_test)
    cont, xmom, ymom = nd.residuals(
        u=4 * (y_test - y_test**2),
        v=z,
        u_x=z,
        u_y=4 - 8 * y_test,
        v_x=z,
        v_y=z,
        p_x=z - 1,
        p_y=z,
        u_xx=z,
        u_yy=np.full_like(y_test, -8.0),
        v_xx=z,
        v_yy=z,
    )

    tests = [
        {"file": "test_residual_check.py", "name": "test_real_data_passes", "check": "Fitted momentum balance holds on CSV data"},
        {"file": "test_residual_check.py", "name": "test_reversed_pressure_is_caught", "check": "Flipped pressure sign makes the check fail"},
        {"file": "test_nondim.py", "name": "test_exact_solution_has_zero_scaled_residual", "check": "Scaled continuity, x- & y-momentum residuals = 0"},
        {"file": "test_nondim.py", "name": "test_scaled_targets_are_order_one", "check": "u*, p* order-1, inlet p*=0, outlet p*=-1"},
        {"file": "test_nondim.py", "name": "test_default_loader_stays_in_physical_units", "check": "Default PINNDataset() preserves SI units"},
        {"file": "test_pipeline.py", "name": "test_flow_is_laminar", "check": "0 < Re = rho * u_mean * H / mu < 2000"},
        {"file": "test_pipeline.py", "name": "test_pressure_drops_along_flow", "check": "dp/dx < 0 and matches config.yaml"},
        {"file": "test_pipeline.py", "name": "test_velocity_satisfies_momentum_equation", "check": "mu * d2u/dy2 == dP/dx from parabolic fit"},
        {"file": "test_pipeline.py", "name": "test_boundary_conditions", "check": "Wall u=v=0; inlet p=0; outlet p=dPdx*L"},
        {"file": "test_pipeline.py", "name": "test_inputs_are_normalized", "check": "All x_norm, y_norm lie within [0, 1]"},
        {"file": "test_placement.py", "name": "test_sensors_land_in_their_region", "check": "near_walls balanced 50/50; centre in [0.3, 0.7]"},
        {"file": "test_study.py", "name": "test_fits_are_exact_without_noise", "check": "Plain & no-slip fits hit 0 error at 0 noise"},
    ]

    bundle = {
        "config": cfg,
        "derived": {
            "u_max": r(nd.U, 6),
            "u_mean": r(u_mean, 6),
            "v_scale": r(nd.V, 6),
            "p_scale": r(nd.P, 6),
            "reynolds": r(reynolds, 2),
            "p_inlet": 0.0,
            "p_outlet": r(dpdx * L, 6),
            "u_res_mean": r(u_res.mean(), 7),
            "u_res_std": r(u_res.std(), 7),
            "p_res_mean": r(p_res.mean(), 7),
            "p_res_std": r(p_res.std(), 7),
        },
        "nondim": {
            "U": r(nd.U, 6),
            "V": r(nd.V, 6),
            "P": r(nd.P, 6),
            "L": r(nd.L, 6),
            "H": r(nd.H, 6),
            "CONV_X": r(nd.CONV_X, 6),
            "PRES_X": r(nd.PRES_X, 6),
            "ASPECT2": r(nd.ASPECT2, 6),
            "CONV_Y": r(nd.CONV_Y, 6),
            "VISC_Y": r(nd.VISC_Y, 7),
            "max_scaled_residual": float(max(np.max(np.abs(cont)), np.max(np.abs(xmom)), np.max(np.abs(ymom)))),
        },
        "reports": {
            "dataset_card": dataset_card,
            "boundary": bc_report,
            "integration": int_report,
            "physics": phys_report,
        },
        "manifest": manifest,
        "grid": grid_data,
        "sensors": sensors_data,
        "collocation": colloc_data,
        "boundary": boundary_data,
        "bc_labels": ["wall_bottom", "wall_top", "inlet", "outlet"],
        "noise_study": noise_study.to_dict(orient="records"),
        "placement_study": place_study.to_dict(orient="records"),
        "commits": commits,
        "tests": tests,
        "pytorch_snippet": snippet,
    }

    out_path = SITE / "data.js"
    js = "window.AEROTWIN_DATA = " + json.dumps(bundle, separators=(",", ":")) + ";\n"
    out_path.write_text(js, encoding="utf-8")
    print(f"Wrote {out_path} ({len(js):,} bytes)")


if __name__ == "__main__":
    main()
