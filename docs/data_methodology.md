# Data Methodology (Task 2: Data & Physics Research)

## 1. Benchmark
Plane Poiseuille flow: steady, incompressible, laminar flow between two plates.
Chosen because it has an exact solution, so every value can be checked.

| Quantity | Value |
|---|---|
| Channel L x H | 0.2 m x 0.01 m |
| Viscosity, density | 1.0e-3 Pa.s, 1000 kg/m^3 |
| dP/dx | -5 Pa/m |
| Max velocity | 0.0625 m/s |
| Reynolds number (mean velocity, H) | about 417 (laminar) |

The data is **synthetic**: exact solution plus Gaussian noise. No measured data is used.
This is a team proposal; dataset and geometry still need mentor approval.

## 2. Datasets
| Set | Size | Use |
|---|---|---|
| Full grid | 1600 (40 x 40) | evaluation reference |
| Sparse sensors | 60, noise std 2% of each field's max | labeled training data |
| Collocation | 2000 | PDE loss |
| Boundary | 400 (100 each: two walls, inlet, outlet) | boundary loss |

Sensors are sampled from the full grid. For a fair evaluation, report errors against
the exact columns, and state that sensor locations are part of that grid.

## 3. Processing
Generate, clean (duplicates, NaN), normalize (x/L, y/H), merge, optionally scale
targets (`nondim.py`). All constants come from `config.yaml`. Fixed seed 42.
See `units_and_scaling.md` and `nondimensional_pde.md`.

## 4. Validation
- `physics_residual_check.py` fits dP/dx and d2u/dy2 from the CSVs and checks
  mu * d2u/dy2 = dP/dx, plus wall values. From the 60 noisy sensors the same fit
  is off by about 0.1% (dP/dx) and 2.1% (viscous term).
- pytest runs in GitHub Actions on every push and pull request.
- `MANIFEST.json` records MD5 and row counts.

## 5. Studies (mean relative L2 error, 2% noise, 10 sensors)
| Sensor placement | Plain parabola | No-slip fit |
|---|---|---|
| Uniform | 1.84% | 0.70% |
| Near walls | 2.27% | 1.30% |
| Centre | 9.26% | 0.54% |

Full results are in `studies/`.

## 6. Fix log
Early data had a reversed pressure gradient and dP/dx = -500 Pa/m (Re about 42,000,
not laminar). Both were fixed and all data regenerated; tests now cover them.
The old physics check substituted dP/dx into itself and never read pressure data.
It was replaced by the data-based fit.

## 7. Limits
- The fits in the studies assume a parabola, which is how the data was made (best case).
- Same noise level at every position; real sensors may differ near walls.
- One simple geometry. Nothing here shows accuracy for airfoils or heat transfer.
- MD5 values can differ on Windows because of line endings (CRLF), even when numbers match.
