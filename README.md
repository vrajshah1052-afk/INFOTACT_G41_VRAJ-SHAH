# AeroTwin — Task 2 (Data & Physics Research) — Week 1 Deliverable

**Owner:** Data & Physics Research role
**Phase:** Week 1 (5–11 Dec), per team plan — "Find benchmark; initial EDA"

## What's in here

```
aerotwin-week1/
├── data/
│   ├── generate_benchmark.py        # generates the benchmark dataset (reproducible, seed=42)
│   ├── poiseuille_full_grid.csv      # dense ground-truth grid (exact + noisy)
│   ├── poiseuille_sparse_sensors.csv # 60-point sparse noisy "sensor" set -> PINN training data
│   ├── collocation_points.csv        # 2000 unlabeled points for physics-residual loss
│   ├── boundary_points.csv           # no-slip wall + inlet/outlet boundary points
│   └── dataset_card.json             # documents every physical assumption
├── notebooks/
│   ├── build_notebook.py             # script that generates Week1_EDA.ipynb
│   ├── Week1_EDA.ipynb               # executed EDA notebook (outputs included)
│   ├── velocity_profile_check.png
│   ├── sensor_coverage.png
│   └── collocation_boundary_layout.png
├── docs/
│   └── physics_assumptions.md        # fluid-flow assumptions write-up for the report
├── requirements.txt
└── README.md
```

## Benchmark chosen: Plane Poiseuille Flow

A simple, **validated** 2D steady incompressible viscous flow with a closed-form
analytical solution — exactly the "simple validated fluid-flow benchmark" the
team plan calls for before attempting airfoil flow. Full physics/assumptions
are in `docs/physics_assumptions.md` and `data/dataset_card.json`.

Why this instead of downloading an external dataset: the sandbox here has no
general internet access, and an analytically-derived benchmark is actually
*better* for the mid-review "Physics Audit" — every data point can be checked
against ground truth, and noise is injected deliberately to emulate the
"scarce/noisy real sensor data" scenario described in the project brief.

## How to reproduce

```bash
pip install -r requirements.txt
python data/generate_benchmark.py      # regenerates all 4 CSVs + dataset_card.json
jupyter nbconvert --to notebook --execute --inplace notebooks/Week1_EDA.ipynb
```

## Handoff to teammates

- **Task 1 (PINN/architecture):** use `poiseuille_sparse_sensors.csv` as labeled
  training data, `collocation_points.csv` for the physics loss term, and
  `boundary_points.csv` for the no-slip / inlet-outlet BC loss term.
- **Task 3 (baseline NN & evaluation):** use the same sparse sensor file for a
  fair baseline-vs-PINN comparison; `poiseuille_full_grid.csv` is the held-out
  ground truth for computing MAE/RMSE.
- **Task 4 (backend/dashboard):** `poiseuille_full_grid.csv` columns (x, y,
  u_exact, p_exact) are what the velocity/pressure visualization should plot.

## Next (Week 2)

Preprocess/normalize these files, and if the mentor approves a different or
additional benchmark/dataset, repeat this same pipeline for it.
