"""Generate LBC-viscosity golden cases from NeqSim (oracle pinned to the LBC model).

NeqSim's *default* viscosity model is not LBC; we pin every phase to LBC so the
from-scratch TS LBC implementation can be validated to parity.
"""
import os, json, jdk4py
os.environ['JAVA_HOME'] = str(jdk4py.JAVA_HOME)
from neqsim.thermo import fluid, TPflash

FLUIDS = {
    'lean_gas': ('srk', {'nitrogen': 0.02, 'CO2': 0.01, 'methane': 0.9, 'ethane': 0.05, 'propane': 0.02}),
    'gas_condensate': ('pr', {'nitrogen': 0.03, 'CO2': 0.02, 'methane': 0.75, 'ethane': 0.07,
                              'propane': 0.04, 'n-butane': 0.02, 'n-pentane': 0.02,
                              'n-heptane': 0.02, 'nC10': 0.03}),
    'black_oil': ('pr', {'methane': 0.4, 'ethane': 0.08, 'propane': 0.06, 'n-butane': 0.05,
                         'n-pentane': 0.05, 'n-hexane': 0.06, 'n-heptane': 0.1, 'nC10': 0.2}),
    'c1nc5': ('pr', {'methane': 0.7, 'n-pentane': 0.3}),
}

# (T[K], P[bar]) — mix of two-phase and single-phase points
CONDS = {
    'lean_gas': [(300, 50), (250, 80), (350, 150)],
    'gas_condensate': [(300, 60), (260, 90), (400, 200)],
    'black_oil': [(330, 80), (300, 150), (370, 250)],
    'c1nc5': [(280, 30), (320, 60), (300, 100)],
}


def build(eos, comps):
    f = fluid(eos)
    for c, z in comps.items():
        f.addComponent(c, z)
    f.setMixingRule('classic')
    return f


cases = []
for name, (eos, comps) in FLUIDS.items():
    for (T, P) in CONDS[name]:
        f = build(eos, comps)
        f.setTemperature(float(T), 'K')
        f.setPressure(float(P), 'bara')
        TPflash(f)
        # pin every phase to LBC
        for i in range(f.getNumberOfPhases()):
            f.getPhase(i).getPhysicalProperties().setViscosityModel('LBC')
        f.initPhysicalProperties()
        phases = []
        for i in range(f.getNumberOfPhases()):
            ph = f.getPhase(i)
            x = [round(ph.getComponent(j).getx(), 10) for j in range(ph.getNumberOfComponents())]
            phases.append({
                'type': str(ph.getType()),
                'beta': round(ph.getBeta(), 10),
                'Z': round(ph.getZ(), 10),
                'density': round(ph.getDensity('kg/m3'), 8),
                'MW_gmol': round(ph.getMolarMass() * 1000.0, 8),
                'viscosity_cP': round(ph.getViscosity('cP'), 10),
                'x': x,
            })
        cases.append({
            'fluid': name, 'eos': eos, 'comps': comps,
            'compOrder': list(comps.keys()),
            'T': float(T), 'P_bar': float(P), 'nPhases': f.getNumberOfPhases(),
            'phases': phases,
        })
        gv = next((p['viscosity_cP'] for p in phases if p['type'] == 'GAS'), None)
        ov = next((p['viscosity_cP'] for p in phases if p['type'] == 'OIL'), None)
        print(f"{name:14s} {T:>4.0f}K {P:>5.0f}bar  nP={f.getNumberOfPhases()}  "
              f"gas={gv}  oil={ov}")

out = os.path.join(os.path.dirname(__file__), '..', 'curated', 'viscosity_golden.json')
with open(out, 'w') as fh:
    json.dump(cases, fh, indent=2)
print('\nwrote', os.path.abspath(out), '-', len(cases), 'cases')
