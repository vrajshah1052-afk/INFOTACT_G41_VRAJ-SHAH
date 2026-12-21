"""
AeroTwin - Task 2 (Data & Physics Research)
Day 7: shared config loader. Every script imports `load_config()` from
here instead of hardcoding MU, H, L, dPdx, seed, etc.
"""

import os
import yaml

CONFIG_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "config.yaml")

def load_config(path=CONFIG_PATH):
    with open(path, "r") as f:
        cfg = yaml.safe_load(f)
    return cfg
