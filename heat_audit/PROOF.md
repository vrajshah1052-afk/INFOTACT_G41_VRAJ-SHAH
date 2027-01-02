# Physics Audit: 2D heat equation

## Problem (non-dimensional)
u_t = alpha (u_xx + u_yy) on (0,1)^2, t in (0, T], alpha = 0.1, T = 1.
Walls u = 0. Start u = sin(pi x) sin(pi y). **No temperature data is used.**

## Model
u_N = sin(pi x) sin(pi y) + t x(1-x) y(1-y) N(x,y,t)

At t = 0 and on all walls the second term vanishes, so initial and wall
conditions hold exactly for any network weights.

## Error bound
Let r = u_N,t - alpha Lap(u_N) (PDE residual), M = sup |r|, e = u_N - u.
Then e_t - alpha Lap(e) = r, and e = 0 at t = 0 and on the walls.

Set w = e - M t. Then w_t - alpha Lap(w) = r - M <= 0. By the maximum principle,
w takes its maximum at t = 0 or on the walls, where w = -M t <= 0.
So e <= M t. The same argument for -e gives

**|u_N(x,y,t) - u(x,y,t)| <= M t for every point in the domain.**

## Results (see audit_report.json)
| Measure | Value |
|---|---|
| Largest residual found, M | 3.3e-3 |
| Largest actual error found | 8.6e-5 |
| Bound T x M | 3.3e-3 |
| Points breaking the bound | 0 of 202,561 |

## What this does NOT prove
- The residual is small, **not zero**. The network satisfies the heat equation approximately.
- The inequality is proven, but M is **measured by sampling**. A spike between sample
  points is not ruled out. A certificate would need interval or bound-propagation methods.
- One simple 2D case with an exact solution. Not a turbine blade, not 3D.
