"""
Generate golden parity outputs from the NeqSim oracle: two-phase flashes (the core EOS + mixing
+ fugacity + Rachford-Rice + successive-substitution path) plus single-phase Z, across several
reservoir fluids and both SRK & PR. Critical point attempted per fluid (best-effort).

Output: pvt-lab/engine/test/golden/flash.json  (+ a copy under reference/curated/)
"""

import json
import os
from pathlib import Path

import jdk4py

os.environ["JAVA_HOME"] = str(jdk4py.JAVA_HOME)

from neqsim.thermo import fluid, TPflash  # noqa: E402

HERE = Path(__file__).parent
GOLDEN = HERE.parent.parent / "engine" / "test" / "golden"
GOLDEN.mkdir(parents=True, exist_ok=True)

# (label, eos, composition) — compositions are normalized by NeqSim.
FLUIDS = [
    ("C1_nC5", "srk", {"methane": 0.70, "n-pentane": 0.30}),
    ("C1_nC5", "pr", {"methane": 0.70, "n-pentane": 0.30}),
    ("lean_gas", "srk",
     {"nitrogen": 0.02, "CO2": 0.01, "methane": 0.90, "ethane": 0.05, "propane": 0.02}),
    ("gas_condensate", "pr",
     {"nitrogen": 0.03, "CO2": 0.02, "methane": 0.75, "ethane": 0.07, "propane": 0.04,
      "n-butane": 0.02, "n-pentane": 0.02, "n-heptane": 0.02, "nC10": 0.03}),
    ("rich_oil", "pr",
     {"methane": 0.40, "ethane": 0.08, "propane": 0.06, "n-butane": 0.05, "n-pentane": 0.05,
      "n-hexane": 0.06, "n-heptane": 0.10, "nC10": 0.20}),
]

# (T in K, P in bara) per fluid label — mix of two-phase and single-phase conditions.
CONDS = {
    "C1_nC5": [(280.0, 30.0), (310.0, 50.0), (350.0, 100.0)],
    "lean_gas": [(200.0, 50.0), (180.0, 60.0), (300.0, 80.0)],
    "gas_condensate": [(250.0, 80.0), (300.0, 120.0), (220.0, 40.0)],
    "rich_oil": [(330.0, 60.0), (300.0, 100.0), (380.0, 150.0)],
}


def make(eos, comps):
    f = fluid(eos)
    for c, z in comps.items():
        f.addComponent(c, z)
    f.setMixingRule("classic")  # classic van der Waals kij mixing
    return f


def run():
    cases = []
    for label, eos, comps in FLUIDS:
        order = list(comps.keys())
        for (T, P) in CONDS[label]:
            f = make(eos, comps)
            f.setTemperature(T, "K")
            f.setPressure(P, "bara")
            TPflash(f)
            f.initThermoProperties()
            nph = f.getNumberOfPhases()
            phases = []
            for i in range(nph):
                ph = f.getPhase(i)
                x = {c: ph.getComponent(c).getx() for c in order}
                phases.append({
                    "type": str(ph.getType()),
                    "beta": ph.getBeta(),
                    "Z": ph.getZ(),
                    "density_kgm3": ph.getDensity("kg/m3"),
                    "x": x,
                })
            cases.append({
                "fluid": label, "eos": eos, "comps": comps,
                "order": order, "T_K": T, "P_bara": P,
                "nPhases": nph, "phases": phases,
            })
            tag = f"{label}/{eos} {T}K {P}bar"
            print(f"  {tag:34s} -> {nph} phase(s)" +
                  (f"  beta_gas={phases[0]['beta']:.4f}" if nph == 2 else ""))
    (GOLDEN / "flash.json").write_text(json.dumps(cases, indent=2))
    (HERE.parent / "curated" / "flash_golden.json").write_text(json.dumps(cases, indent=2))
    print(f"\nwrote {len(cases)} flash cases -> {GOLDEN/'flash.json'}")


if __name__ == "__main__":
    run()
