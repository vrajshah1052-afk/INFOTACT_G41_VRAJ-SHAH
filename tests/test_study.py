import numpy as np

from studies.noise_sensor_study import exact, fit_errors


def test_fits_are_exact_without_noise():
    y = np.linspace(0.05, 0.95, 20)
    errors = fit_errors(y, exact(y), np.linspace(0, 1, 101))
    assert np.allclose(errors, 0)
