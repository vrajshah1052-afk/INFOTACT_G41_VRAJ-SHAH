"""
AeroTwin - Task 2 (Data & Physics Research)
Day 8 commit: data loader utility for Task 1 (PINN) and Task 3 (baseline NN).

Loads preprocessing/pinn_training_points_combined.csv, splits it by role
(collocation vs boundary) and by boundary point_type (wall_bottom, wall_top,
inlet, outlet), and returns ready-to-use numpy arrays (and torch tensors if
torch is installed) -- so nobody has to re-write the same pandas filtering
boilerplate.

Usage (Task 1 / Task 3):

    from pinn_dataset import PINNDataset

    ds = PINNDataset()
    colloc_xy = ds.collocation_inputs()              # (N, 2) numpy array: [x_norm, y_norm]
    wall_xy, wall_uv = ds.wall_bc()                   # no-slip points + targets (u=v=0)
    inlet_xy, inlet_p = ds.inlet_bc()
    outlet_xy, outlet_p = ds.outlet_bc()

    # torch tensors (only if torch is installed in the environment)
    colloc_xy_t = ds.collocation_inputs(as_torch=True)
"""

import os
import numpy as np
import pandas as pd

import nondim as nd

try:
    import torch
    _HAS_TORCH = True
except ImportError:
    _HAS_TORCH = False

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_COMBINED_PATH = os.path.join(HERE, "preprocessing", "pinn_training_points_combined.csv")


class PINNDataset:
    """Thin, dependency-light wrapper around pinn_training_points_combined.csv."""

    def __init__(self, path=DEFAULT_COMBINED_PATH, nondim=False):
        # nondim=True -> targets are u/U, v/V, p/P (see nondim.py)
        self.u_scale, self.v_scale, self.p_scale = (nd.U, nd.V, nd.P) if nondim else (1.0, 1.0, 1.0)
        if not os.path.exists(path):
            raise FileNotFoundError(
                f"{path} not found. Run preprocessing/integrate_collocation_boundary.py first."
            )
        self.path = path
        self.df = pd.read_csv(path)
        self._validate()

    def _validate(self):
        required_cols = {"x_norm", "y_norm", "role", "point_type", "u_bc", "v_bc", "p_bc"}
        missing = required_cols - set(self.df.columns)
        if missing:
            raise ValueError(f"Combined CSV missing expected columns: {missing}")

    def _to_output(self, arr, as_torch):
        if as_torch:
            if not _HAS_TORCH:
                raise ImportError("torch is not installed; call with as_torch=False, "
                                   "or `pip install torch` to use as_torch=True.")
            return torch.tensor(arr, dtype=torch.float32)
        return arr

    # ---------- collocation (unlabeled, physics-loss points) ----------
    def collocation_inputs(self, as_torch=False):
        """Returns (N, 2) array of [x_norm, y_norm] for the physics-residual loss."""
        rows = self.df[self.df["role"] == "collocation"]
        arr = rows[["x_norm", "y_norm"]].to_numpy(dtype=np.float32)
        return self._to_output(arr, as_torch)

    # ---------- boundary subsets ----------
    def _boundary_rows(self, point_type):
        return self.df[(self.df["role"] == "boundary") & (self.df["point_type"] == point_type)]

    def wall_bc(self, as_torch=False):
        """No-slip walls (wall_bottom + wall_top combined).
        Returns (xy, uv): xy is (N,2) [x_norm, y_norm], uv is (N,2) [u_bc, v_bc] (all zeros)."""
        rows = self.df[(self.df["role"] == "boundary") &
                        (self.df["point_type"].isin(["wall_bottom", "wall_top"]))]
        xy = rows[["x_norm", "y_norm"]].to_numpy(dtype=np.float32)
        uv = (rows[["u_bc", "v_bc"]].to_numpy() / [self.u_scale, self.v_scale]).astype(np.float32)
        return self._to_output(xy, as_torch), self._to_output(uv, as_torch)

    def inlet_bc(self, as_torch=False):
        """Inlet points. Returns (xy, p): xy is (N,2), p is (N,1) pressure target."""
        rows = self._boundary_rows("inlet")
        xy = rows[["x_norm", "y_norm"]].to_numpy(dtype=np.float32)
        p = (rows[["p_bc"]].to_numpy() / self.p_scale).astype(np.float32)
        return self._to_output(xy, as_torch), self._to_output(p, as_torch)

    def outlet_bc(self, as_torch=False):
        """Outlet points. Returns (xy, p): xy is (N,2), p is (N,1) pressure target."""
        rows = self._boundary_rows("outlet")
        xy = rows[["x_norm", "y_norm"]].to_numpy(dtype=np.float32)
        p = (rows[["p_bc"]].to_numpy() / self.p_scale).astype(np.float32)
        return self._to_output(xy, as_torch), self._to_output(p, as_torch)

    # ---------- labeled sensor data ----------
    def sensor_data(self, as_torch=False):
        """Sparse noisy sensors. Returns (xy, u, p): xy is (N,2), u and p are (N,1)."""
        df = pd.read_csv(os.path.join(HERE, "data", "poiseuille_sparse_sensors.csv"))
        xy = (df[["x", "y"]].to_numpy() / [nd.L, nd.H]).astype(np.float32)
        u = (df[["u_sensor"]].to_numpy() / self.u_scale).astype(np.float32)
        p = (df[["p_sensor"]].to_numpy() / self.p_scale).astype(np.float32)
        return tuple(self._to_output(a, as_torch) for a in (xy, u, p))

    # ---------- convenience ----------
    def summary(self):
        counts = self.df.groupby(["role", "point_type"]).size().to_dict()
        return {
            "total_points": len(self.df),
            "counts_by_role_and_type": {str(k): int(v) for k, v in counts.items()},
            "torch_available": _HAS_TORCH,
            "source_file": self.path,
        }


if __name__ == "__main__":
    ds = PINNDataset()
    print("Dataset summary:")
    for k, v in ds.summary().items():
        print(f"  {k}: {v}")

    colloc = ds.collocation_inputs()
    wall_xy, wall_uv = ds.wall_bc()
    inlet_xy, inlet_p = ds.inlet_bc()
    outlet_xy, outlet_p = ds.outlet_bc()

    print(f"\ncollocation_inputs shape: {colloc.shape}")
    print(f"wall_bc shapes: xy={wall_xy.shape}, uv={wall_uv.shape}")
    print(f"inlet_bc shapes: xy={inlet_xy.shape}, p={inlet_p.shape}")
    print(f"outlet_bc shapes: xy={outlet_xy.shape}, p={outlet_p.shape}")
    print("\nSanity: wall uv should be all zero ->", np.allclose(wall_uv, 0.0))
