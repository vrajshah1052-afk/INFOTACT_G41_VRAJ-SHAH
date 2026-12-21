"""
AeroTwin - Task 2 (Data & Physics Research)
Day 2 commit: preprocess boundary_points.csv

What this does:
1. Load raw boundary points (wall_bottom, wall_top, inlet, outlet).
2. Clean: drop duplicate rows, check for NaNs.
3. Normalize x, y to [0, 1] using domain length L and height H
   (so Task 1's PINN gets well-scaled inputs -> faster, more stable training).
4. Validate physics: wall points must have u_bc = v_bc = 0 (no-slip);
   inlet/outlet points must have a pressure value, not velocity.
5. Save a clean, normalized, ready-to-train boundary file.
"""

import pandas as pd
import numpy as np
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from config_loader import load_config

CFG = load_config()
L = CFG["physics"]["L"]   # channel length [m]
H = CFG["physics"]["H"]   # channel height [m]

RAW_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "boundary_points.csv")
OUT_DIR = os.path.dirname(os.path.abspath(__file__))

def load_raw(path=RAW_PATH):
    df = pd.read_csv(path)
    return df

def clean(df):
    n_before = len(df)
    df = df.drop_duplicates().reset_index(drop=True)
    n_dupes = n_before - len(df)

    nan_report = df.isna().sum().to_dict()
    return df, {"rows_before": n_before, "duplicates_removed": n_dupes, "nan_counts": nan_report}

def normalize(df):
    df = df.copy()
    df["x_norm"] = df["x"] / L
    df["y_norm"] = df["y"] / H
    return df

def validate_physics(df):
    issues = []

    walls = df[df["type"].isin(["wall_bottom", "wall_top"])]
    bad_walls = walls[(walls["u_bc"].fillna(999) != 0) | (walls["v_bc"].fillna(999) != 0)]
    if len(bad_walls) > 0:
        issues.append(f"{len(bad_walls)} wall points have nonzero u_bc/v_bc (no-slip violated)")

    io_pts = df[df["type"].isin(["inlet", "outlet"])]
    missing_p = io_pts[io_pts["p_bc"].isna()]
    if len(missing_p) > 0:
        issues.append(f"{len(missing_p)} inlet/outlet points missing p_bc")

    bottom = df[df["type"] == "wall_bottom"]
    top = df[df["type"] == "wall_top"]
    if not np.allclose(bottom["y"], 0.0):
        issues.append("wall_bottom points not all at y=0")
    if not np.allclose(top["y"], H):
        issues.append(f"wall_top points not all at y={H}")

    return issues

def main():
    df_raw = load_raw()
    df_clean, clean_report = clean(df_raw)
    df_norm = normalize(df_clean)
    issues = validate_physics(df_norm)

    out_csv = os.path.join(OUT_DIR, "boundary_points_preprocessed.csv")
    df_norm.to_csv(out_csv, index=False)

    report = {
        "step": "preprocess_boundary (day 2)",
        "input_rows": clean_report["rows_before"],
        "duplicates_removed": clean_report["duplicates_removed"],
        "nan_counts": clean_report["nan_counts"],
        "normalization": {"x_norm": "x / L", "y_norm": "y / H", "L": L, "H": H},
        "physics_validation_issues": issues if issues else ["none - all checks passed"],
        "output_file": "boundary_points_preprocessed.csv",
        "columns": list(df_norm.columns),
    }

    with open(os.path.join(OUT_DIR, "preprocess_boundary_report.json"), "w") as f:
        json.dump(report, f, indent=2)

    print(f"Rows in: {clean_report['rows_before']}, duplicates removed: {clean_report['duplicates_removed']}")
    print(f"Physics validation: {'PASSED' if not issues else 'ISSUES FOUND -> see report'}")
    print(f"Saved: {out_csv}")
    print(f"Saved: preprocess_boundary_report.json")

if __name__ == "__main__":
    main()
