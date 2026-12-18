# LEO Magnetic Swarm Research Monographs

This monograph series provides the peer-reviewed astrodynamic, electromagnetic, aerothermal, and space-systems engineering foundations bridging the **v1 LEO Mag-Swarm Sandbox** (`debris1`) to a physically rigorous **v2 Active Debris Removal (ADR) Simulation Workbench**.

All numerical budgets, Δv tables, multipole scaling calculations, and orbital perturbation rates across the series were independently verified in Python using standard WGS-84/EGM96 Earth constants ($\mu_\oplus = 398{,}600.4418\text{ km}^3/\text{s}^2$, $R_\oplus = 6{,}378.137\text{ km}$, $J_2 = 1.08262668 \times 10^{-3}$) and heliocentric constants ($\mu_\odot = 1.3271244 \times 10^{11}\text{ km}^3/\text{s}^2$).

## Volumes

| Vol. | Monograph Title | Core Questions Addressed | Key Quantitative Result |
| :---: | :--- | :--- | :--- |
| **01** | [Orbital Geometry of Multi-Trajectory Debris Remediation](./01-orbital-geometry-and-hover-energetics.md) | Plane-change penalties, stationary LEO hover energetics, $J_2$ nodal precession, resonant phasing & drift orbits | Stationary hovering at $650\text{ km}$ burns **$29.05\text{ km/s}$ per hour**; $J_2$ drift transfers cut RAAN alignment from $2.62\text{ km/s}$ to **$108\text{ m/s}$** |
| **02** | [Apsidal Mechanics of Impulsive Braking and Hypervelocity Net Capture](./02-apsidal-braking-and-net-capture.md) | Why retrograde braking drops perigee instead of stopping debris, tether-net energy bounds, RemoveDEBRIS flight data, CW rendezvous | Just **$149\text{ m/s}$** ($1.98\%\ v_0$) retrograde at $650\text{ km}$ drops perigee to $120\text{ km}$ while raising perigee speed to $7.98\text{ km/s}$; nets require co-orbital $v_{\text{rel}} \sim 1\text{–}5\text{ m/s}$ |
| **03** | [Contactless Electromagnetic Manipulation of Metallic Space Debris](./03-contactless-electromagnetic-manipulation.md) | LEO material taxonomy, eddy-current induction in non-magnetic aluminum, $r^{-6}$ torque vs. $r^{-7}$ force scaling, geomagnetic torques, IBS/ET/Laser comparison | HTS coils ($10^5\text{ A}\cdot\text{m}^2$) detumble Al shells in **minutes–hours at $1.5\text{–}5\text{ m}$**, but hypervelocity flyby deflection is $\le 1.24\text{ mm/s}$ even at $10^6\text{ A}\cdot\text{m}^2$ |
| **04** | [End-of-Life Disposal Energetics — Atmospheric Demise vs. Solar Ejection](./04-end-of-life-disposal-energetics.md) | NASA-STD-8719.14 $10^{-4}$ casualty risk, material demise limits, stratospheric $\text{Al}_2\text{O}_3$ ozone impact, Earth escape vs. Solar impact $\Delta v$ | Direct Solar impact costs **$21.42\text{ km/s}$** ($99.89\%$ propellant)—**2.44× more $\Delta v$ than escaping the Solar System** ($8.77\text{ km/s}$) and **144× more than de-orbit** ($0.149\text{ km/s}$) |
| **05** | [Aerospace Systems Audit of Simulator v1 and the Version 2 Physics MVP](./05-v1-audit-and-v2-physics-mvp.md) | 14-domain professor-level gap analysis (Kessler SBM, 6-DOF tumble, SSA $P_c$, EDT, space law) and prioritized 6-module v2 Physics MVP | Concrete mathematical equations, state schemas, and test criteria for the **v2 ADR Simulation Workbench** |
| **06** | [Simulator v2 Assessment, Drop-Test Rig Engineering & Flight ADR Drone Roadmap](./06-v2-assessment-test-rig-and-drone-roadmap.md) | Post-v2 audit & limitations, v3 roadmap, 3.0 m vertical drop-test rig & air-bearing validation, flight ADR drone SWaP-C & TRL 1→6 path | **$50\text{–}100\text{ mT}$** gate damps **63–98%** Al spin in $173\text{ ms}$; **$100\text{ J}$** pulsed coil deflects **$99\text{ cm}$**; ESPA Hall tug saves **$5.5\times$** towing propellant |

## Reading Online
The full series—with rendered LaTeX equations, interactive chapter navigation, and direct links back to the 3D simulator—is published on GitHub Pages at **`monographs.html`**.
