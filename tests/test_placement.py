import numpy as np

from studies.sensor_placement_study import place


def test_sensors_land_in_their_region():
    rng = np.random.default_rng(0)
    walls = place("near_walls", 100, rng)
    centre = place("centre", 100, rng)
    assert ((walls <= 0.2) | (walls >= 0.8)).all()
    assert (walls <= 0.2).sum() == 50
    assert ((centre >= 0.3) & (centre <= 0.7)).all()
