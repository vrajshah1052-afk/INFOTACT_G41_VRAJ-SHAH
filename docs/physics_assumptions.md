# Fluid-Flow Assumptions — Week 1 Benchmark

## Benchmark: Plane Poiseuille Flow

Steady, incompressible, viscous, pressure-driven flow between two infinite
parallel plates (2D cross-section modeled).

### Assumptions
1. Fully developed flow: velocity does not change along the flow direction (du/dx = 0).
2. Incompressible, Newtonian fluid (constant density, constant viscosity).
3. Steady state: no time dependence.
4. No-slip boundary condition at both walls (u = 0 at y = 0 and y = H).
5. Constant imposed pressure gradient dP/dx driving the flow.
6. No body forces (gravity neglected in-plane).

### Governing equation
Reduced Navier-Stokes (x-momentum) for this case:

```
mu * d2u/dy2 = dP/dx
```

### Analytical solution
```
u(y) = (1 / (2*mu)) * (-dP/dx) * (H*y - y^2),   0 <= y <= H
v(x,y) = 0
p(x) = p0 + (dP/dx) * x      (dP/dx < 0, pressure drops along flow)
```

### Parameters used (documented for report / reproducibility)
| Parameter | Symbol | Value |
|---|---|---|
| Dynamic viscosity | mu | 1.0e-3 Pa·s |
| Channel height | H | 0.01 m |
| Channel length | L | 0.2 m |
| Pressure gradient | dP/dx | -5 Pa/m |
| Density (reference) | rho | 1000 kg/m^3 |

### Why this benchmark for Week 1
- Matches the proposed workflow: "start with a simple validated fluid-flow
  benchmark... extend to airfoil if feasible."
- Closed-form solution lets us validate both the dataset itself and, later,
  the PINN's predictions against ground truth everywhere (not just at sensor
  locations) — this is exactly what the mid-review "Physics Audit" checks.
- Boundary conditions (no-slip, inlet/outlet pressure) are simple and
  unambiguous, making the physics-loss term easy for Task 1 to implement
  correctly before tackling a more complex airfoil geometry.

### Open item for mentor approval
Per the assignment letter, dataset/geometry/equations are not prescribed —
this Poiseuille benchmark is a team proposal. If an alternate benchmark
dataset is approved later, re-run `generate_benchmark.py`'s structure
(grid → sparse sensors → collocation points → boundary points) against it.

## Laminar check
Mean velocity = (-dP/dx) * H^2 / (12 * mu) = 0.0417 m/s, so Re (based on H) = rho * u_mean * H / mu = about 417. Flow is laminar, so the Poiseuille solution applies.

## Fix log (Day 9)
Earlier data had the pressure sign reversed and dP/dx = -500 Pa/m (Re about 42,000, not laminar). Both fixed and all datasets regenerated.
