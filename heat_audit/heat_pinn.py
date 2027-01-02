"""
Physics audit: PINN for the 2D heat equation on the unit square.

    u_t = alpha (u_xx + u_yy),  u = 0 on the walls,  u(x,y,0) = sin(pi x) sin(pi y)

No temperature data is used anywhere. Initial and wall conditions are built
into the model, so only the PDE residual is trained. See PROOF.md.

    python heat_audit/heat_pinn.py
"""
import json
import math
import sys
from pathlib import Path

import torch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from config_loader import load_config

CFG = load_config()
ALPHA, T_END = float(CFG["heat"]["alpha"]), float(CFG["heat"]["t_end"])
torch.set_default_dtype(torch.float64)


class HeatPINN(torch.nn.Module):
    def __init__(self, width=32):
        super().__init__()
        layers, n = [], 3
        for _ in range(3):
            layers += [torch.nn.Linear(n, width), torch.nn.Tanh()]
            n = width
        self.net = torch.nn.Sequential(*layers, torch.nn.Linear(n, 1))

    def forward(self, p):
        x, y, t = p[:, :1], p[:, 1:2], p[:, 2:]
        start = torch.sin(math.pi * x) * torch.sin(math.pi * y)
        return start + t * x * (1 - x) * y * (1 - y) * self.net(p)


def exact(p):
    x, y, t = p[:, :1], p[:, 1:2], p[:, 2:]
    decay = torch.exp(-2 * ALPHA * math.pi**2 * t)
    return decay * torch.sin(math.pi * x) * torch.sin(math.pi * y)


def grad(f, p):
    return torch.autograd.grad(f.sum(), p, create_graph=True)[0]


def residual(model, p):
    p = p.clone().requires_grad_(True)
    g = grad(model(p), p)
    u_xx = grad(g[:, 0], p)[:, 0]
    u_yy = grad(g[:, 1], p)[:, 1]
    return g[:, 2] - ALPHA * (u_xx + u_yy)


def sample(n):
    p = torch.rand(n, 3)
    p[:, 2] *= T_END
    return p


def train(model, adam_steps=2500, lbfgs_steps=1500):
    opt = torch.optim.Adam(model.parameters(), lr=5e-3)
    sched = torch.optim.lr_scheduler.StepLR(opt, 500, 0.5)
    for _ in range(adam_steps):
        opt.zero_grad()
        residual(model, sample(800)).pow(2).mean().backward()
        opt.step()
        sched.step()
    pts = sample(3000)
    opt = torch.optim.LBFGS(model.parameters(), max_iter=lbfgs_steps, history_size=50,
                            tolerance_grad=1e-10, tolerance_change=1e-14,
                            line_search_fn="strong_wolfe")

    def closure():
        opt.zero_grad()
        loss = residual(model, pts).pow(2).mean()
        loss.backward()
        return loss

    opt.step(closure)


def audit(model):
    """Check the trained model on points it never trained on."""
    s = torch.linspace(0, 1, 61)
    grid = torch.cartesian_prod(s, s, torch.linspace(0, T_END, 41))
    points = torch.cat([grid, sample(50000)])
    r_max, r_sq, e_max, violations = 0.0, 0.0, 0.0, 0
    residuals, errors, times = [], [], []
    for chunk in points.split(8000):
        residuals.append(residual(model, chunk).detach().abs())
        with torch.no_grad():
            errors.append((model(chunk) - exact(chunk)).abs()[:, 0])
        times.append(chunk[:, 2])
    r, e, t = torch.cat(residuals), torch.cat(errors), torch.cat(times)
    r_max = r.max().item()
    violations = int((e > r_max * t + 1e-12).sum())
    return {
        "training_data_points": 0,
        "audit_points": int(len(points)),
        "max_residual": r_max,
        "rms_residual": r.pow(2).mean().sqrt().item(),
        "max_error_vs_exact": e.max().item(),
        "error_bound_t_end_times_max_residual": T_END * r_max,
        "bound_violations": violations,
        "status": "PASSED" if violations == 0 else "FAILED",
    }


def main():
    torch.manual_seed(CFG["dataset"]["random_seed"])
    model = HeatPINN()
    train(model)
    report = audit(model)
    torch.save(model.state_dict(), HERE / "heat_model.pt")
    (HERE / "audit_report.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
