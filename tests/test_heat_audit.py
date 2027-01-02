import json
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parents[1] / "heat_audit"


def test_saved_audit_is_within_bound():
    r = json.loads((HERE / "audit_report.json").read_text())
    assert r["training_data_points"] == 0
    assert r["bound_violations"] == 0
    assert r["max_error_vs_exact"] <= r["error_bound_t_end_times_max_residual"]


def test_initial_and_wall_conditions_are_exact():
    torch = pytest.importorskip("torch")
    from heat_audit.heat_pinn import HeatPINN, exact
    model = HeatPINN()   # untrained: conditions must hold for any weights
    p = torch.rand(200, 3, dtype=torch.float64)
    for column, value in [(2, 0.0), (0, 0.0), (0, 1.0), (1, 0.0), (1, 1.0)]:
        q = p.clone()
        q[:, column] = value
        assert torch.allclose(model(q), exact(q) if column == 2 else torch.zeros(200, 1, dtype=torch.float64), atol=1e-12)
