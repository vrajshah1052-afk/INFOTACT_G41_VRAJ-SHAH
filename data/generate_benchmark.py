"""
AeroTwin - Task 2 (Data & Physics Research)
Week 1 deliverable: simple VALIDATED fluid-flow benchmark dataset.

Benchmark chosen: Plane Poiseuille Flow (steady, incompressible, viscous,
pressure-driven flow between two parallel plates).

Why this benchmark:
- Closed-form analytical solution exists (Navier-Stokes reduces exactly),
  so every "sensor" point can be checked against ground truth physics.
- Used as a standard sanity-check / first benchmark in PINN literature
  before moving to airfoil flow (matches team plan's "start simple ->
  extend to airfoil if feasible").
- Governing ODE (1D, fully developed flow):
      d2u/dy2 = (1/mu) * dP/dx      (constant pressure gradient, no-slip walls)
  Analytical velocity profile:
      u(y) = (1/(2*mu)) * (-dPdx) * (h*y - y**2),   0 <= y <= h
  u = 0 at y = 0 and y = h  (no-slip boundary condition)
  Pressure is linear in x:  p(x) = p0 + (dP/dx) * x, with dP/dx < 0
"""

import numpy as np
import pandas as pd
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from config_loader import load_config

CFG = load_config()
RNG_SEED = CFG["dataset"]["random_seed"]
rng = np.random.default_rng(RNG_SEED)

# ---- physical parameters (documented assumptions, now from config.yaml) ----
MU = CFG["physics"]["mu"]        # dynamic viscosity [Pa.s]  (~water at room temp)
H = CFG["physics"]["H"]          # channel height [m]
DPDX = CFG["physics"]["dPdx"]    # imposed pressure gradient dP/dx [Pa/m]
RHO = CFG["physics"]["rho"]      # density [kg/m^3], used for pressure field reference
L = CFG["physics"]["L"]          # channel length [m] (domain in x)
NOISE_STD_FRAC = CFG["dataset"]["noise_std_frac"]

def analytical_u(y):
    """Exact Poiseuille velocity profile u(y)."""
    return (1.0 / (2.0 * MU)) * (-DPDX) * (H * y - y**2)

def analytical_p(x, p0=0.0):
    """Linear pressure field p(x)."""
    return p0 + DPDX * x

def build_dataset(n_x=CFG["dataset"]["grid_n_x"], n_y=CFG["dataset"]["grid_n_y"]):
    xs = np.linspace(0, L, n_x)
    ys = np.linspace(0, H, n_y)
    X, Y = np.meshgrid(xs, ys, indexing="xy")
    X = X.ravel()
    Y = Y.ravel()

    U_exact = analytical_u(Y)
    V_exact = np.zeros_like(U_exact)          # no cross-flow in fully developed region
    P_exact = analytical_p(X)

    # emulate sparse, noisy sensor readings (realistic scarce-data scenario
    # mentioned in the internship project brief)
    noise_u = rng.normal(0, NOISE_STD_FRAC * np.max(np.abs(U_exact)), size=U_exact.shape)
    noise_p = rng.normal(0, NOISE_STD_FRAC * np.max(np.abs(P_exact)), size=P_exact.shape)

    df = pd.DataFrame({
        "x": X,
        "y": Y,
        "u_exact": U_exact,
        "v_exact": V_exact,
        "p_exact": P_exact,
        "u_sensor": U_exact + noise_u,
        "p_sensor": P_exact + noise_p,
    })
    return df

def sample_sparse_sensors(df, n_sensors=CFG["dataset"]["n_sparse_sensors"]):
    """Subsample full grid down to a small sensor set -> this is the
    'tiny dataset of real sensor readings' the PINN trains on."""
    idx = rng.choice(df.index, size=n_sensors, replace=False)
    return df.loc[idx].reset_index(drop=True)

def generate_collocation_points(n_colloc=CFG["dataset"]["n_collocation"]):
    """Interior points (no labels) where the physics residual (PDE loss)
    will be enforced during PINN training."""
    x_c = rng.uniform(0, L, n_colloc)
    y_c = rng.uniform(0, H, n_colloc)
    return pd.DataFrame({"x": x_c, "y": y_c})

def generate_boundary_points(n_per_wall=CFG["dataset"]["n_boundary_per_wall"]):
    """No-slip wall boundary points (u = v = 0) at y=0 and y=H,
    plus inlet (x=0) / outlet (x=L) pressure boundary points."""
    x_wall = rng.uniform(0, L, n_per_wall)
    wall_bottom = pd.DataFrame({"x": x_wall, "y": 0.0, "u_bc": 0.0, "v_bc": 0.0, "type": "wall_bottom"})
    wall_top = pd.DataFrame({"x": x_wall, "y": H, "u_bc": 0.0, "v_bc": 0.0, "type": "wall_top"})

    y_io = rng.uniform(0, H, n_per_wall)
    inlet = pd.DataFrame({"x": 0.0, "y": y_io, "p_bc": analytical_p(0.0), "type": "inlet"})
    outlet = pd.DataFrame({"x": L, "y": y_io, "p_bc": analytical_p(L), "type": "outlet"})

    return pd.concat([wall_bottom, wall_top, inlet, outlet], ignore_index=True)

def main():
    out_dir = os.path.dirname(os.path.abspath(__file__))

    full_grid = build_dataset()
    full_grid.to_csv(os.path.join(out_dir, "poiseuille_full_grid.csv"), index=False)

    sensors = sample_sparse_sensors(full_grid)
    sensors.to_csv(os.path.join(out_dir, "poiseuille_sparse_sensors.csv"), index=False)

    colloc = generate_collocation_points()
    colloc.to_csv(os.path.join(out_dir, "collocation_points.csv"), index=False)

    bc = generate_boundary_points()
    bc.to_csv(os.path.join(out_dir, "boundary_points.csv"), index=False)

    meta = {
        "benchmark_name": "Plane Poiseuille Flow (2D, steady, incompressible, viscous)",
        "governing_equation": "d2u/dy2 = (1/mu) * dP/dx, no-slip at y=0 and y=H",
        "assumptions": [
            "Fully developed flow (du/dx = 0)",
            "Incompressible, Newtonian fluid",
            "Steady state",
            "No-slip boundary condition at both walls",
            "Constant imposed pressure gradient"
        ],
        "parameters": {"mu_Pa_s": MU, "channel_height_m": H, "channel_length_m": L,
                        "dPdx_Pa_per_m": DPDX, "rho_kg_m3": RHO},
        "noise_model": f"Gaussian, std = {NOISE_STD_FRAC*100:.0f}% of max signal (emulated sensor noise)",
        "files": {
            "poiseuille_full_grid.csv": "dense ground-truth grid (exact + noisy columns) for validation/plots",
            "poiseuille_sparse_sensors.csv": "60-point sparse noisy sensor subset -> PINN training data",
            "collocation_points.csv": "2000 unlabeled interior points for physics-loss enforcement",
            "boundary_points.csv": "no-slip wall + inlet/outlet boundary condition points"
        },
        "random_seed": RNG_SEED
    }
    with open(os.path.join(out_dir, "dataset_card.json"), "w") as f:
        json.dump(meta, f, indent=2)

    print("Generated:")
    for fn in ["poiseuille_full_grid.csv", "poiseuille_sparse_sensors.csv",
               "collocation_points.csv", "boundary_points.csv", "dataset_card.json"]:
        print(" -", fn)

if __name__ == "__main__":
    main()
