"""Separator-test golden from NeqSim's SeparatorTest class (fixed stage ladder)."""
import os, json, jdk4py
os.environ['JAVA_HOME'] = str(jdk4py.JAVA_HOME)
from neqsim.thermo import fluid
import jpype

ST = jpype.JClass('neqsim.pvtsimulation.simulation.SeparatorTest')
JD = jpype.JArray(jpype.JDouble)

BLACK_OIL = ('pr', {'methane': 0.4, 'ethane': 0.08, 'propane': 0.06, 'n-butane': 0.05,
                    'n-pentane': 0.05, 'n-hexane': 0.06, 'n-heptane': 0.1, 'nC10': 0.2})

eos, comps = BLACK_OIL
T_res = 330.0
# stages: reservoir oil (above bubble, single phase) -> 15 bar/30C sep -> stock tank 15C/1atm
stages_T = [330.0, 303.15, 288.15]
stages_P = [150.0, 15.0, 1.01325]  # bara

f = fluid(eos)
for c, z in comps.items():
    f.addComponent(c, z)
f.setMixingRule('classic')

st = ST(f)
st.setSeparatorConditions(JD(stages_T), JD(stages_P))
st.runCalc()

gor = [float(x) for x in st.getGOR()]
bof = [float(x) for x in st.getBofactor()]
golden = {
    'fluid': 'black_oil', 'eos': eos, 'comps': comps, 'T': T_res,
    'stages_T': stages_T, 'stages_P_bar': stages_P,
    'GOR': [round(x, 5) for x in gor],
    'Bofactor': [round(x, 6) for x in bof],
    'totalGOR': round(sum(gor), 5),
    'Bo': round(bof[0], 6),
}
print('stages (T,P) ->  GOR        Bo')
for t, p, g, b in zip(stages_T, stages_P, gor, bof):
    print(f"  {t:6.2f}K {p:8.3f}bar   {g:9.3f}  {b:8.4f}")
print('total GOR (Rs):', golden['totalGOR'], ' Bo:', golden['Bo'])

out = os.path.join(os.path.dirname(__file__), '..', 'curated', 'separator_golden.json')
json.dump(golden, open(out, 'w'), indent=2)
print('wrote', os.path.abspath(out))
