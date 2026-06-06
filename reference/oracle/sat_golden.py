import os, json
import jdk4py
os.environ["JAVA_HOME"] = str(jdk4py.JAVA_HOME)
from neqsim.thermo import fluid
try:
    from neqsim.thermo import bubp, dewp
    HAVE = True
except Exception as e:
    HAVE = False
    print("no bubp/dewp:", e)

def mk(eos, comps, T):
    f = fluid(eos)
    for c, z in comps.items():
        f.addComponent(c, z)
    f.setMixingRule("classic")
    f.setTemperature(T, "K")
    f.setPressure(10.0, "bara")
    return f

FLUIDS = {
    "C1_nC5_pr": ("pr", {"methane":0.7,"n-pentane":0.3}, [250,280,310,340,380]),
}
out=[]
for label,(eos,comps,Ts) in FLUIDS.items():
    for T in Ts:
        rec={"fluid":label,"eos":eos,"comps":comps,"T_K":T}
        for kind,fn in (("bubble",bubp),("dew",dewp)):
            try:
                f=mk(eos,comps,T); P=fn(f); rec[kind+"_bara"]=float(P)
            except Exception as e:
                rec[kind+"_bara"]=None
        out.append(rec); print(rec)
json.dump(out, open("../curated/sat_golden.json","w"), indent=2)
