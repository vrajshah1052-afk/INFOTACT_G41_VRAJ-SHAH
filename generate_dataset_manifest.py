"""
AeroTwin - Task 2 (Data & Physics Research)
Day 6 commit: Dataset versioning / checksum manifest.

Why: proves the "reproducible dataset pipeline" claim from the project
brief. Hashes every csv in the project (md5), logs row/column counts,
and timestamps it. Re-run anytime to confirm nothing drifted, or to
compare against an earlier MANIFEST.json if a teammate regenerates data.
"""

import os
import hashlib
import json
import datetime
import pandas as pd
from config_loader import load_config

HERE = os.path.dirname(os.path.abspath(__file__))
CFG = load_config()

# every tracked csv in the project, grouped by stage of the pipeline
TRACKED_FILES = [
    "data/poiseuille_full_grid.csv",
    "data/poiseuille_sparse_sensors.csv",
    "data/collocation_points.csv",
    "data/boundary_points.csv",
    "preprocessing/boundary_points_preprocessed.csv",
    "preprocessing/collocation_points_preprocessed.csv",
    "preprocessing/pinn_training_points_combined.csv",
]

def md5_of_file(path, block_size=65536):
    h = hashlib.md5()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(block_size), b""):
            h.update(chunk)
    return h.hexdigest()

def manifest_entry(rel_path):
    full_path = os.path.join(HERE, rel_path)
    if not os.path.exists(full_path):
        return {"path": rel_path, "status": "MISSING"}

    df = pd.read_csv(full_path)
    return {
        "path": rel_path,
        "status": "OK",
        "md5": md5_of_file(full_path),
        "size_bytes": os.path.getsize(full_path),
        "rows": len(df),
        "columns": list(df.columns),
    }

def load_previous_manifest(path=os.path.join(HERE, "MANIFEST.json")):
    if os.path.exists(path):
        with open(path) as f:
            return json.load(f)
    return None

def diff_against_previous(new_entries, previous):
    if previous is None:
        return ["no previous MANIFEST.json found -> this is the first version"]

    prev_by_path = {e["path"]: e for e in previous.get("files", [])}
    changes = []
    for entry in new_entries:
        prev = prev_by_path.get(entry["path"])
        if prev is None:
            changes.append(f"NEW file: {entry['path']}")
        elif prev.get("md5") != entry.get("md5"):
            changes.append(f"CHANGED: {entry['path']} (md5 differs from previous manifest)")
    for prev_path in prev_by_path:
        if prev_path not in [e["path"] for e in new_entries]:
            changes.append(f"REMOVED: {prev_path}")
    if not changes:
        changes.append("no changes since previous manifest -> dataset unchanged, reproducible")
    return changes

def main():
    previous = load_previous_manifest()
    entries = [manifest_entry(p) for p in TRACKED_FILES]
    changes = diff_against_previous(entries, previous)

    manifest = {
        "generated_at_utc": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "project": "AeroTwin - Task 2 Data & Physics Research",
        "random_seed": CFG["dataset"]["random_seed"],
        "file_count": len(entries),
        "files": entries,
        "changes_since_previous_manifest": changes,
    }

    out_path = os.path.join(HERE, "MANIFEST.json")
    with open(out_path, "w") as f:
        json.dump(manifest, f, indent=2)

    print(f"Tracked files: {len(entries)}")
    for e in entries:
        if e["status"] == "OK":
            print(f"  {e['path']:55s} rows={e['rows']:<6} md5={e['md5'][:10]}...")
        else:
            print(f"  {e['path']:55s} MISSING")
    print("Changes since previous manifest:")
    for c in changes:
        print("  -", c)
    print(f"Saved: MANIFEST.json")

if __name__ == "__main__":
    main()
