# Monograph 05: Aerospace Systems Audit of Simulator v1 and the Version 2 Physics MVP

**Subtitle:** A Professor-Level Gap Analysis Across 14 Space-Systems Disciplines, Prioritized Feasibility Matrix, and Concrete Software-Physics Architecture for `debris1` v2

**Series:** LEO Magnetic Swarm Research Monographs — Vol. 05 (Capstone)  
**Project:** `CorelliaLab/debris1` (Architecture Blueprint for Simulation v2)  
**Scope:** Synthesis of Simulator v1 (`src/sim/physics.ts`) and Monographs 01–04

---

## Abstract

Having evaluated the four core physical questions raised by our first-iteration LEO Magnetic Debris Capture simulator in Monographs 01–04, we now step back and conduct a comprehensive, professor-level aerospace systems audit of the entire problem domain. First, we map every simplifying assumption embedded in `debris1` v1 against real astrodynamics, space-environment physics, spacecraft engineering, space situational awareness (SSA), fragmentation mechanics, and international space governance—identifying **14 distinct disciplinary gaps** spanning orbital perturbations ($J_2$, thermospheric variability, solar radiation pressure), conservation laws (Newton's third law recoil, Tsiolkovsky mass depletion, 6-DOF Euler rigid-body tumble), subsystem constraints (cryogenic HTS power/thermal sizing, geomagnetic torques), environmental risks (NASA Standard Breakup Model Kessler cascading, stratospheric $\text{Al}_2\text{O}_3$ ozone depletion), and space law (Outer Space Treaty Article VIII, dual-use governance). Second, rather than allowing scope creep to paralyze implementation, we apply a rigorous **Physics Impact × Educational Value × Real-Time Browser Feasibility** prioritization rubric to distill a crisp **6-Module Version 2 Physics MVP**. Each MVP module is specified with exact governing equations, TypeScript state schemas, validation test cases, and explicit out-of-scope boundaries for v3+.

---

## 1. Critical Audit of `debris1` v1: What Worked vs. What Was Idealized

Before enumerating missing physics, a rigorous engineering audit begins by crediting what v1 already achieved cleanly:

1. **Exact Two-Body Newtonian RK4 Integration (`src/sim/physics.ts`):** Debris particles genuinely obey $\ddot{\mathbf{r}} = -\mu \mathbf{r}/|\mathbf{r}|^3$, exhibiting authentic Keplerian ellipses, apsidal shifts under retrograde/prograde kicks, and true hyperbolic escape when $\varepsilon = \frac{1}{2}v^2 - \mu/r > 0$.
2. **Exact 3D Line-of-Nodes Intersection Solver (`src/sim/orbitalMath.ts`):** Analytically computes mutual plane intersections $\hat{\mathbf{u}} = \pm(\hat{\mathbf{h}}_\alpha \times \hat{\mathbf{h}}_\beta)/\|\hat{\mathbf{h}}_\alpha \times \hat{\mathbf{h}}_\beta\|$ and evaluates radial matching across arbitrary Keplerian elements.
3. **Intuitive Parameter Exploration & Visual Legibility:** Interactive 3D visualization of single fragments vs. clouds, osculating orbit deformation, MKV-L inspired thruster drones, magnetic sorting (`Ferrous / Magnetic %`), and clear visual hooks for net breach and re-entry risk.

However, cross-examining v1 through the lens of Monographs 01–04 and broader aerospace systems engineering exposes **structural idealizations** that distort real-world trade-offs:

| v1 Implementation Artifact | Where It Lives in v1 | Why It Diverges from Real LEO Physics |
| :--- | :--- | :--- |
| **Stationary "Parked" Drone Ring** | `physics.ts` (`computeSwarmTarget`) | Ignores local gravity ($8.07\text{ m/s}^2$); stationary hovering in LEO consumes $29.1\text{ km/s}$ of $\Delta v$ per hour (Monograph 01). |
| **Pure Two-Body Gravity (No $J_2$)** | `physics.ts` (`computeAccel`) | Misses secular nodal precession ($\dot{\Omega} \sim -0.5^\circ$ to $-6.5^\circ/\text{day}$), which both moves shared nodes and enables fuel-cheap drift transfers (Monograph 01). |
| **Synthetic Net-Braking Clamp** | `physics.ts` (`applyAxialMagneticPulse`) | Artificially prevents retrograde pulses from collapsing perigee into the atmosphere and uses a synthetic `brakingProgress` scalar with an overly generous $180\text{ m/s}$ safe net speed (Monograph 02). |
| **Heuristic Wide-Aperture Magnetic Pinch** | `physics.ts` (`applyMagneticRingInteraction`) | Treats magnetic repulsion as strong across $\sim 200\text{ km}$ scaled apertures during hypervelocity passes, masking the brutal $r^{-6}$ / $r^{-7}$ multipole scaling and millisecond transit times (Monograph 03). |
| **One-Way Force (No Newton's 3rd Law)** | `physics.ts` (`applyAxialMagneticPulse`) | Accelerating debris toward escape or braking it imparts zero counter-impulse onto the drone swarm, hiding momentum conservation and mass-ratio penalties (Monographs 03 & 04). |
| **Cosmetic Particle Spin (3-DOF Point Mass)** | `physics.ts` (`p.spinAngle += ...`) | Omits coupled 6-DOF rigid-body dynamics ($\mathbf{I}\dot{\boldsymbol{\omega}} + \boldsymbol{\omega}\times\mathbf{I}\boldsymbol{\omega} = \boldsymbol{\tau}$), hiding the single highest-value real-world use of HTS eddy-current rings: contactless detumbling! |
| **Single-Diameter Burn-Up Cutoff ($18\text{ cm}$)** | `constants.ts` (`SAFE_BURNUP_DIAMETER_CM`) | Ignores material melting points (Ti-6Al-4V survives at $4\text{ cm}$!), ballistic coefficient, NASA-STD-8719.14 casualty area ($E_c < 10^{-4}$), and stratospheric alumina pollution (Monograph 04). |
| **Single-Impulse Visual Solar Escape** | `physics.ts` (`disposalMode === 'solar'`) | Visualizes Earth escape ($C_3 > 0$, $3.12\text{ km/s}$) as heading straight to the Sun without distinguishing the $21.42\text{ km/s}$ direct Solar impact barrier (Monograph 04). |

---

## 2. The Comprehensive 14-Domain Professor-Level Gap Analysis

Stepping back as a senior review panel spanning orbital mechanics, space robotics, propulsion, space environment, and space policy, what *else*—beyond the four points covered in Monographs 01–04—is missing from our understanding and simulation? Below is the complete 14-domain taxonomy.

### Category A: Orbital Environment & Perturbation Physics

#### Gap 1 — Geopotential Harmonics ($J_2, J_3, J_4$) & Differential Cloud Dispersion
Real LEO debris clouds do not remain cohesive spherical puffs. Within days of a breakup, Keplerian period shear spreads fragments into a closed elliptical ring (the classic **Gabbard diagram** dispersion), and within weeks to months, differential $J_2$ precession across slightly different inclinations and semi-major axes smears the ring into a full **toroidal shell** surrounding Earth whose only persistent geometric concentration is the original breakup altitude "pinch point" (Barrows, Swinerd, & Crowther, 1996; Frey & Colombo, 2021).

#### Gap 2 — Variable Thermospheric Drag & Solar Cycle Coupling ($F_{10.7}, A_p$)
Atmospheric drag does not abruptly switch on at $120\text{ km}$—it acts continuously across $200\text{–}800\text{ km}$ LEO! Moreover, upper-thermosphere density at $500\text{ km}$ fluctuates by **more than an order of magnitude** between solar minimum ($F_{10.7} \approx 70\text{ sfu}$) and solar maximum ($F_{10.7} \approx 220\text{ sfu}$) as modeled in **NRLMSISE-00** and **JB2008**. Drag deceleration also scales directly with the **area-to-mass ratio** ($A/m$): hollow Kapton/MLI foil scraps ($A/m \sim 10\text{ m}^2/\text{kg}$) decay naturally in months, whereas dense intact rocket bodies ($A/m \sim 0.01\text{ m}^2/\text{kg}$) persist for **centuries** at $800\text{–}1000\text{ km}$—violating the FCC 5-year rule by two orders of magnitude.

#### Gap 3 — Solar Radiation Pressure (SRP) & High-$A/m$ Eccentricity Pumping
For lightweight fragments with large surface area (solar-panel shards, MLI blankets), photon momentum flux ($P_\odot = 4.56 \times 10^{-6}\text{ N/m}^2$ at $1\text{ AU}$) produces accelerations comparable to drag above $700\text{ km}$, exciting long-period eccentricity oscillations that periodically push perigee down into the denser atmosphere.

---

### Category B: Spacecraft Mechanics, Propulsion & Electromagnetics

#### Gap 4 — Newton's Third Law Recoil & Tsiolkovsky Propellant Mass Accounting
Every contactless push, magnetic pulse, or net capture transfers equal and opposite momentum ($\Delta\mathbf{p}_{\text{swarm}} = -\Delta\mathbf{p}_{\text{debris}}$) back to the servicer! Without modeling spacecraft dry mass $m_{\text{dry}}$, propellant mass $m_p(t)$, exhaust velocity $v_e = g_0 I_{\text{sp}}$, and reaction-impulse recoil, a simulator cannot distinguish physically viable missions from perpetual-motion machines.

#### Gap 5 — 6-DOF Rigid-Body Attitude Dynamics & Non-Cooperative Tumble
Major intact LEO targets—the exact objects NASA's LEGEND model identifies as highest priority (Liou & Johnson, 2006)—rotate unpredictably (e.g., Envisat at $\sim 3.5^\circ/\text{s}$, spent Zenit-2/SL-16 stages up to $10\text{–}30^\circ/\text{s}$) due to residual fuel venting, eddy-current/geomagnetic coupling, and solar radiation torques. Integrating Euler's rigid-body dynamics:

$$\mathbf{I}\dot{\boldsymbol{\omega}} + \boldsymbol{\omega} \times (\mathbf{I}\boldsymbol{\omega}) = \boldsymbol{\tau}_{\text{eddy}} + \boldsymbol{\tau}_{\text{gg}} + \boldsymbol{\tau}_{\text{contact}}$$

is indispensable for modeling pre-capture detumbling (Ortiz Gómez & Walker, 2017) and tethered capture stability (Botta et al., 2017).

#### Gap 6 — Power, Cryogenics, Thermal Rejection & Inter-Drone Magnetic Coupling
High-moment superconducting coils ($m = 10^5\text{ A}\cdot\text{m}^2$) are not weightless rings: they demand $77\text{ K}$ closed-cycle Stirling cryocoolers ($300\text{–}1{,}000\text{ W}$ electrical power), solar arrays (which increase drag and collision cross-section!), radiator panels, quench protection, and active management of the $\sim 3\text{ N}\cdot\text{m}$ geomagnetic torque and tens of newtons of inter-drone dipole forces derived in Monograph 03.

#### Gap 7 — Propellantless Electrodynamic Tethers (EDT) for Momentum Replenishment
In LEO's magnetized ionospheric plasma ($B_\oplus \approx 30\text{ }\mu\text{T}$, $n_e \sim 10^{11}\text{ m}^{-3}$), a bare conducting tether of length $L = 1\text{–}5\text{ km}$ carrying current $I$ exchanges momentum directly with Earth's magnetic field via $\mathbf{F}_{\text{EDT}} = I \mathbf{L} \times \mathbf{B}_\oplus$ (Sanmartín et al.). In passive mode, an EDT de-orbits a captured stage with **zero propellant**; in solar-powered thrust mode, it re-boosts an ADR servicer to its next target altitude! This is one of the most compelling propellant-free complements to our magnetic swarm concept.

---

### Category C: Guidance, Navigation, Sensing & Risk

#### Gap 8 — Space Situational Awareness (SSA), Orbit Uncertainty & Conjunction Probability ($P_c$)
Real orbital debris does not come with exact floating-point coordinates! Ground radar catalogues (U.S. Space Surveillance Network / Space Fence) reliably track objects $\ge 10\text{ cm}$ (improving toward $\sim 5\text{ cm}$), with propagated position uncertainty covariances $\mathbf{P}$ spanning tens to hundreds of meters in along-track error. Proximity operations therefore require:
1. Computing bivariate Gaussian **Probability of Collision** $P_c$ over the combined hard-body radius $R_{\text{HBR}}$ (Alfriend et al., 1999; Alfano, 2008).
2. Transitioning from ground Two-Line Elements (TLEs) to **on-board vision/LiDAR relative pose estimation** (validated on RemoveDEBRIS and ELSA-d) while accounting for **Earth-shadow eclipses** (~35% of every LEO orbit is in pitch darkness!).

#### Gap 9 — Catastrophic Fragmentation & Kessler Cascading (NASA Standard Breakup Model)
The foundational epidemiological law of LEO debris (**Kessler & Cour-Palais, 1978**; **Liou & Johnson, *Science*, 2006**) establishes two critical realities absent from v1:
1. **Target Prioritization Paradox:** Because small fragments ($1\text{–}10\text{ cm}$) are vastly numerous ($>500{,}000$ estimated) and widely scattered, chasing small debris clouds individually cannot stop Kessler cascading. NASA's LEGEND simulations proved that stabilizing LEO requires removing **5–10 massive intact derelicts per year** (rocket bodies and large defunct payloads in congested $750\text{–}1{,}000\text{ km}$ near-polar shells) *before* they collide and spawn thousands of new untrackable fragments!
2. **"Do No Harm" Breakup Risk:** Under the **NASA Standard Breakup Model (SBM; Johnson et al., 2001)**, an impact exceeds the catastrophic fragmentation threshold when the impactor-to-target kinetic energy ratio satisfies:
   $$\frac{E_p}{M_t} = \frac{\frac{1}{2} m_p v_{\text{rel}}^2}{M_t} \ge 40\text{ J/g} = 40\text{ kJ/kg}$$
   Generating cumulative fragments of characteristic length $\ge L_c$ (in meters):
   $$N(L_c) = 0.1 \left(M_t + m_p\right)^{0.75} L_c^{-1.71}$$
   A single high-speed accidental collision between a $50\text{ kg}$ ADR drone and a $500\text{ kg}$ target at $2\text{ km/s}$ ($E_p / M_t = 200\text{ J/g} > 40\text{ J/g}$) catastrophically shatters both spacecraft into **$>5{,}000$ lethal fragments $>1\text{ cm}$**! An ADR simulator *must* enforce safe encounter corridors and penalize accidental fragmentation.

#### Gap 10 — Multi-Target Fleet Logistics & Cost-Per-Kilogram Economics
Real ADR architectures must close an economic loop: launch vehicle cost per servicer ($\sim \$2{,}000\text{–}\$5{,}000/\text{kg}$ to LEO), number of targets removed per servicer (using disposable de-orbit kits vs. reusable Ion Beam Shepherds vs. multi-target $J_2$ drift tours; Bang & Ahn, 2019), and mission timeline constraints (1–5 year operational life).

---

### Category D: Material Science, Environmental Impact & Space Governance

#### Gap 11 — Material-Coupled Hybrid Actuator Selection (Size-Regime Architecture)
No single capture or contactless mechanism works across all debris sizes and materials:
- **Sub-10 cm untracked/small fragments:** Only **pulsed laser ablation** (Phipps et al., 2012) scales economically without risking servicer destruction.
- **10 cm – 5 m intact tumbling metallic stages:** **Co-orbital HTS eddy-current detumbling** (Ortiz Gómez & Walker, 2017; Pham et al., 2021) followed by **tethered net capture** (RemoveDEBRIS), **robotic capture** (ClearSpace-1), or **Ion Beam Shepherding** (Bombardelli & Peláez, 2011).

#### Gap 12 — Re-Entry Casualty Area ($D_A$) & Controlled SPOUA Footprint Targeting
High-mass metallic targets cannot be de-orbited at arbitrary longitudes—they require precision apogee burn timing so surviving refractory parts (titanium tanks, steel valves) land inside the **South Pacific Ocean Uninhabited Area (SPOUA)** rather than populated continents.

#### Gap 13 — Upper-Atmosphere Alumina ($\text{Al}_2\text{O}_3$) & In-Space Circularity Trade
Burning aluminum satellites cleanly in the mesosphere eliminates ground casualty risk while injecting catalytic alumina nanoparticles into the stratosphere (Ferreira et al., 2024). Modeling alumina mass burned vs. mass captured/recycled highlights the strategic case for **in-orbit salvage depots**.

#### Gap 14 — International Space Law, Liability & Dual-Use Governance
Under **Article VIII of the 1967 Outer Space Treaty** and the **1972 Liability Convention**, a defunct rocket stage remains the sovereign property and ongoing jurisdiction of its State of Registry indefinitely. Unauthorized touchless or physical remediation—especially by an agile, MKV-L derived thruster swarm with inherent anti-satellite (ASAT) dual-use capabilities—triggers acute legal, diplomatic, and collision-liability obstacles unless executed under bilateral consent and transparent SSA telemetry sharing.

---

### Cross-Series Integration with Companion Monograph Series (`monographs/` Vols. I–IV)

This repository also hosts a companion 4-volume survey series ([`monographs/README.md`](../../monographs/README.md)) covering late-2026 LEO debris statistics, COTS host platforms, paradigm-shifting breakthroughs, and the commercial/sovereign ADR industry landscape. Synthesizing both series eliminates duplicated research and reveals four concrete hardware/physics hooks worth exposing in Simulator v2+:

- **Realistic Bus SWaP-C Parameters (Companion Vol. II):** Parameterize v2 drone dry mass, power, and $I_{\text{sp}}$ directly from flight-proven buses (e.g., ESPA-class *Apex Aries* / agile RPO *Impulse Mira* / *Starfish Otter* for HTS/net servicers, and *K2 Space Mega* for pulsed 355 nm UV laser sweepers) plus realistic **3-craft ReBCO HTS coil cages** with $2.1\text{ kg}$ cryocoolers.
- **Just-in-Time Collision Avoidance (JCA) Gas-Puff / Ice-Curtain Mode (Companion Vols. I–II):** An agile RPO patrol dispersing a localized $20\text{ kg}$ $\text{Xe}/\text{CO}_2$-mist cloud ahead of an imminent conjunction can nudge an 8-tonne derelict by $3\text{–}7\text{ km}$ within 12–24 hours—a strong v2.1/v3 scenario candidate.
- **ReDSHIFT $J_2$–SRP Resonant Deorbit Highways & Bare EDT Kits (Companion Vols. I & III):** Deploying compact **E.T.PACK-F** bare electrodynamic tether kits below $1{,}000\text{ km}$ or exploiting natural $J_2$–SRP chaos resonances near $i \approx 40^\circ$ and $80^\circ$ ($\Delta v \le 100\text{ m/s}$ up to $3{,}000\text{ km}$) reinforces our Gap 3 & Gap 7 conclusions.
- **Closed-Loop Orbital Metallurgy / Solid-Metal Electric Propulsion (Companion Vol. III):** Smelting harvested aluminum debris into thruster propellant (*CisLunar / Magdrive / Neumann / DEXTER*) offers the only physically credible long-term path to breaking **both** the Tsiolkovsky plane-change wall (Monograph 01) and the stratospheric $\text{Al}_2\text{O}_3$ ozone externality (Monograph 04).

---

## 3. Prioritizing the Version 2 Physics MVP

Attempting to implement all 14 domains in full research-grade fidelity inside a real-time browser Three.js simulator would overwhelm both the user interface and frame budget. As systems engineers, we score every candidate upgrade across three criteria (**1–5 scale**):
- **Physics Honesty (P):** Eliminates a fundamental physical misconception from v1.
- **Interactive Insight (I):** Visibly teaches real aerospace engineering when the user drags a slider or toggles a mode.
- **Real-Time Browser Feasibility (F):** Runs cleanly at 60 FPS in TypeScript/WebGL without external servers.

| Candidate v2 Capability | Gap(s) Addressed | P | I | F | Total (/15) | v2 Verdict |
| :--- | :--- | :-: | :-: | :-: | :-: | :--- |
| **M1. Free-Falling Swarm Orbits + $J_2$ Precession + Propellant Mass Budget** | Mon. 01, Gaps 1, 4 | 5 | 5 | 5 | **15** | **INCLUDE IN v2 MVP** |
| **M2. True Multipole EM Physics ($r^{-6}$ Detumble / $r^{-7}$ Force) + Actuator Switcher (HTS / IBS / Laser)** | Mon. 03, Gaps 6, 11 | 5 | 5 | 5 | **15** | **INCLUDE IN v2 MVP** |
| **M3. True 6-DOF Rigid-Body Tumble & Eddy-Current Detumbling Dynamics** | Mon. 03, Gap 5 | 5 | 5 | 5 | **15** | **INCLUDE IN v2 MVP** |
| **M4. Material-Aware Aerothermal Demise, NASA $E_c < 10^{-4}$, SPOUA Target & $\text{Al}_2\text{O}_3$ Counter** | Mon. 04, Gaps 12, 13 | 5 | 5 | 5 | **15** | **INCLUDE IN v2 MVP** |
| **M5. Honest Co-Orbital Net Capture, Newton's 3rd Law Recoil & Catastrophic Breakup Risk** | Mon. 02, Gaps 4, 9 | 5 | 5 | 4 | **14** | **INCLUDE IN v2 MVP** |
| **M6. Real-Time Astrodynamics Telemetry Charts & Mission Compliance Scorecard** | All | 4 | 5 | 5 | **14** | **INCLUDE IN v2 MVP** |
| **M7. Basic Thermospheric Drag Above 120 km ($A/m$ & Solar Activity Slider)** | Gap 2 | 4 | 4 | 5 | **13** | **Stretch Goal (v2.1)** |
| **M8. Optical/LiDAR Eclipse Lighting & SSA Covariance Ellipsoid Overlay** | Gap 8 | 4 | 4 | 4 | **12** | **Defer to v3** |
| **M9. Electrodynamic Tether (EDT) Propellantless Re-Boost Mode** | Gap 7 | 4 | 4 | 4 | **12** | **Defer to v3** |
| **M10. Full Combinatorial Multi-Target TD-VRPP Optimizer (GTOC9-style)** | Gap 10 | 3 | 3 | 2 | **8** | **Defer to v3** |
| **M11. Full 3D FEM Maxwell Solver / Full NRLMSISE-00 / GCM Ozone Chemistry** | Gaps 2, 6, 13 | 5 | 2 | 1 | **8** | **Out of Scope (Offline HPC)** |

---

## 4. Detailed Architecture Specification for the `debris1` v2 Physics MVP

Below is the actionable engineering blueprint for upgrading `debris1` from v1 (conceptual toy) into **v2 (high-fidelity interactive orbital engineering laboratory)** across the 6 selected MVP modules.

### Module 1 — Free-Falling Orbital Swarm, $J_2$ Oblateness, and Tsiolkovsky Fuel Accounting
- **Physics Upgrade:**
  - Integrate **both** debris and the drone swarm center-of-mass under identical RK4 Newtonian + $J_2$ acceleration:
    $$\mathbf{a}_{\text{total}} = -\frac{\mu}{r^3}\mathbf{r} + \mathbf{a}_{J_2}(\mathbf{r}) + \mathbf{a}_{\text{drag}}(\mathbf{r},\mathbf{v}) + \mathbf{a}_{\text{thrust}} + \mathbf{a}_{\text{recoil}}$$
  - Support three selectable swarm flight regimes:
    1. **Co-Orbital Formation (Default):** Swarm matches target orbit and conducts continuous proximity operations at $r = 2\text{–}15\text{ m}$ (with visually magnified local inset / relative-frame LVLH zoom camera so users see the drones enveloping a spinning rocket stage!).
    2. **$J_2$ Drift-Orbit Transfer Mode:** Demonstrates lowering altitude by $\Delta h = 100\text{ km}$ ($\sim 108\text{ m/s}$) to align RAAN between two debris shells instead of paying $2.6\text{ km/s}$ for direct plane change.
    3. **Non-Keplerian Hover (Educational Toggle):** Allows stationary node hovering *with live $8.07\text{ m/s}^2$ gravity-loss fuel drain* so the Tsiolkovsky propellant bar hits $0\%$ in minutes, making the physics unforgettable.
- **State Schema Additions:** `SwarmSpacecraftState { pos, vel, dryMassKg, propMassKg, ispSec, thrustMaxN }`.
- **Verification Test:** Unpowered swarm + debris on identical circular orbits maintain constant relative distance $< 10^{-4}$ over 10 orbits; $J_2$ ON matches analytical $\dot{\Omega} = -\frac{3}{2} n J_2 (R_\oplus / a)^2 \cos i$ to $< 0.5\%$.

### Module 2 — Physically Scaled Electromagnetism & Multi-Actuator Trade Bench
- **Physics Upgrade:**
  - Every debris object carries an explicit material preset: `Al-6061` ($\sigma = 2.5\times 10^7\text{ S/m}$, $T_m = 933\text{ K}$), `Ti-6Al-4V` ($\sigma = 5.8\times 10^5$, $T_m = 1933\text{ K}$), `304 Stainless` ($\sigma = 1.4\times 10^6$, $T_m = 1700\text{ K}$), `Ferro-Steel` ($\mu_r = 500$), or `CFRP Dielectric` ($\sigma \approx 0$).
  - Users can switch the swarm's contactless payload across three real literature architectures:
    1. **HTS Eddy-Current / Rotating-Dipole Ring:** Exact dipole $\mathbf{B}(\mathbf{r}) \propto m/r^3$, magnetic-tensor torque $\propto m^2/r^6$, rotating-dipole 6-DOF manipulation force $\propto m^2/r^7$, plus live **Geomagnetic Torque** ($\|\sum \mathbf{m}_k \times \mathbf{B}_\oplus\|$) readout showing dipole-cancellation benefits!
    2. **Ion Beam Shepherd (IBS):** Quasi-neutral xenon plasma plume transferring $\mathbf{F}_D = -\eta_B \mathbf{F}_{\text{ion}}$ at $7\text{–}25\text{ m}$ standoff across *all* materials (including CFRP dielectrics!), with dual opposing thrusters on the shepherd to cancel recoil.
    3. **Pulsed Laser Ablator (LODR):** Long-range ($10\text{–}200\text{ km}$) pulsed ablation beam for small $1\text{–}10\text{ cm}$ debris clouds of any material.
- **Toggle:** Include a transparent **`SI Physical Force` vs. `100× Time-Compressed Demo`** indicator so users always know real mission timescales (hours–days) while watching smooth interactive motion.

### Module 3 — 6-DOF Rigid-Body Attitude Dynamics & Contactless Detumbling
- **Physics Upgrade:**
  - Upgrade intact derelicts (e.g., an **Ariane-4 H10 / Zenit-2 Upper Stage** 3D cylindrical mesh alongside small fragments) to full quaternion attitude $\mathbf{q}(t)$ and body angular velocity $\boldsymbol{\omega}(t)$ integrated via RK4 Euler equations:
    $$\dot{\mathbf{q}} = \frac{1}{2}\mathbf{q} \otimes (0, \boldsymbol{\omega}), \qquad \dot{\boldsymbol{\omega}} = \mathbf{I}^{-1}\left(\boldsymbol{\tau}_{\text{eddy}} + \boldsymbol{\tau}_{\text{gg}} - \boldsymbol{\omega} \times (\mathbf{I}\boldsymbol{\omega})\right)$$
  - Visually render the target's live spin axis arrow $\boldsymbol{\omega}$ and show the HTS drone ring dynamically aligning its magnetic field $\mathbf{B} \perp \boldsymbol{\omega}$ to damp $\|\boldsymbol{\omega}\|$ from $15^\circ/\text{s}$ down to $< 0.5^\circ/\text{s}$ ("Safe for Net Capture")!

### Module 4 — Material-Aware Aerothermal Demise, Casualty Risk & Honest Disposal Modes
- **Physics Upgrade:**
  - Integrate convective stagnation heating ($\dot{q}_{\text{SG}} = k_{\text{SG}}\sqrt{\rho(h)/R_n}\,v^3 - \varepsilon \sigma_{\text{SB}} T^4$) and ablation mass loss during atmospheric entry.
  - Compute real-time **NASA-STD-8719.14 Casualty Area** $D_A = \sum (\sqrt{A_{d,k}} + 0.6)^2$, **Expected Casualty Risk** $E_c$ (green `< 1e-4`, red `≥ 1e-4`), and **Stratospheric $\text{Al}_2\text{O}_3$ Emitted (kg)**.
  - Render a rotating **South Pacific Ocean Uninhabited Area (SPOUA / Point Nemo)** target patch on Earth so users can time controlled de-orbit burns for refractory Ti/Steel hardware.
  - In **Deep-Space / Solar Disposal**, display real **$C_3$ ($\text{km}^2/\text{s}^2$)**, **Total $\Delta v$**, **Mechanical Energy (GJ)**, and a clear 3-tier selector contrasting **Earth Escape / Heliocentric Graveyard ($3.13\text{ km/s}$)** vs. **Solar System Escape ($8.77\text{ km/s}$)** vs. **Direct Solar Impact ($21.42\text{ km/s}$ — propellant budget exceeded!)**.

### Module 5 — Honest Co-Orbital Net Capture, Momentum Recoil & Catastrophic Breakup Guard
- **Physics Upgrade:**
  - Enforce real LVLH relative closing speed for net capture: safe envelope `≤ 5 m/s` (nominal RemoveDEBRIS regime), elastic rebound if un-cinched or spinning `> 2 deg/s`, tether breach if `> 20 m/s`.
  - Apply exact linear momentum conservation on net capture ($\mathbf{v}_{\text{sys}} = \frac{m_n \mathbf{v}_n + m_d \mathbf{v}_d}{m_n + m_d}$) and equal-and-opposite recoil $-\mathbf{F}$ on every contactless pulse.
  - Implement a **NASA SBM Breakup Hazard Check**: if an unbraked high-speed collision exceeds $E_p / M_t \ge 40\text{ J/g}$ between a drone/net and a large derelict, trigger a visible **Catastrophic Fragmentation Event** spawning dozens of high-velocity secondary debris shards—viscerally demonstrating Kessler Syndrome and the "do no harm" principle of ADR!

### Module 6 — Live Flight-Dynamics Telemetry Plots & Compliance Scorecard
- **UI Upgrade:**
  - Add a compact, toggleable bottom-right **Flight Dynamics Strip Chart** (lightweight HTML5 Canvas, zero heavy charting dependencies) plotting live:
    1. Perigee & Apogee Altitude ($h_p, h_a$ vs. $120\text{ km}$ re-entry floor)
    2. Target Spin Rate $\|\boldsymbol{\omega}(t)\|$ (deg/s) during eddy-current detumbling
    3. Swarm Propellant Mass Fraction Remaining ($m_p / m_0$)
  - End-of-scenario **Mission Compliance Scorecard** grading the user's run against real criteria: **FCC 5-Year Clearance**, **NASA $E_c < 10^{-4}$ Ground Safety**, **Zero Secondary Breakup**, **Propellant Budget Closed ($m_p > 0$)**, and **Alumina Environmental Footprint**.

---

## 5. Summary Roadmap: From v1 Toy Sandbox to v2 Research Testbed

| Milestone | Scope | Primary Outcome |
| :--- | :--- | :--- |
| **v1 (Completed & Deployed)** | Two-body RK4, conceptual MKV-L ring, single/cloud & shared-node pivot, 3 disposal modes | Validates interactive 3D UX, orbital intuition, and multi-trajectory experimentation |
| **Monographs 01–05 (Completed)** | Primary literature synthesis, Python-verified physics budgets, 14-domain audit, v2 MVP spec | Establishes rigorous astrodynamic and electromagnetic ground truth |
| **v2 MVP (Next Engineering Sprint)** | Modules M1–M6 ($J_2$, free-falling swarm + Tsiolkovsky, HTS/IBS/Laser, 6-DOF detumble, Sutton-Graves demise + SPOUA, SBM breakup guard, live charts) | Transforms `debris1` into an authentic, publication-grade interactive ADR design workbench |
| **v3+ (Future Research Horizon)** | Dynamic NRLMSISE-00 solar-cycle drag, Electrodynamic Tether re-boost, SSA covariance / $P_c$ radar tracking, multi-target TD-VRPP route solver | Full campaign-level LEO remediation simulator |

---

## 6. References

1. **Alfano, S. (2008).** "Beta Conjunction Analysis Tool." *Advances in the Astronautical Sciences*, 129, 2245–2256.
2. **Alfriend, K. T., Akella, M. R., Frisbee, J., Foster, J. L., Lee, D.-J., & Wilkins, M. (1999).** "Probability of Collision Error Analysis." *Space Debris*, 1, 21–35.
3. **Bang, J., & Ahn, J. (2019).** "Multitarget Rendezvous for Active Debris Removal Using Multiple Spacecraft." *Journal of Spacecraft and Rockets*, 56(4), 1237–1247.
4. **Barrows, S. P., Swinerd, G. G., & Crowther, R. (1996).** "Review of Debris-Cloud Modeling Techniques." *Journal of Spacecraft and Rockets*, 33(4), 550–555.
5. **Bombardelli, C., & Peláez, J. (2011).** "Ion Beam Shepherd for Contactless Space Debris Removal." *Journal of Guidance, Control, and Dynamics*, 34(3), 916–920.
6. **Botta, E. M., Sharf, I., & Misra, A. K. (2017).** "Contact Dynamics Modeling and Simulation of Tether Nets for Space-Debris Capture." *Journal of Guidance, Control, and Dynamics*, 40(1), 110–123.
7. **Ferreira, J. P., Huang, Z., Nomura, K., & Wang, J. (2024).** "Potential Ozone Depletion From Satellite Demise During Atmospheric Reentry in the Era of Mega-Constellations." *Geophysical Research Letters*, 51(11), e2024GL109280.
8. **Frey, S., & Colombo, C. (2021).** "Transformation of Satellite Breakup Distribution for Probabilistic Orbital Collision Hazard Analysis." *Journal of Guidance, Control, and Dynamics*, 44(1), 88–105. DOI: `10.2514/1.G004939`.
9. **Johnson, N. L., Krisko, P. H., Liou, J.-C., & Anz-Meador, P. D. (2001).** "NASA's New Breakup Model of EVOLVE 4.0." *Advances in Space Research*, 28(9), 1377–1384.
10. **Kessler, D. J., & Cour-Palais, B. G. (1978).** "Collision Frequency of Artificial Satellites: The Creation of a Debris Belt." *Journal of Geophysical Research: Space Physics*, 83(A6), 2637–2646.
11. **Liou, J.-C., & Johnson, N. L. (2006).** "Risks in Space from Orbiting Debris." *Science*, 311(5759), 340–341. DOI: `10.1126/science.1121337`.
12. **Liou, J.-C., Johnson, N. L., & Hill, N. M. (2010).** "Controlling the Growth of Future LEO Debris Populations with Active Debris Removal." *Acta Astronautica*, 66(5–6), 648–653.
13. **Ortiz Gómez, N., & Walker, S. J. I. (2017).** "Guidance, Navigation, and Control for the Eddy Brake Method." *Journal of Guidance, Control, and Dynamics*, 40(1), 52–68.
14. **Pham, L. N., Tabor, G. F., Pourkand, A., Aman, J. L. B., Hermans, T., & Abbott, J. J. (2021).** "Dexterous magnetic manipulation of conductive non-magnetic objects." *Nature*, 598, 439–443.
15. **Phipps, C. R., et al. (2012).** "Removing orbital debris with lasers." *Advances in Space Research*, 49(9), 1283–1300.
16. **United Nations (1967).** *Treaty on Principles Governing the Activities of States in the Exploration and Use of Outer Space, Including the Moon and Other Celestial Bodies* (Outer Space Treaty), Article VIII.
