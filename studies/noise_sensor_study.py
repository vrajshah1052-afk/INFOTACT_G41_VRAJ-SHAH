"""
Day 11: how do sensor count and noise level affect velocity-profile error?

Two least-squares fits on noisy sensors (y* = y/H, u* = u/U):
  plain  : u = a*y^2 + b*y + c          (no physics)
  noslip : u = k*y*(1-y)                (walls forced to zero)

Limit: data is generated from a parabola, so these fits have the correct
shape built in. Best case for this benchmark, not a general result.
"""
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from config_loader import load_config

SENSORS = [10, 20, 50, 100, 200]
NOISE = [0.01, 0.02, 0.05, 0.10]   # std as fraction of max velocity
TRIALS = 500


def exact(y):
    return 4 * y * (1 - y)


def rel_l2(pred, true):
    return np.linalg.norm(pred - true) / np.linalg.norm(true)


def fit_errors(y, u, y_eval):
    plain = np.polyval(np.polyfit(y, u, 2), y_eval)
    basis = y * (1 - y)
    noslip = (basis @ u) / (basis @ basis) * y_eval * (1 - y_eval)
    truth = exact(y_eval)
    return rel_l2(plain, truth), rel_l2(noslip, truth)


def run(seed, trials=TRIALS):
    rng = np.random.default_rng(seed)
    y_eval = np.linspace(0, 1, 201)
    rows = []
    for noise in NOISE:
        for n in SENSORS:
            errs = []
            for _ in range(trials):
                y = rng.uniform(0, 1, n)
                u = exact(y) + rng.normal(0, noise, n)
                errs.append(fit_errors(y, u, y_eval))
            mean = 100 * np.mean(errs, axis=0)
            rows.append({"noise_pct": 100 * noise, "n_sensors": n,
                         "plain_error_pct": mean[0], "noslip_error_pct": mean[1]})
    return pd.DataFrame(rows)


def main():
    df = run(load_config()["dataset"]["random_seed"])
    df.round(4).to_csv(HERE / "noise_sensor_results.csv", index=False)

    fig, axes = plt.subplots(1, 2, figsize=(10, 4), sharey=True)
    for ax, col, title in zip(axes, ["plain_error_pct", "noslip_error_pct"],
                              ["Plain parabola", "No-slip enforced"]):
        for noise, g in df.groupby("noise_pct"):
            ax.loglog(g["n_sensors"], g[col], marker="o", label=f"{noise:g}% noise")
        ax.set_title(title)
        ax.set_xlabel("number of sensors")
    axes[0].set_ylabel("mean relative L2 error (%)")
    axes[0].legend()
    fig.tight_layout()
    fig.savefig(HERE / "noise_sensor_study.png", dpi=130)
    print(df.round(3).to_string(index=False))


if __name__ == "__main__":
    main()
