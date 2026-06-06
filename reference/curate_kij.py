"""
Curate binary interaction parameters (kij) from NeqSim's INTER.csv for the curated component
set. Emits constant kij for SRK and PR (classic van der Waals mixing). Temperature-dependent
and Huron-Vidal terms are intentionally ignored for v1.
"""

import csv
import json
from pathlib import Path

HERE = Path(__file__).parent
INTER = HERE / "data" / "INTER.csv"
OUT = HERE / "curated"
comp = {c["name"] for c in json.loads((OUT / "components.json").read_text())}


def f(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return 0.0


srk, pr = {}, {}
for r in csv.DictReader(open(INTER, encoding="utf-8-sig")):
    a, b = r["COMP1"], r["COMP2"]
    if a in comp and b in comp:
        ks, kp = f(r["KIJSRK"]), f(r["KIJPR"])
        key = "|".join(sorted([a, b]))
        if ks != 0.0:
            srk[key] = ks
        if kp != 0.0:
            pr[key] = kp

out = {"srk": srk, "pr": pr}
(OUT / "kij.json").write_text(json.dumps(out, indent=2))
print(f"nonzero kij pairs among curated comps: SRK={len(srk)} PR={len(pr)}")
print("\nsample (SRK):")
for k, v in list(srk.items())[:20]:
    print(f"  {k:28s} {v}")
