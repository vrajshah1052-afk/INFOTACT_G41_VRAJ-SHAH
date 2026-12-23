# Non-dimensional PDE (handoff to Task 1)

## Scales (computed in `nondim.py` from `config.yaml`)
| Variable | Scaled form | Scale |
|---|---|---|
| x | x* = x / L | L = 0.2 m |
| y | y* = y / H | H = 0.01 m |
| u | u* = u / U | U = 0.0625 m/s |
| v | v* = v / (U H / L) | 0.003125 m/s |
| p | p* = p / P | P = 1 Pa |

## Equations (all variables starred)
    continuity:  u_x + v_y = 0
    x-momentum:  31.25 (u u_x + v u_y) + 8 p_x - (0.0025 u_xx + u_yy) = 0
    y-momentum:  0.00977 (u v_x + v v_y) + p_y - 0.0003125 (0.0025 v_xx + v_yy) = 0

## Boundary conditions
- Walls (y = 0 and y = 1): u = 0, v = 0
- Inlet (x = 0): p = 0, v = 0
- Outlet (x = 1): p = -1, v = 0

## Exact solution (for validation only)
u = 4 (y - y^2),  v = 0,  p = -x

## PyTorch use
`model` maps (N,2) [x*, y*] to (N,3) [u*, v*, p*]. Use a smooth activation (tanh).

```python
import torch
from nondim import residuals
from pinn_dataset import PINNDataset

def grad(f, xy):
    return torch.autograd.grad(f, xy, torch.ones_like(f), create_graph=True)[0]

def pde_loss(model, xy):
    xy = xy.clone().requires_grad_(True)
    u, v, p = model(xy).split(1, dim=1)
    du, dv, dp = grad(u, xy), grad(v, xy), grad(p, xy)
    u_x, u_y = du[:, :1], du[:, 1:]
    v_x, v_y = dv[:, :1], dv[:, 1:]
    res = residuals(u, v, u_x, u_y, v_x, v_y, dp[:, :1], dp[:, 1:],
                    grad(u_x, xy)[:, :1], grad(u_y, xy)[:, 1:],
                    grad(v_x, xy)[:, :1], grad(v_y, xy)[:, 1:])
    return sum((r ** 2).mean() for r in res)

ds = PINNDataset(nondim=True)
loss = pde_loss(model, ds.collocation_inputs(as_torch=True))
```
