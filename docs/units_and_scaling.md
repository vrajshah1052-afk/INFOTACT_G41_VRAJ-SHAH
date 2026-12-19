# Units & Scaling Reference — AeroTwin (Task 2)

Purpose: every csv in this project mixes **raw physical units** with
**normalized [0,1] values**. This doc is the single source of truth so
nobody (Task 1, 3, 4) accidentally feeds a raw-unit column where a
normalized one is expected, or vice versa.

Physical constants used everywhere (must stay consistent across all scripts):

| Symbol | Meaning | Value |
|---|---|---|
| L | channel length | 0.2 m |
| H | channel height | 0.01 m |
| mu | dynamic viscosity | 1.0e-3 Pa·s |
| dP/dx | pressure gradient | -500 Pa/m |
| rho | density | 1000 kg/m^3 |

Normalization rule (same everywhere): `x_norm = x / L`, `y_norm = y / H`
→ always maps to the [0, 1] range.

---

## `data/poiseuille_full_grid.csv` & `data/poiseuille_sparse_sensors.csv`

| Column | Raw / Normalized | Unit | Notes |
|---|---|---|---|
| x | raw | m | 0 to L |
| y | raw | m | 0 to H |
| u_exact | raw | m/s | analytical velocity, no noise |
| v_exact | raw | m/s | always 0 (fully developed flow) |
| p_exact | raw | Pa | analytical pressure |
| u_sensor | raw | m/s | u_exact + Gaussian noise (emulated sensor) |
| p_sensor | raw | Pa | p_exact + Gaussian noise (emulated sensor) |

No `x_norm`/`y_norm` in these files — normalize before feeding to any model.

## `data/collocation_points.csv` (raw, pre-Day-3)

| Column | Raw / Normalized | Unit |
|---|---|---|
| x | raw | m |
| y | raw | m |

Superseded by `preprocessing/collocation_points_preprocessed.csv` below —
use the preprocessed version for training.

## `data/boundary_points.csv` (raw, pre-Day-2)

| Column | Raw / Normalized | Unit | Notes |
|---|---|---|---|
| x | raw | m | |
| y | raw | m | |
| u_bc | raw | m/s | 0 for wall rows, NaN for inlet/outlet rows |
| v_bc | raw | m/s | 0 for wall rows, NaN for inlet/outlet rows |
| p_bc | raw | Pa | NaN for wall rows, set for inlet/outlet rows |
| type | — | categorical | wall_bottom / wall_top / inlet / outlet |

Superseded by `preprocessing/boundary_points_preprocessed.csv` below.

## `preprocessing/boundary_points_preprocessed.csv` (Day 2 output)

| Column | Raw / Normalized | Unit |
|---|---|---|
| x | raw | m |
| y | raw | m |
| u_bc | raw | m/s |
| v_bc | raw | m/s |
| p_bc | raw | Pa |
| type | — | categorical |
| **x_norm** | **normalized** | unitless [0,1] |
| **y_norm** | **normalized** | unitless [0,1] |

→ Feed the model `x_norm`/`y_norm` as inputs. `u_bc`/`v_bc`/`p_bc` stay in
raw physical units (velocity/pressure targets are NOT rescaled, only
coordinates are).

## `preprocessing/collocation_points_preprocessed.csv` (Day 3 output)

| Column | Raw / Normalized | Unit |
|---|---|---|
| x | raw | m |
| y | raw | m |
| **x_norm** | **normalized** | unitless [0,1] |
| **y_norm** | **normalized** | unitless [0,1] |
| role | — | always "collocation" |
| point_type | — | always "interior" |

## `preprocessing/pinn_training_points_combined.csv` (Day 3 output — main training file)

| Column | Raw / Normalized | Unit | Notes |
|---|---|---|---|
| x | raw | m | |
| y | raw | m | |
| **x_norm** | **normalized** | unitless [0,1] | **use this as model input** |
| **y_norm** | **normalized** | unitless [0,1] | **use this as model input** |
| role | — | categorical | "collocation" (unlabeled, physics loss) or "boundary" (labeled, BC loss) |
| point_type | — | categorical | interior / wall_bottom / wall_top / inlet / outlet |
| u_bc | raw | m/s | NaN for collocation rows |
| v_bc | raw | m/s | NaN for collocation rows |
| p_bc | raw | Pa | NaN for collocation rows, and for wall rows (only set for inlet/outlet) |

---

## Rules of thumb for every teammate

1. **Model inputs (x, y) → always use the `_norm` columns.** Never feed raw
   meter values into the network.
2. **Targets/labels (u, v, p) → always raw physical units.** Do not rescale
   velocity or pressure; only coordinates are normalized in this project.
3. If you add a new file, append a row/section to this doc in the same
   commit — don't let it drift out of sync.
4. Any mismatch between a script's constants (L, H, mu, dP/dx) and the
   table at the top of this file is a bug — `data/generate_benchmark.py`
   is the single source of truth for these values.
