"""
Curate a compact component database from NeqSim's COMP.csv for the browser PVT engine.
Selects common reservoir-fluid components and emits SI-unit JSON. (kij from INTER.csv is
added in a separate step.)

Units: COMP.csv has TC in degC, PC in bara, NORMBOIL in degC. We emit Tc in K, Pc in Pa,
Tb in K, omega dimensionless, Mw in g/mol.
"""

import csv
import json
from pathlib import Path

HERE = Path(__file__).parent
COMP = HERE / "data" / "COMP.csv"
OUT = HERE / "curated"
OUT.mkdir(exist_ok=True)

# Curated reservoir-fluid set (NeqSim NAME -> short display label).
SELECT = {
    "nitrogen": "N2", "CO2": "CO2", "H2S": "H2S",
    "methane": "C1", "ethane": "C2", "propane": "C3",
    "i-butane": "iC4", "n-butane": "nC4",
    "i-pentane": "iC5", "n-pentane": "nC5",
    "n-hexane": "nC6", "c-hexane": "cC6",
    "n-heptane": "nC7", "n-octane": "nC8", "n-nonane": "nC9",
    "nC10": "nC10", "nC11": "nC11", "nC12": "nC12",
    "benzene": "benzene", "toluene": "toluene", "ethylbenzene": "EBz",
    "m-Xylene": "mXyl", "p-Xylene": "pXyl", "o-Xylene": "oXyl",
    "water": "H2O",
}


def f(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


rows = list(csv.DictReader(open(COMP, encoding="utf-8-sig")))
by_name = {r["NAME"]: r for r in rows}

components = []
missing = []
for name, label in SELECT.items():
    r = by_name.get(name)
    if r is None:
        missing.append(name)
        continue
    tc_c, pc_bara, w = f(r["TC"]), f(r["PC"]), f(r["ACSFACT"])
    components.append({
        "name": name,
        "label": label,
        "formula": r.get("FORMULA", ""),
        "type": r.get("COMPTYPE", ""),
        "Mw": f(r["MOLARMASS"]),          # g/mol
        "Tc": round(tc_c + 273.15, 4),    # K
        "Pc": round(pc_bara * 1e5, 1),    # Pa
        "omega": w,                        # acentric factor
        "Tb": (round(f(r["NORMBOIL"]) + 273.15, 4) if f(r["NORMBOIL"]) is not None else None),
        "Vc": f(r["CRITVOL"]),            # critical volume (NeqSim units)
    })

components.sort(key=lambda c: c["Tc"])  # light hydrocarbons first
(OUT / "components.json").write_text(json.dumps(components, indent=2))

print(f"curated {len(components)} components -> {OUT/'components.json'}")
if missing:
    print("MISSING (name not found in COMP.csv):", missing)
print("\nname             label  Mw      Tc(K)    Pc(bar)  omega")
for c in components:
    print(f"  {c['name']:14s} {c['label']:6s} {c['Mw']:>6}  {c['Tc']:>8}  {c['Pc']/1e5:>6.2f}  {c['omega']}")
