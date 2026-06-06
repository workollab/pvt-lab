# PVT Lab — Math Specification

The cubic-EOS PVT mathematics we're rebuilding in TypeScript, faithful to Equinor's
[`neqsim`](https://github.com/equinor/neqsim) (Apache-2.0). Constants below were read directly
from NeqSim source (cited) so the TS engine matches it numerically. The flash and phase-envelope
algorithms are standard Michelsen methods, enforced by the parity tests in `engine/test`.

Units (NeqSim internal): **R = 8.3144621 J/mol·K**, T in **K**, P in **Pa**, Tc in K, Pc in Pa.
(COMP.csv stores Tc in °C and Pc in bara; our `components.json` already converts to K and Pa.)

## 1. Cubic EOS

Pressure form (both SRK and PR):

```
P = R·T/(V − b) − a(T) / [ (V + δ₁·b)(V + δ₂·b) ]
```

Per component i: `aᵢ = Ωa · R²·Tcᵢ²/Pcᵢ`, `bᵢ = Ωb · R·Tcᵢ/Pcᵢ`, `aᵢ(T) = aᵢ·αᵢ(T)`, with
`αᵢ(T) = [1 + mᵢ(1 − √(T/Tcᵢ))]²`.

| EOS | Ωa | Ωb | δ₁ | δ₂ | m(ω) | source |
|-----|----|----|----|----|------|--------|
| **SRK** | 1/(9(2^⅓−1)) = 0.42748 | (2^⅓−1)/3 = 0.08664 | 1 | 0 | 0.48 + 1.574ω − 0.176ω² | `ComponentSrk.java`, `AttractiveTermSrk.java` |
| **PR**  | 0.45724333333 | 0.077803333 | 1+√2 | 1−√2 | 0.37464 + 1.54226ω − 0.26992ω² | `ComponentPR.java`, `AttractiveTermPr.java` |

(NeqSim uses standard PR76 `m` — `AttractiveTermPr`, not the PR78 variant. Volume translation
exists in NeqSim — Peneloux/volcor classes — but is **off** for plain SRK/PR; out of scope for v1.)

## 2. Mixing rule (classic van der Waals)

```
a(T) = ΣᵢΣⱼ xᵢ xⱼ aᵢⱼ,   aᵢⱼ = √(aᵢ(T)·aⱼ(T))·(1 − kᵢⱼ)
b    = Σᵢ xᵢ bᵢ
```

kᵢⱼ from NeqSim's `INTER.csv` (`KIJSRK` for SRK, `KIJPR` for PR; curated to `kij.json`). Default 0
for missing pairs. (NeqSim has small fitted nonzero HC–HC kᵢⱼ — included, they matter for parity.
Temperature-dependent and Huron-Vidal terms are ignored for v1.)

## 3. Z-factor (Cardano)

With `A = a·P/(R·T)²`, `B = b·P/(R·T)`, the EOS becomes a cubic in Z:

```
Z³ + c₂ Z² + c₁ Z + c₀ = 0,  where (general δ₁,δ₂):
  c₂ = (δ₁+δ₂−1)B − 1
  c₁ = A + δ₁δ₂B² − (δ₁+δ₂)(B²+B)
  c₀ = −[ A·B + δ₁δ₂B²(B+1) ]
```

- SRK (δ₁=1, δ₂=0): `Z³ − Z² + (A−B−B²)Z − A·B = 0`
- PR (δ₁=1+√2, δ₂=1−√2): `Z³ − (1−B)Z² + (A−2B−3B²)Z − (A·B−B²−B³) = 0`

Solve with **Cardano** (matches NeqSim's `PhaseEos.solveCubic`). Pick the **liquid root** (smallest
Z > B) or **vapor root** (largest Z) per phase; when both real, choose the root with lower molar
Gibbs energy (= lower fugacity), matching NeqSim's min-Gibbs root selection.

## 4. Fugacity coefficient

Generalized cubic form (equivalent to NeqSim's `lnφᵢ = dF/dNᵢ − ln Z` residual-Helmholtz code):

```
ln φᵢ = (bᵢ/b)(Z − 1) − ln(Z − B)
        − A / [ B(δ₁ − δ₂) ] · ( 2·Σⱼ xⱼ aᵢⱼ / a − bᵢ/b ) · ln( (Z + δ₁B) / (Z + δ₂B) )
```

For SRK (δ₁−δ₂=1): the bracket prefactor is `A/B`. For PR (δ₁−δ₂=2√2): `A/(2√2·B)`.

## 5. Two-phase isothermal flash (TP flash)

Given feed z, T, P → vapor fraction β, phase comps x (liquid), y (vapor).

1. **Wilson K-init:** `Kᵢ = (Pcᵢ/P)·exp[5.373(1+ωᵢ)(1 − Tcᵢ/T)]`.
2. **Rachford-Rice** for β (NeqSim `RachfordRice.java`): solve `Σᵢ zᵢ(Kᵢ−1)/(1+β(Kᵢ−1)) = 0` on
   the bracket `[1/(1−Kmax), 1/(1−Kmin)]`, then `xᵢ = zᵢ/(1+β(Kᵢ−1))`, `yᵢ = Kᵢ xᵢ`.
3. **Successive substitution:** update `Kᵢ = φᵢᴸ(x)/φᵢⱽ(y)` from the EOS; repeat 2–3 to convergence
   (‖Δln K‖ small). Accelerate (e.g. dominant-eigenvalue / GDEM) as NeqSim does.
4. **Phase stability (Michelsen TPD):** tangent-plane test to decide single- vs two-phase and to
   seed trial phases; if stable single phase, report it.

## 6. Phase envelope & critical point

- **Envelope:** trace the saturation locus (β=0 dew, β=1 bubble) in P–T via Michelsen continuation
  — march along the curve adjusting (T,P) with K-values as variables, stepping in arclength so the
  nose/critical region is captured (NeqSim `flashops/saturationops/`).
- **Critical point:** NeqSim `CriticalPointFlash.java`; report Tc, Pc of the mixture (where the
  bubble and dew branches meet).

## 7. Parity contract (engine vs. NeqSim oracle)

Per golden case (`reference/oracle` → `engine/test/golden/`), TS engine vs NeqSim, same EOS + kij:

1. Single-phase Z within **1e-4** (relative).
2. Flash: vapor fraction β within **1e-3**; phase compositions xᵢ, yᵢ within **1e-3**.
3. Phase envelope: saturation P at given T within **~1%** (continuation/step differences).
4. Critical point Tc, Pc within **~1%**.

Tolerances are calibrated after first oracle run; the headline number is the worst-case flash
deviation across the golden fluids.
