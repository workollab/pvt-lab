"""Differential Liberation + Constant Volume Depletion goldens from NeqSim's own
pvtsimulation classes (DifferentialLiberation, ConstantVolumeDepletion)."""
import os, json, jdk4py
os.environ['JAVA_HOME'] = str(jdk4py.JAVA_HOME)
from neqsim.thermo import fluid
import jpype

DL = jpype.JClass('neqsim.pvtsimulation.simulation.DifferentialLiberation')
CVD = jpype.JClass('neqsim.pvtsimulation.simulation.ConstantVolumeDepletion')
JD = jpype.JArray(jpype.JDouble)

BLACK_OIL = ('pr', {'methane': 0.4, 'ethane': 0.08, 'propane': 0.06, 'n-butane': 0.05,
                    'n-pentane': 0.05, 'n-hexane': 0.06, 'n-heptane': 0.1, 'nC10': 0.2})
GAS_COND = ('pr', {'nitrogen': 0.03, 'CO2': 0.02, 'methane': 0.75, 'ethane': 0.07,
                   'propane': 0.04, 'n-butane': 0.02, 'n-pentane': 0.02,
                   'n-heptane': 0.02, 'nC10': 0.03})


def build(eos, comps):
    f = fluid(eos)
    for c, z in comps.items():
        f.addComponent(c, z)
    f.setMixingRule('classic')
    return f


def col(sim, m):
    return [float(x) for x in getattr(sim, m)()]


# ---- Differential Liberation (black oil, 330 K) ----
eos, comps = BLACK_OIL
T_dl = 330.0
f = build(eos, comps)
dl = DL(f); dl.setTemperature(T_dl)
P_dl = [200., 160., 130., 110., 90., 70., 50., 30., 15., 5.]
dl.setPressures(JD(P_dl)); dl.runCalc()
dl_golden = {
    'fluid': 'black_oil', 'eos': eos, 'comps': comps, 'T': T_dl,
    'satP_bar': round(float(dl.getSaturationPressure()), 5),
    'P_bar': P_dl,
    'Bo': [round(x, 6) for x in col(dl, 'getBo')],
    'Rs': [round(x, 5) for x in col(dl, 'getRs')],
    'Bg': [round(x, 8) for x in col(dl, 'getBg')],
    'Zgas': [round(x, 6) for x in col(dl, 'getZgas')],
    'oilDensity': [round(x, 4) for x in col(dl, 'getOilDensity')],
    'relativeVolume': [round(x, 6) for x in col(dl, 'getRelativeVolume')],
}
print('DL satP', dl_golden['satP_bar'])
for p, bo, rs, od in zip(P_dl, dl_golden['Bo'], dl_golden['Rs'], dl_golden['oilDensity']):
    print(f"  {p:>8.2f}  Bo={bo:7.4f}  Rs={rs:9.3f}  oilDens={od:8.2f}")

# ---- Constant Volume Depletion (gas condensate, 360 K) ----
eos, comps = GAS_COND
T_cvd = 360.0
f = build(eos, comps)
cvd = CVD(f); cvd.setTemperature(T_cvd)
P_cvd = [250., 220., 190., 160., 130., 100., 70., 40., 20.]
cvd.setPressures(JD(P_cvd)); cvd.runCalc()
cvd_golden = {
    'fluid': 'gas_condensate', 'eos': eos, 'comps': comps, 'T': T_cvd,
    'satP_bar': round(float(cvd.getSaturationPressure()), 5),
    'P_bar': P_cvd,
    'Zgas': [round(x, 6) for x in col(cvd, 'getZgas')],
    'liquidRelativeVolume': [round(x, 6) for x in col(cvd, 'getLiquidRelativeVolume')],
    'cummulativeMolePercDepleted': [round(x, 6) for x in col(cvd, 'getCummulativeMolePercDepleted')],
    'relativeVolume': [round(x, 6) for x in col(cvd, 'getRelativeVolume')],
}
print('CVD satP', cvd_golden['satP_bar'])
for p, z, lrv, cum in zip(P_cvd, cvd_golden['Zgas'], cvd_golden['liquidRelativeVolume'],
                          cvd_golden['cummulativeMolePercDepleted']):
    print(f"  {p:>7.1f}  Zgas={z:7.4f}  liqRelVol%={lrv:6.3f}  cumDepl%={cum:6.3f}")

out = os.path.join(os.path.dirname(__file__), '..', 'curated', 'depletion_golden.json')
json.dump({'dl': dl_golden, 'cvd': cvd_golden}, open(out, 'w'), indent=2)
print('\nwrote', os.path.abspath(out))
