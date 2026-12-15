import nbformat as nbf

nb = nbf.v4.new_notebook()
cells = []

cells.append(nbf.v4.new_markdown_cell(
"""# AeroTwin — Week 1 EDA Notebook
**Owner:** Data & Physics Research (Task 2)
**Benchmark:** Plane Poiseuille Flow (2D, steady, incompressible, viscous)

Goal for Week 1: load the benchmark, sanity-check it against the analytical
physics, and inspect the sparse "sensor" data the PINN will actually train on.
"""))

cells.append(nbf.v4.new_code_cell(
"""import pandas as pd
import numpy as np
import matplotlib.pyplot as plt

full = pd.read_csv("../data/poiseuille_full_grid.csv")
sensors = pd.read_csv("../data/poiseuille_sparse_sensors.csv")
colloc = pd.read_csv("../data/collocation_points.csv")
bc = pd.read_csv("../data/boundary_points.csv")

full.shape, sensors.shape, colloc.shape, bc.shape"""))

cells.append(nbf.v4.new_markdown_cell("## 1. Basic structure & stats"))
cells.append(nbf.v4.new_code_cell(
"""full.describe()"""))

cells.append(nbf.v4.new_code_cell(
"""sensors.describe()"""))

cells.append(nbf.v4.new_markdown_cell("## 2. Physics sanity check\n"
"Compare noisy sensor readings against the exact analytical solution.\n"
"If noise is well-behaved, mean residual should be ~0."))
cells.append(nbf.v4.new_code_cell(
"""residual_u = full["u_sensor"] - full["u_exact"]
residual_p = full["p_sensor"] - full["p_exact"]
print("u residual mean/std:", residual_u.mean(), residual_u.std())
print("p residual mean/std:", residual_p.mean(), residual_p.std())"""))

cells.append(nbf.v4.new_markdown_cell("## 3. Velocity profile check\nParabolic profile, zero at both walls (no-slip)."))
cells.append(nbf.v4.new_code_cell(
"""one_slice = full[np.isclose(full["x"], full["x"].min())].sort_values("y")
plt.figure()
plt.plot(one_slice["u_exact"], one_slice["y"], label="analytical u(y)")
plt.scatter(one_slice["u_sensor"], one_slice["y"], s=10, color="orange", label="noisy samples")
plt.xlabel("u (velocity)")
plt.ylabel("y (channel height)")
plt.title("Poiseuille velocity profile — sanity check")
plt.legend()
plt.savefig("velocity_profile_check.png", dpi=120, bbox_inches="tight")
plt.show()"""))

cells.append(nbf.v4.new_markdown_cell("## 4. Sparse sensor coverage\nWhere are the 60 training points located in the domain?"))
cells.append(nbf.v4.new_code_cell(
"""plt.figure()
plt.scatter(full["x"], full["y"], s=3, color="lightgray", label="full grid")
plt.scatter(sensors["x"], sensors["y"], s=25, color="red", label="sparse sensors (PINN training data)")
plt.xlabel("x"); plt.ylabel("y")
plt.title("Sparse sensor coverage over domain")
plt.legend()
plt.savefig("sensor_coverage.png", dpi=120, bbox_inches="tight")
plt.show()"""))

cells.append(nbf.v4.new_markdown_cell("## 5. Collocation + boundary points\nUnlabeled interior points (physics loss) and labeled boundary/inlet/outlet points."))
cells.append(nbf.v4.new_code_cell(
"""plt.figure()
plt.scatter(colloc["x"], colloc["y"], s=2, alpha=0.4, label="collocation points")
plt.scatter(bc["x"], bc["y"], s=8, color="green", label="boundary / inlet / outlet points")
plt.xlabel("x"); plt.ylabel("y")
plt.title("Collocation + boundary point layout for PINN training")
plt.legend()
plt.savefig("collocation_boundary_layout.png", dpi=120, bbox_inches="tight")
plt.show()"""))

cells.append(nbf.v4.new_markdown_cell(
"""## 6. Findings / handoff notes for Task 1 (PINN) and Task 3 (baseline NN)

- Benchmark is validated: noisy sensor residuals are centered near zero against the exact solution.
- 60 sparse sensor points (`poiseuille_sparse_sensors.csv`) are the labeled training set — intentionally scarce, matching the project's "tiny real-data" scenario.
- 2000 collocation points (`collocation_points.csv`) are unlabeled — feed these into the physics-residual loss term (no ground truth needed).
- 400 boundary points (`boundary_points.csv`) enforce no-slip walls + inlet/outlet pressure — hand these to Task 1 for the boundary-condition loss term.
- `dataset_card.json` documents every physical assumption (fluid, geometry, pressure gradient) for the report.
- Next step (Week 2): preprocess/normalize these files and extend EDA once real/alternate benchmark data (if approved by mentor) is available; keep this pipeline reproducible via `generate_benchmark.py` (fixed seed = 42).
"""))

nb["cells"] = cells
with open("Week1_EDA.ipynb", "w") as f:
    nbf.write(nb, f)
print("notebook written")
