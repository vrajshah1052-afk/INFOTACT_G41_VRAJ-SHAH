"""
Non-dimensional scaling + scaled Navier-Stokes residuals (steady, incompressible).

x* = x/L   y* = y/H   u* = u/U   v* = v/(U*H/L)   p* = p/P
U = analytical max velocity, P = pressure drop over the channel.

residuals() is plain arithmetic, so it works on numpy arrays and torch tensors.
"""
from config_loader import load_config

_p = load_config()["physics"]
MU, H, L, DPDX, RHO = (float(_p[k]) for k in ("mu", "H", "L", "dPdx", "rho"))

U = -DPDX * H**2 / (8 * MU)          # velocity scale [m/s]
V = U * H / L                        # cross-flow velocity scale [m/s]
P = -DPDX * L                        # pressure scale [Pa]

CONV_X = RHO * U * H**2 / (MU * L)   # convection coefficient, x-momentum
PRES_X = P * H**2 / (MU * U * L)     # pressure coefficient, x-momentum
ASPECT2 = (H / L) ** 2
CONV_Y = RHO * U**2 * H**2 / (L**2 * P)
VISC_Y = MU * U / (P * L)


def residuals(u, v, u_x, u_y, v_x, v_y, p_x, p_y, u_xx, u_yy, v_xx, v_yy):
    """All inputs non-dimensional. Returns (continuity, x_momentum, y_momentum)."""
    continuity = u_x + v_y
    x_mom = CONV_X * (u * u_x + v * u_y) + PRES_X * p_x - (ASPECT2 * u_xx + u_yy)
    y_mom = CONV_Y * (u * v_x + v * v_y) + p_y - VISC_Y * (ASPECT2 * v_xx + v_yy)
    return continuity, x_mom, y_mom
