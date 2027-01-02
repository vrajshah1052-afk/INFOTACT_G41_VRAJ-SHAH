# AeroTwin: Data & Physics Research (Task 2)

Physics-informed neural network internship project, Infotact Solutions.
This branch holds the benchmark data, preprocessing, physics checks and sensor studies.
The data is synthetic (exact Plane Poiseuille solution plus noise).

## Quick start
```bash
pip install -r requirements.txt
python data/generate_benchmark.py
python preprocessing/preprocess_boundary.py
python preprocessing/integrate_collocation_boundary.py
python preprocessing/physics_residual_check.py
python generate_dataset_manifest.py
python -m pytest -q
```

## Layout
| Path | Content |
|---|---|
| `config.yaml`, `config_loader.py` | all physical constants |
| `data/` | generator and raw datasets |
| `preprocessing/` | cleaning, merging, physics check |
| `pinn_dataset.py`, `nondim.py` | loader and scaled Navier-Stokes residuals |
| `studies/` | noise, sensor count and placement studies |
| `tests/` | physics and data tests |
| `docs/` | methodology, assumptions, units, PDE |
| `notebooks/` | EDA |
| `site/` | showcase page (`python site/build_data.py`, then open `site/index.html`) |

## Use by teammates
```python
from pinn_dataset import PINNDataset
ds = PINNDataset(nondim=True)
xy, u, p = ds.sensor_data()
colloc = ds.collocation_inputs()
```
The PyTorch loss example in `docs/nondimensional_pde.md` is not yet tested with a model.

Start reading at `docs/data_methodology.md`.

## Heat equation audit
See `heat_audit/PROOF.md`. Needs `pip install torch`; run `python heat_audit/heat_pinn.py`.
