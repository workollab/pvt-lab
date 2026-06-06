"""
Smoke-test the NeqSim parity oracle. Uses an in-venv JDK (jdk4py) so nothing is installed
system-wide. If this prints a sensible two-phase flash, the parity backbone is proven.
"""

import os

# Point jpype/NeqSim at the JDK bundled in the venv (no system Java needed).
import jdk4py

os.environ["JAVA_HOME"] = str(jdk4py.JAVA_HOME)

from neqsim.thermo import fluid, TPflash  # noqa: E402

# A simple binary that should be two-phase around these conditions.
f = fluid("srk")
f.addComponent("methane", 0.70)
f.addComponent("n-pentane", 0.30)
f.setTemperature(280.0, "K")
f.setPressure(30.0, "bara")
TPflash(f)
f.initThermoProperties()

print("NeqSim oracle OK")
print("  EOS:", f.getModelName())
print("  phases:", f.getNumberOfPhases())
for i in range(f.getNumberOfPhases()):
    ph = f.getPhase(i)
    print(
        f"  phase {i}: type={ph.getType()}  beta={ph.getBeta():.4f}  Z={ph.getZ():.5f}"
        f"  density={ph.getDensity('kg/m3'):.2f} kg/m3"
    )
