"""
AeroTwin - Task 2 (Data & Physics Research)
Day 3 commit: preprocess collocation_points.csv + integrate with
preprocessed boundary points into one PINN-ready training bundle.

Steps:
1. Load raw collocation_points.csv, clean + normalize same way boundary was
   (x/L, y/H) so EVERYTHING fed to the PINN lives on the same [0,1] scale.
2. Load preprocessing/boundary_points_preprocessed.csv (Day 2 output).
3. Tag each point by role: "collocation" (physics loss, unlabeled) vs
   "boundary" (BC loss, labeled u/v/p).
4. Merge into one combined file + a small JSON manifest Task 1 can load
   directly (no need to touch 2 separate pipelines).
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

HERE = os.path.dirname(os.path.abspath(__file__))
RAW_COLLOC_PATH = os.path.join(HERE, "..", "data", "collocation_points.csv")
PREPROCESSED_BOUNDARY_PATH = os.path.join(HERE, "boundary_points_preprocessed.csv")

def preprocess_collocation(path=RAW_COLLOC_PATH):
    df = pd.read_csv(path)

    n_before = len(df)
    df = df.drop_duplicates().reset_index(drop=True)
    n_dupes = n_before - len(df)

    nan_counts = df.isna().sum().to_dict()

    # same normalization convention as boundary preprocessing (Day 2)
    df["x_norm"] = df["x"] / L
    df["y_norm"] = df["y"] / H

    # sanity: every collocation point must fall strictly inside the domain
    out_of_domain = df[(df["x_norm"] < 0) | (df["x_norm"] > 1) |
                        (df["y_norm"] < 0) | (df["y_norm"] > 1)]
    issues = []
    if len(out_of_domain) > 0:
        issues.append(f"{len(out_of_domain)} collocation points fall outside normalized [0,1] domain")

    df["role"] = "collocation"
    df["point_type"] = "interior"

    report = {
        "rows_before": n_before,
        "duplicates_removed": n_dupes,
        "nan_counts": nan_counts,
        "domain_validation_issues": issues if issues else ["none - all points inside domain"],
    }
    return df, report

def load_preprocessed_boundary(path=PREPROCESSED_BOUNDARY_PATH):
    df = pd.read_csv(path)
    df["role"] = "boundary"
    df["point_type"] = df["type"]  # wall_bottom / wall_top / inlet / outlet
    return df

def integrate(colloc_df, boundary_df):
    # keep a common minimal column set so both sets stack cleanly;
    # role/point_type tell the PINN which loss term each row feeds.
    common_cols = ["x", "y", "x_norm", "y_norm", "role", "point_type"]

    colloc_part = colloc_df[common_cols].copy()
    boundary_part = boundary_df[common_cols].copy()

    combined = pd.concat([colloc_part, boundary_part], ignore_index=True)

    # carry physics labels along (NaN where not applicable) for the loss function
    for col in ["u_bc", "v_bc", "p_bc"]:
        combined[col] = np.nan
    b_idx = combined["role"] == "boundary"
    for col in ["u_bc", "v_bc", "p_bc"]:
        if col in boundary_df.columns:
            combined.loc[b_idx, col] = boundary_df[col].values

    return combined

def main():
    colloc_df, colloc_report = preprocess_collocation()
    colloc_out = os.path.join(HERE, "collocation_points_preprocessed.csv")
    colloc_df.to_csv(colloc_out, index=False)

    boundary_df = load_preprocessed_boundary()

    combined = integrate(colloc_df, boundary_df)
    combined_out = os.path.join(HERE, "pinn_training_points_combined.csv")
    combined.to_csv(combined_out, index=False)

    manifest = {
        "step": "integrate_collocation_boundary (day 3)",
        "collocation_preprocessing": colloc_report,
        "counts": {
            "collocation_points": int((combined["role"] == "collocation").sum()),
            "boundary_points": int((combined["role"] == "boundary").sum()),
            "total_points": len(combined),
        },
        "normalization": {"x_norm": "x / L", "y_norm": "y / H", "L": L, "H": H},
        "columns": list(combined.columns),
        "usage_for_task1_pinn": (
            "Filter combined file by `role`: rows with role='collocation' have "
            "no labels -> use (x_norm, y_norm) to evaluate the PDE residual loss. "
            "Rows with role='boundary' have u_bc/v_bc/p_bc -> use for the BC loss "
            "term, split further by `point_type` (wall_bottom, wall_top, inlet, outlet)."
        ),
        "output_files": {
            "collocation_points_preprocessed.csv": "normalized, deduped collocation points",
            "pinn_training_points_combined.csv": "single merged file: collocation + boundary, ready for PINN training loop",
        },
    }
    with open(os.path.join(HERE, "integration_report.json"), "w") as f:
        json.dump(manifest, f, indent=2)

    print(f"Collocation: {manifest['counts']['collocation_points']} pts "
          f"(duplicates removed: {colloc_report['duplicates_removed']})")
    print(f"Boundary: {manifest['counts']['boundary_points']} pts")
    print(f"Combined total: {manifest['counts']['total_points']} pts")
    print(f"Domain validation: {colloc_report['domain_validation_issues'][0]}")
    print("Saved: collocation_points_preprocessed.csv")
    print("Saved: pinn_training_points_combined.csv")
    print("Saved: integration_report.json")

if __name__ == "__main__":
    main()
