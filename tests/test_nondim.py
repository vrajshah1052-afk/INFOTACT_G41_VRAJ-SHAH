import numpy as np

import nondim as nd
from pinn_dataset import PINNDataset


def test_exact_solution_has_zero_scaled_residual():
    y = np.linspace(0, 1, 50)
    z = np.zeros_like(y)
    u, u_y, u_yy = 4 * (y - y**2), 4 - 8 * y, np.full_like(y, -8.0)
    res = nd.residuals(u=u, v=z, u_x=z, u_y=u_y, v_x=z, v_y=z,
                       p_x=z - 1, p_y=z, u_xx=z, u_yy=u_yy, v_xx=z, v_yy=z)
    for r in res:
        assert np.allclose(r, 0)


def test_scaled_targets_are_order_one():
    ds = PINNDataset(nondim=True)
    _, u, p = ds.sensor_data()
    assert 0.8 < u.max() < 1.2
    assert -1.2 < p.min() < -0.8
    assert np.allclose(ds.outlet_bc()[1], -1)
    assert np.allclose(ds.inlet_bc()[1], 0)


def test_default_loader_stays_in_physical_units():
    ds = PINNDataset()
    assert np.allclose(ds.outlet_bc()[1], nd.DPDX * nd.L)
    assert np.isclose(ds.sensor_data()[1].max(), nd.U, rtol=0.2)
