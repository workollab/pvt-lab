"""Black-oil (Bo/Rs/Bg) golden from NeqSim, using the SAME single-stage definition
as the engine: flash feed at (T,P), take a reservoir phase, flash it to 15 C / 1 atm,
and form ratios of NeqSim's volume-translated phase volumes (MW/density)."""
import os, json, jdk4py
os.environ['JAVA_HOME'] = str(jdk4py.JAVA_HOME)
from neqsim.thermo import fluid, TPflash

T_SC, P_SC = 288.15, 1.01325  # K, bara

FLUIDS = {
    'gas_condensate': ('pr', {'nitrogen': 0.03, 'CO2': 0.02, 'methane': 0.75, 'ethane': 0.07,
                              'propane': 0.04, 'n-butane': 0.02, 'n-pentane': 0.02,
                              'n-heptane': 0.02, 'nC10': 0.03}),
    'black_oil': ('pr', {'methane': 0.4, 'ethane': 0.08, 'propane': 0.06, 'n-butane': 0.05,
                         'n-pentane': 0.05, 'n-hexane': 0.06, 'n-heptane': 0.1, 'nC10': 0.2}),
    'c1nc5': ('pr', {'methane': 0.7, 'n-pentane': 0.3}),
}
CONDS = {'gas_condensate': [(360, 200), (340, 150)], 'black_oil': [(330, 80), (350, 200)],
         'c1nc5': [(300, 100)]}


def build(eos, comps):
    f = fluid(eos)
    for c, z in comps.items():
        f.addComponent(c, z)
    f.setMixingRule('classic')
    return f


def phase_comp(ph):
    return {str(ph.getComponent(i).getComponentName()): ph.getComponent(i).getx()
            for i in range(ph.getNumberOfComponents())}


def vmol(ph):  # volume-translated molar volume [m3/mol] = MW / density
    return ph.getMolarMass() / ph.getDensity('kg/m3')


def surface(eos, comp):
    """Flash a composition to standard; return (Voil, Vgas) per mole."""
    f = build(eos, comp)
    f.setTemperature(T_SC, 'K'); f.setPressure(P_SC, 'bara'); TPflash(f); f.initPhysicalProperties()
    Voil = Vgas = 0.0
    for i in range(f.getNumberOfPhases()):
        ph = f.getPhase(i); v = ph.getBeta() * vmol(ph)
        if str(ph.getType()) == 'OIL': Voil += v
        else: Vgas += v
    return Voil, Vgas


cases = []
for name, (eos, comps) in FLUIDS.items():
    for (T, P) in CONDS[name]:
        f = build(eos, comps)
        f.setTemperature(float(T), 'K'); f.setPressure(float(P), 'bara'); TPflash(f); f.initPhysicalProperties()
        rec = {'fluid': name, 'eos': eos, 'comps': comps, 'T': float(T), 'P_bar': float(P),
               'nPhases': f.getNumberOfPhases()}
        for i in range(f.getNumberOfPhases()):
            ph = f.getPhase(i); kind = 'oil' if str(ph.getType()) == 'OIL' else 'gas'
            Vres = vmol(ph)
            Voil, Vgas = surface(eos, phase_comp(ph))
            if kind == 'oil' and Voil > 0:
                rec['Bo'] = round(Vres / Voil, 8); rec['Rs'] = round(Vgas / Voil, 6)
            if kind == 'gas' and Vgas > 0:
                rec['Bg'] = round(Vres / Vgas, 10)
        cases.append(rec)
        print(f"{name:14s} {T:>4.0f}K {P:>5.0f}bar  nP={rec['nPhases']}  "
              f"Bo={rec.get('Bo')}  Rs={rec.get('Rs')}  Bg={rec.get('Bg')}")

out = os.path.join(os.path.dirname(__file__), '..', 'curated', 'blackoil_golden.json')
json.dump(cases, open(out, 'w'), indent=2)
print('\nwrote', os.path.abspath(out), '-', len(cases), 'cases')
