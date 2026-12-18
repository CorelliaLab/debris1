# Monograph 06: Simulator v2 Assessment, Drop-Test Rig Engineering & Flight ADR Drone Roadmap

**Subtitle:** From Browser Astrodynamics to Benchtop Hardware Validation and Spacecraft Systems Design  
**Series:** LEO Magnetic Swarm Research Monographs — Vol. 06 (Capstone Synthesis)  
**Project:** `CorelliaLab/debris1` (Post-v2 Technical Audit & Engineering Roadmap)  
**Scope:** TRL 1–2 Simulation Audit $\to$ TRL 3–4 Benchtop Drop-Rig & Air-Bearing Validation $\to$ TRL 5–6 Flight Servicer Design

---

## Abstract

Across Volumes 01–05 of this series, we transitioned an intuitive sketch of a magnetic-repulsor drone ring from a toy two-body visualization (`debris1` v1) into a six-module multi-physics orbital workbench (`debris1` v2) grounded in peer-reviewed astrodynamics, electromagnetic induction, aerothermal demise, and orbital fragmentation physics. This capstone monograph steps back with a Chief Engineer's lens to answer four pragmatic questions: **(1) What did v2 get right?** **(2) Where do our approximations still diverge from flight reality?** **(3) How do we build a safe, affordable physical drop-test rig to experimentally prove contactless velocity ($\Delta v$) and attitude ($\Delta \omega$) control on Earth?** and **(4) What does the concrete subsystem architecture, mass/power budget, and TRL 1$\to$6 roadmap look like for an actual orbital debris-removal drone?** Every drop-rig scaling calculation and spacecraft SWaP-C budget in this document is analytically derived and numerically verified.

---

## 1. What We Built: Evolution from Sketch to v2 Workbench

The progression of `debris1` illustrates a classic iterative aerospace engineering loop: **conceptual intuition $\to$ first-principles critique $\to$ physical redesign**.

| Subsystem | Version 1 (Conceptual Toy) | Version 2 (6-Module Physics MVP) | Monograph Foundation |
| :--- | :--- | :--- | :--- |
| **Swarm Flight Dynamics** | Stationary hovering ring at orbit node (infinite fuel) | Free-falling RK4 + $J_2$ spacecraft; Co-Orbital, $J_2$ Drift, and Hover Paradox modes | Vol. 01, Mono. II |
| **Propulsion Budget** | Unbounded velocity edits | Exact Tsiolkovsky propellant depletion (`Biprop 320 s` vs. `Hall EP 1800 s`, T/W check) | Vol. 01, Vol. 05 |
| **Target Attitude** | Point masses / spinning cosmetic cubes | 6-DOF Euler rigid-body quaternion dynamics on 3D Ariane-4 H10 stage with live $\vec{\omega}$ | Vol. 02, Vol. 03 |
| **Capture Mechanics** | High-speed braking to static net | Honest RemoveDEBRIS envelope ($\Delta v_{\text{rel}} \le 5\text{ m/s}$ and $\omega \le 2^\circ/\text{s}$) + $170\text{ m/s}$ Tug De-Orbit | Vol. 02, Mono. I |
| **Non-Contact Actuation** | Generic ferrous magnetic pinch | Switchable ReBCO HTS ($r^{-6}$ torque / $r^{-7}$ force, antisymmetric geo-torque cancel), Dual-Plume Ion Beam Shepherd, Pulsed 355 nm UV Laser | Vol. 03, Mono. III |
| **Material Selectivity** | Binary ferrous % slider | Physical material library (`Al-6061`, `Ti-6Al-4V`, `Steel-304`, `CFRP` $\sigma=0$) governing both EM & thermal survival | Vol. 03, Vol. 04 |
| **Atmospheric Demise** | Size threshold (`≤ 15 cm` burns up) | Sutton-Graves aerothermal heating, refractory survival, rotating Point Nemo (SPOUA) target corridor, NASA-STD-8719.14C $E_c < 10^{-4}$, stratospheric $\text{Al}_2\text{O}_3$ kg counter | Vol. 04, Mono. IV |
| **Solar Ejection & Safety** | Cosmetic prograde boost | Invariant $C_3$, mechanical energy (GJ), Newton's 3rd Law recoil, Solar tiers ($3.13$ / $8.77$ / $21.42\text{ km/s}$), NASA SBM ($>40\text{ J/g}$) Kessler breakup | Vol. 04, Vol. 05 |

---

## 2. What Is Good: Validated Strengths of Simulator v2

1. **Physics Honesty Without Losing Interactivity:** Many orbital simulators fail by being either visually engaging but physically misleading, or mathematically rigid but unwatchable in real time. The v2 `timeCompressedPhysics` toggle bridges this gap cleanly—preserving exact SI telemetry ($C_3$, $E_c$, Tsiolkovsky $\Delta m$, $r^{-6}$ dipole torque, Sutton-Graves heat flux) while allowing real-time interactive demonstration of phenomena that physically unfold over hours or days.
2. **Immediate Visual Proof of Counterintuitive Astrodynamics:**
   - The **Hover Paradox** (Scenario 2) makes the $8.07\text{ m/s}^2$ gravity-loss catastrophe viscerally obvious: users watch the bipropellant tank drain to `FLAMEOUT` in seconds and the drones fall freely toward Earth.
   - **$J_2$ Drift** (Scenario 3) visually proves why waiting in a $-100\text{ km}$ drift shell saves $\sim 95.8\%$ $\Delta v$ ($108\text{ m/s}$ vs. $2.62\text{ km/s}$) compared to an impulsive plane change.
   - **Newton’s 3rd Law Recoil** in Scenario 6 shows why a $325\text{ kg}$ electric servicer exhausts its entire $5.35\text{ km/s}$ propellant budget barely moving a heavy titanium upper stage toward $C_3 = 0$, empirically demonstrating why atmospheric disposal beats solar ejection by two orders of magnitude.
3. **Closed-Loop Compliance Feedback:** Live `FUEL OK / FLAMEOUT`, `Ec < 1e-4 / Ec FAIL`, and `INTACT / KESSLER!` badges plus the three-band **Flight-Dynamics Strip Chart** turn the simulator into a real trade-study laboratory rather than a passive animation.
4. **Full End-to-End Mission Chains:** Users can now execute a realistic active debris removal (ADR) CONOPS from start to finish: co-orbital rendezvous $\to$ contactless ReBCO eddy detumble ($14^\circ/\text{s} \to \le 2^\circ/\text{s}$) $\to$ tethered net capture $\to$ controlled $170\text{ m/s}$ retrograde tug burn $\to$ atmospheric demise & safe Point Nemo (SPOUA) splashdown.

---

## 3. What Needs Work: Honest Limitations of Simulator v2

To prepare for both v3 software engineering and hardware prototyping, we must be brutally clear about every modeling shortcut remaining in v2:

### 3.1 Visual Radial Compression vs. True Orbital Geometry
In Three.js scene units, Earth has radius $R_{\text{planet}} = 5.0$ and a $650\text{ km}$ LEO orbit sits at $r = 8.52$ ($r / R_E = 1.704$), whereas in physical reality $(6378 + 650)/6378 = 1.102$. This visual exaggeration makes the atmosphere shell and orbits clearly legible at global scale, but distorts visual vis-viva ratios: a physical $170\text{ m/s}$ retrograde kick must be mapped onto a larger scene-unit velocity impulse (`triggerTugDeorbitBurn`) to visually pierce the $120\text{ km}$ burn shell.

### 3.2 Lumped Dipole vs. 3D Eddy-Current Tensor & Skin Depth
Simulator v2 uses the analytical magnetic-torque scaling $\tau \propto \sigma m^2 \omega / r^6$ with a scalar effective conductivity per material. Real tumbling rocket stages (e.g., Ariane-4 H10, Zenit-2 SL-16) are **anisotropic hollow cylinders** with riveted stringers, composite interstages, and sloshing residual propellants. Their induced eddy-current response is a full $3\times 3$ **magnetic polarizability tensor** $\mathbf{M}_{\text{eff}}(\omega)$ whose principal axes rotate with the body quaternion, generating cross-axis nutation torques in addition to pure damping.

### 3.3 Simplified Proximity Guidance (No CWH / Passive Safety Ellipse)
In Co-Orbital mode, the swarm currently tracks the target's trajectory via a damped relative-position controller rather than flying on an explicit **Clohessy–Wiltshire–Hill (CWH) Walking Safety Ellipse** with eccentricity/inclination ($e/i$-vector) separation. Real proximity operations require passive collision-avoidance trajectories so that if thrusters fail or go into safe mode, orbital mechanics naturally drifts the servicer *away* from the debris rather than into it.

### 3.4 Missing Perturbations, Plasma Charging & GNC Sensor Noise
- **Environmental perturbations omitted:** Earth's higher gravity harmonics ($J_3, J_4$, tesseral terms in EGM2008), solar radiation pressure (SRP), lunisolar third-body gravity, and thermospheric density variations driven by solar flux $F_{10.7}$ (NRLMSISE-00 / JB2008).
- **Ion Beam Shepherd plasma coupling:** Real IBS plumes diverge with a half-angle $\alpha \approx 10^\circ\text{–}18^\circ$, suffer charge-exchange (CEX) ion backflow that erodes the servicer's own solar arrays, and induce **differential spacecraft charging** on dielectric CFRP targets (potentially arcing or deflecting low-energy ions).
- **Perfect state knowledge:** v2 grants the swarm omniscient position, velocity, and $\vec{\omega}$ of the debris. In orbit, estimating the 6-DOF pose and principal inertia tensor of an uncooperative, specularly glinting, shadowed tumbling rocket body via LiDAR and monocular/stereo cameras is one of the hardest unsolved robotics problems in ADR.

### 3.5 Lumped Aerothermal Demise vs. 3D Fragmentation Re-Entry
Our Sutton-Graves sphere model captures the sharp survival contrast between Al-6061 and Ti-6Al-4V, but lacks altitude-triggered structural break-up (typically $75\text{–}82\text{ km}$ when dynamic pressure strips solar arrays and opens the fuselage to expose internal titanium COPVs, reaction wheels, and steel shafts, as modeled in ESA's DRAMA/SCARAB or NASA's ORSAT).

---

## 4. Next Steps for the Simulation (Version 3 Roadmap)

If `debris1` advances to **Version 3**, the highest-leverage upgrades—ranked by engineering value per unit complexity—are:

1. **True-Scale Floating-Origin Rendering (Dual-Scale Camera):** Switch the physics kernel to **exact SI meters & seconds** ($R_E = 6{,}378{,}137\text{ m}$, $\mu = 3.986004418\times 10^{14}\text{ m}^3/\text{s}^2$) using double-precision floats and a floating-origin renderer (subtracting the camera/swarm position before sending vertex transforms to WebGL). This eliminates the visual-vs-physical vis-viva mismatch forever and unlocks true meter-scale proximity ops alongside globe-scale orbit views.
2. **Clohessy–Wiltshire–Hill (CWH) & $e/i$-Vector Safe Formation Flight:** Replace direct spring-damper station-keeping with an explicit LVLH relative-dynamics planner supporting football orbits, teardrop hovering (strictly along the radial/cross-track periodic bounds), and passively safe walking ellipses.
3. **Full 3D Anisotropic Eddy-Current Tensor & Magnetic Field Integration:** Compute $\vec{B}(\vec{r})$ and $\nabla \vec{B}(\vec{r})$ from individual finite circular ReBCO coil loops (exact elliptic-integral Biot–Savart), then apply the body-frame magnetic tensor $\vec{\tau} = (\mathbf{R} \mathbf{M}_{\text{body}} \mathbf{R}^T)(\vec{\omega} \times \vec{B}) \times \vec{B}$ to reproduce genuine 3D polhode nutation and flat-spin convergence.
4. **Closed-Loop GNC & Sensor Simulation Mode:** Add an optional **Estimated State (UKF)** toggle injecting realistic LiDAR range noise, camera eclipse blackout (Earth's umbra!), and reaction-wheel momentum saturation—showing how geomagnetic torque ($\vec{m} \times \vec{B}_\oplus$) saturates wheels within minutes unless coil dipole phasing is actively zeroed.
5. **High-Fidelity Environment & Batch Monte Carlo Worker:** Move integration into a dedicated TypeScript **Web Worker** adding NRLMSISE-00 atmospheric drag, solar radiation pressure, and a one-click **100-Run Monte Carlo Dispersion** tool that plots Point Nemo splashdown ellipses and exports CSV/JSON flight telemetry for external analysis in Python/MATLAB.

---

## 5. Next Steps for Building a Physical Drop-Test Rig

Your instinct to validate the physics in a **vertical drop test**—where metallic and non-metallic test debris falls freely through an active manipulation zone while sensors measure induced velocity ($\Delta v$) and spin/attitude ($\Delta \omega$) changes—is **one of the cleanest, most cost-effective TRL 3–4 experiments you can build**. In free-fall, gravity is instantaneously canceled in the coupon's reference frame without friction-heavy rails or tethers!

### 5.1 Drop-Rig Kinematics Across Three Facility Tiers

For an object dropped from rest across total fall height $H$, entering an active actuator zone of length $L_z$ starting at drop distance $h_0$:

$$t_{\text{total}} = \sqrt{\frac{2H}{g}}, \qquad \Delta t_{\text{zone}} = \sqrt{\frac{2(h_0 + L_z)}{g}} - \sqrt{\frac{2 h_0}{g}}$$

| Test Rig Tier | Total Height $H$ | Active Zone ($h_0 \to h_0 + L_z$) | Free-Fall Time $t_{\text{total}}$ | Zone Transit Time $\Delta t_{\text{zone}}$ | Mid-Zone Speed $v_{\text{mid}}$ | Best Experimental Use |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Tier 1: Garage / Lab Benchtop** | $3.0\text{ m}$ | $0.35\text{ m} \to 0.95\text{ m}$ ($L_z = 0.60\text{ m}$) | $0.782\text{ s}$ | **$0.173\text{ s}$** | $3.57\text{ m/s}$ | Eddy-current spin damping & pulsed lateral $\Delta v$ kick |
| **Tier 2: High-Bay / Stairwell** | $12.0\text{ m}$ | $1.0\text{ m} \to 2.5\text{ m}$ ($L_z = 1.50\text{ m}$) | $1.564\text{ s}$ | **$0.262\text{ s}$** | $5.86\text{ m/s}$ | Multi-ring sequential collimation & capture-net snag tests |
| **Tier 3: Evacuated Drop Tower (ZARM-class)** | $100.0\text{ m}$ | Full $100\text{ m}$ drag-shield capsule | $4.516\text{ s}$ | **$4.516\text{ s}$** | Co-falling ($v_{\text{rel}} \approx 0$) | True microgravity 6-DOF co-orbital swarm + net deployment |

### 5.2 Exact Benchtop Physics: Proving Attitude ($\Delta\omega$) Control in 0.17 Seconds

Consider a clean, inexpensive benchmark debris coupon: a thin-walled **Al-6061 hollow cylinder** ($D = 70\text{ mm}$, radius $R = 35\text{ mm}$, wall thickness $h = 1.5\text{ mm}$, length $L = 80\text{ mm}$, mass $m = 71.3\text{ g}$, spin-axis inertia $I_z = 8.73 \times 10^{-5}\text{ kg}\cdot\text{m}^2$).

When a thin conductive shell spins at angular velocity $\omega$ inside a uniform transverse magnetic field $B$, the induced eddy currents produce a viscous magnetic braking torque whose exact $e$-folding spin damping time constant (Smythe / Gómez thin-shell relation) is remarkably independent of wall thickness and radius:

$$\tau_{\text{damp}} = \frac{4\,\rho}{\sigma\,B^2}$$

Notice the **specific conductivity** $\sigma/\rho$ governs detumbling speed! Because Al-6061 has $\sigma/\rho = 9{,}259\text{ S}\cdot\text{m}^2/\text{kg}$ versus Copper's $6{,}652\text{ S}\cdot\text{m}^2/\text{kg}$, **aluminum detumbles 39% faster than copper at the same $B$-field**, whereas refractory Ti-6Al-4V ($\sigma/\rho = 131\text{ S}\cdot\text{m}^2/\text{kg}$) detumbles **70$\times$ slower**!

Running this exact equation over the **173 ms** transit through a safe, wide-aperture $0.60\text{ m}$ electromagnetic gate inside a **3.0 m benchtop drop rig**:

| Coupon Material | $\rho$ ($\text{kg/m}^3$) | $\sigma$ ($\text{S/m}$) | Spin Drop @ $20\text{ mT}$ | Spin Drop @ **$50\text{ mT}$** | Spin Drop @ **$100\text{ mT}$** | Spin Drop @ $250\text{ mT}$ |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Al-6061 Aluminum** | $2{,}700$ | $2.50 \times 10^7$ | $14.8\%$ ($\tau=1080\text{ ms}$) | **$63.3\%$** ($\tau=173\text{ ms}$) | **$98.2\%$** ($\tau=43\text{ ms}$) | $100.0\%$ ($\tau=6.9\text{ ms}$) |
| **Cu-110 Copper** | $8{,}960$ | $5.96 \times 10^7$ | $10.9\%$ ($\tau=1503\text{ ms}$) | **$51.3\%$** ($\tau=241\text{ ms}$) | **$94.4\%$** ($\tau=60\text{ ms}$) | $100.0\%$ ($\tau=9.6\text{ ms}$) |
| **Ti-6Al-4V Titanium** | $4{,}430$ | $5.80 \times 10^5$ | $0.2\%$ | **$1.4\%$** | **$5.5\%$** | $29.8\%$ |
| **CFRP Composite** | $1{,}550$ | $\approx 0$ | $0.0\%$ | **$0.0\%$** | **$0.0\%$** | $0.0\%$ |

> **Key Experimental Takeaway:** You do **not** need dangerous superconducting magnets or giant crush-hazard neodymium slabs to prove contactless attitude control in a garage! A safe, switchable **50–100 mT** DC copper Helmholtz/saddle-coil gate ($180\text{ mm}$ clear drop bore) damps **63% to 98%** of a spinning aluminum cylinder's rotation in a **single 0.17-second free-fall pass**—while dropping identical Ti-6Al-4V and CFRP coupons right after it gives a dramatic, unmistakable visual proof of material selectivity!

### 5.3 Proving Translational Velocity ($\Delta v$) Deflection via Pulsed Repulsor Coil

To prove contactless **trajectory/velocity shaping** in the exact same 3.0 m drop rig, mount a flat spiral **pulsed eddy-current pancake coil** (Thomson repulsor geometry) on one side of the drop chute at $h = 0.65\text{ m}$, triggered automatically by an infrared break-beam optical gate as the $71.3\text{ g}$ Al-6061 coupon passes in front of the coil face.

Even a modest, benchtop-safe **50–200 J** capacitor bank discharged via a high-current SCR/IGBT switch (rise time $\sim 0.3\text{–}0.5\text{ ms}$, skin depth in Al-6061 $\delta = 3.56\text{ mm}$ at $800\text{ Hz}$—nicely matched to our $1.5\text{ mm}$ wall!) imparts a crisp lateral velocity kick $\Delta v_x$ over the remaining $t_{\text{rem}} = 0.418\text{ s}$ fall to the $3.0\text{ m}$ catch tray:

| Stored Bank Energy $E_{\text{bank}}$ | Conservative Coupling $\eta_{\text{EM}}$ | Imparted Kinetic Energy $E_{\text{kin}}$ | Induced Lateral $\Delta v_x$ | Floor Landing Deflection $\Delta x$ |
| :---: | :---: | :---: | :---: | :---: |
| **$50\text{ J}$** (e.g., $63\text{ V}, 25\text{ mF}$) | $0.1\%$ | $0.050\text{ J}$ | **$1.18\text{ m/s}$** | **$49.5\text{ cm}$** |
| **$100\text{ J}$** (e.g., $100\text{ V}, 20\text{ mF}$) | $0.2\%$ | $0.200\text{ J}$ | **$2.37\text{ m/s}$** | **$99.0\text{ cm}$** |
| **$200\text{ J}$** (e.g., $200\text{ V}, 10\text{ mF}$) | $0.5\%$ | $1.000\text{ J}$ | **$5.30\text{ m/s}$** | **$221.4\text{ cm}$** |

Adding a second opposing pulsed coil ($180^\circ$ across the drop chute) lets you demonstrate **two-sided stream collimation**—firing the coil closest to an off-center falling coupon to steer scattered drops back onto the central bullseye!

### 5.4 The Crucial Complement: Pair the Drop Rig with a 3-DOF Air-Bearing / Torsion Pendulum

A 3 m vertical drop rig has one physical blind spot: $0.17\text{ s}$ of transit time is **too short** to measure weak, continuous orbital-scale forces (such as $r^{-6}$ far-field HTS detumbling at $5\text{–}10\times$ body diameters, or millinewton cold-gas/ion-plume pushing). The gold-standard university/aerospace solution is a **dual testbed**:

1. **Testbed A — 3.0 m Vertical Drop Rig (Short-Duration High-Authority):** Proves contactless pulsed $\Delta v$ deflection, dual-coil stream collimation, rapid 50–100 mT spin arrest, and zero-contact catch-net entry dynamics.
2. **Testbed B — Low-Friction 3-DOF Spherical Air-Bearing or Kevlar Torsion Pendulum (Long-Duration Weak-Force):** Suspends the Al/Ti/CFRP target with micro-newton-meter friction for minutes at a time, allowing you to sweep standoff distance $r$ and empirically plot the exact $r^{-6}$ eddy-torque and $r^{-7}$ force power laws—and test a tabletop cold-gas jet analog of the Ion Beam Shepherd!

### 5.5 Practical Benchtop Drop-Rig Architecture, Instrumentation & BOM

```text
  ┌─────────────────────────────────────────────────────────────────────┐
  │ TOP RELEASE HEAD (h = 3.00 m)                                       │
  │ Brushless Spin-Up Chuck (0–300 rpm) + Twin-Solenoid Zero-Kick Drop  │
  └──────────────────────────────────┬──────────────────────────────────┘
                                     ▼
  ┌─────────────────────────────────────────────────────────────────────┐
  │ UPPER OPTICAL GATE (h = 0.30 m)                                     │
  │ IR Photodiode Pair -> Measures v0 & Triggers Pulsed Coil Delay      │
  └──────────────────────────────────┬──────────────────────────────────┘
                                     ▼
  ┌─────────────────────────────────────────────────────────────────────┐
  │ ACTIVE MANIPULATION ZONE (h = 0.35 m -> 0.95 m, Δt = 173 ms)        │
  │  • Mod 1: 50–100 mT DC Saddle/Helmholtz Gate (Contactless Δω Brake) │
  │  • Mod 2: Dual Opposing 100 J Pulsed Pancake Coils (Lateral Δv)     │
  │  • DAQ: Teensy 4.1 + Rogowski Coil Current + Hall Gaussmeter        │
  └──────────────────────────────────┬──────────────────────────────────┘
                                     ▼
  ┌─────────────────────────────────────────────────────────────────────┐
  │ FREE-FLIGHT DRIFT CORRIDOR (h = 0.95 m -> 2.90 m, t_rem = 418 ms)   │
  │ High-Speed Camera (240–1,000 fps) + AprilTag Fiducials on Coupon    │
  │ + Embedded 15 g Wireless 6-DOF MEMS IMU Inside Hollow Cylinder      │
  └──────────────────────────────────┬──────────────────────────────────┘
                                     ▼
  ┌─────────────────────────────────────────────────────────────────────┐
  │ INSTRUMENTED CATCH ZONE (h = 3.00 m)                                │
  │ Gridded Memory-Foam / Sand Impact Mat + Target Capture Net          │
  └─────────────────────────────────────────────────────────────────────┘
```

**Estimated Open-Lab Build Budget (~\$1,650 – \$4,200):**
- **Frame & Enclosure (\$350–\$600):** 3.0 m vertical 4040 T-slot aluminum extrusion tower bolted to a weighted baseplate + clear 4 mm polycarbonate safety panels around the coil zone.
- **Spin-Up & Drop Release Head (\$120–\$220):** Small BLDC gimbal motor with optical tachometer spinning a 3D-printed split collet (`0–300 rpm`) released cleanly via twin solenoids for repeatable zero-kick drop kinematics.
- **Actuator Hardware (\$450–\$1,200):** Two wound 12 AWG enameled copper saddle/Helmholtz coils + $30\text{ V}/30\text{ A}$ bench DC power supply for the $50\text{–}100\text{ mT}$ detumble gate; plus a $100\text{ V}, 20\text{ mF}$ low-ESR electrolytic capacitor bank, $300\text{ A}$ IGBT/SCR brick, flyback diode, bleed resistor bank, and G10-potted flat spiral repulsor coil.
- **Metrology & Telemetry (\$550–\$1,500):** Two IR break-beam gates, Teensy 4.1 DAQ, handheld Hall gaussmeter, Rogowski current probe, a `240–1,000 fps` machine-vision camera (or high-speed smartphone on tripod) tracking AprilTags glued to the coupons, and a miniature `15 g` open-source 6-DOF IMU logger (`BMI270` + microcontroller) mounted coaxially inside the hollow coupon to record exact $\vec{\omega}(t)$ directly across the magnetic zone!
- **Safety Interlocks (\$180–\$300):** Hardware E-stop, automatic capacitor dump relay (discharges bank to `<5 V` in `<2 s` whenever enclosure door opens), non-ferromagnetic aluminum/brass fasteners near coils, and safety glasses.

**4-Stage Experimental Validation Protocol:**
1. **Baseline Calibration (Power OFF):** Drop 10 trials each of Al-6061, Ti-6Al-4V, and CFRP at `0 rpm` and `120 rpm` to quantify aerodynamic drag, release scatter ($\sigma_x < 5\text{ mm}$), and baseline spin preservation.
2. **Attitude Damping Sweep (DC Gate ON):** Sweep coil current for $B = 20, 50, 80, 100\text{ mT}$; plot measured $\ln(\omega_{\text{out}}/\omega_{\text{in}})$ vs. $B^2$ and confirm linear proportionality and the $70\times$ Al-vs-Ti selectivity ratio.
3. **Translational Deflection Sweep (Pulsed Coil ON):** Vary capacitor charge voltage ($30\text{–}100\text{ V}$) and coupon-to-coil lateral standoff ($15, 25, 40, 60\text{ mm}$); verify sharp dipole-gradient decay with standoff and measure landing shift $\Delta x$ vs. high-speed optical trajectory fit.
4. **Closed-Loop Collimation Demo:** Intentionally drop coupons $25\text{ mm}$ left or right of center; let upper optical sensors choose left vs. right coil firing voltage to steer dispersed drops into a central $60\text{ mm}$ capture net!

---

## 6. Next Steps for Designing a Flight-Capable ADR Drone

Moving from benchtop hardware to spaceflight requires translating our Monograph 01–05 findings into a realizable spacecraft bus. Below is the engineering trade space and concrete subsystem architecture for a real orbital servicer.

### 6.1 Form-Factor Trade: CubeSat Tech Demo vs. Operational ESPA Servicer

| Parameter | **Phase 1: 16U CubeSat Tech Demo** | **Phase 2A: ESPA HTS + Net Tug** | **Phase 2B: ESPA Dual-Plume IBS** |
| :--- | :---: | :---: | :---: |
| **Role** | On-orbit validation of GNC, $r^{-6}$ eddy torque on cooperative deployer target, or micro-IBS | Multi-target detumble + capture + controlled Point Nemo de-orbit of 1,000+ kg stages | Contactless multi-material cloud / medium-satellite de-orbit (Al + Ti + CFRP) |
| **Dry / Wet Mass** | $24\text{ kg} / 30\text{ kg}$ | **$253\text{ kg} / 328\text{ kg}$** | **$187\text{ kg} / 297\text{ kg}$** |
| **Propellant & Propulsion** | $6\text{ kg}$ Xenon/Krypton (`150 W` Hall or FEEP) | **$75\text{ kg}$ Xenon** (`1.2 kW` Hall EP, $1800\text{ s}$ $I_{sp}$) | **$110\text{ kg}$ Xenon** (`2×1.5 kW` Dual Hall EP) |
| **Solar Power (BOL)** | $140\text{ W}$ deployable panels | **$2.2\text{ kW}$** roll-out / rigid arrays | **$3.5\text{ kW}$** high-efficiency ROSA-style arrays |
| **Solo Bus $\Delta v$** | $\sim 3{,}200\text{ m/s}$ (EP) | **$4{,}583\text{ m/s}$** | **$8{,}166\text{ m/s}$** |
| **Targets per Mission ($J_2$ Drift)** | 1 cooperative CubeSat target | **3–5 large upper stages** ($14.6\text{ kg}$ Xe per $170\text{ m/s}$ tow of a $1{,}200\text{ kg}$ stage!) | **4–8 mid-sized satellites** ($200\text{–}800\text{ kg}$) |
| **Typical Rideshare Cost** | \$200k–\$350k (SpaceX Transporter) | \$1.8M–\$2.4M (ESPA port) | \$1.7M–\$2.2M (ESPA port) |

> **Why Hall Electric Propulsion Crushes Chemical Bipropellant for Towing:** Towing a single $1{,}200\text{ kg}$ Ariane-4 stage through a $170\text{ m/s}$ controlled de-orbit maneuver consumes **$80.6\text{ kg}$** of hypergolic bipropellant ($320\text{ s}$ $I_{sp}$) versus just **$14.6\text{ kg}$ of Xenon** on a $1{,}800\text{ s}$ Hall thruster—a **$5.5\times$ propellant reduction**! For final precision Point Nemo splashdown timing, a small $15\text{ kg}$ green monopropellant (LMP-103S / ASCENT) kick-stage thruster handles the final perigee drop while Hall EP executes the low-thrust spiral and $J_2$ drift transfers.

### 6.2 Verified SWaP-C Mass & Power Budget (ESPA HTS + Net Servicer — 328 kg Wet)

| Subsystem | Mass (kg) | Peak Power (W) | Key Engineering Drivers & Heritage |
| :--- | :---: | :---: | :--- |
| **Structure, Mechanisms & Thermal** | 52 | 45 | Carbon-honeycomb bus, deployable coil boom, $2.5\text{ m}^2$ radiator panels for cryocooler & PPU heat rejection |
| **Solar Arrays & EPS (`2.2 kW` BOL)** | 36 | 65 | Triple-junction GaAs arrays, $1.8\text{ kWh}$ Li-ion battery for 35-min LEO eclipse ops |
| **ReBCO HTS Coil (`1.4 m`, $10^5\text{ A}\cdot\text{m}^2$) + Cryostat** | 42 | 0 (persistent) | Second-generation YBCO/ReBCO tape operated at $40\text{ K}$; MLI vacuum cryostat; active quench protection |
| **Closed-Cycle 40 K Stirling Cryocooler** | 18 | 220 | Space-qualified pulse-tube / Stirling cooler (e.g., Ricor / Sunpower heritage), ~10–15 W lift at $40\text{ K}$ |
| **Hall Electric Propulsion (`1.2 kW`) + PPU** | 22 | 1,200 | Gimbaled Hall thruster + cold-gas/green-mono RCS pod for 6-DOF proximity translation |
| **Proximity GNC Suite** | 19 | 135 | Flash LiDAR (50 m $\to$ 1 m), stereo visible + LWIR thermal cameras (works in Earth eclipse!), star trackers, 4 reaction wheels, magnetorquers |
| **Capture Net Module & Winch Tether** | 16 | 25 | RemoveDEBRIS-heritage Dyneema/Vectran weighted net, motorized reel tether with active damping brake |
| **Avionics, S/X-Band Comms & Harness** | 15 | 95 | Radiation-tolerant flight computer + FPGA/GPU edge vision processor for real-time 6-DOF pose estimation |
| **System Dry Mass Margin (15%)** | 33 | — | Standard AIAA/NASA Phase-A reserve |
| **Total Dry / Xenon Propellant / Wet** | **253 / 75 / 328** | **1,785 W** | Fits inside `2.2 kW` solar budget with ~19% power margin (duty-cycling EP vs. peak coil charging) |

### 6.3 Five Critical Flight-Drone Engineering Challenges to Solve Early

1. **Geomagnetic Torque Cancellation & Reaction Wheel Saturation:** As proven in Monograph 03, a single uncompensated $10^5\text{ A}\cdot\text{m}^2$ HTS dipole in Earth's $30\text{ }\mu\text{T}$ field experiences up to **$3.0\text{ N}\cdot\text{m}$** of continuous torque—saturating standard $50\text{ N}\cdot\text{m}\cdot\text{s}$ reaction wheels in under **17 seconds**! Flight architecture must either **(a)** deploy a **multi-drone antisymmetric formation** (or dual-coil counter-wound quadrupole on a boom) to null the net dipole moment, or **(b)** actively align the dipole with $\vec{B}_\oplus$ during non-detumble arcs and dump angular momentum via high-authority RCS.
2. **Uncooperative 6-DOF Relative Navigation in Harsh Lighting:** In LEO, direct sunlight creates $10^5:1$ contrast glare off crinkled MLI blankets, followed 45 minutes later by total eclipse darkness. Relying on visible cameras alone fails half of every orbit. Combining **long-wave infrared (LWIR) thermal imaging** with **short-range flash LiDAR** provides eclipse-proof 3D point clouds for real-time Iterative Closest Point (ICP) + Unscented Kalman Filter (UKF) pose & spin-axis tracking.
3. **Passively Safe Proximity CONOPS ($e/i$-Vector Separation):** Never hold station directly in front of or behind a target along the velocity vector ($\pm V$-bar) during unverified approaches! Enter on a **Walking Safety Ellipse** where radial and cross-track oscillations are phased $90^\circ$ apart—guaranteeing that even a total avionics reboot causes the drone to drift harmlessly *around* the debris rather than colliding at $>40\text{ J/g}$.
4. **Swarm Coordination vs. Single-Servicer Complexity:** While a 6-drone ring looks magnificent and cancels geomagnetic torque symmetrically, launching and operating 6 cryocooled HTS spacecraft multiplies cost, inter-satellite ranging complexity, and collision risk. The optimal engineering stepping stone is a **single ESPA servicer carrying a counter-wound quadrupole HTS coil (or dual-plume IBS)** first, scaling to coordinated 2–3 craft formations only after single-drone proximity GNC is flight-proven.
5. **Regulatory, Legal & Licensing Reality (Do Not Overlook!):** Under Article VIII of the **1967 Outer Space Treaty**, the launching state retains permanent jurisdiction and ownership over even a dead, tumbling rocket body—you **cannot legally touch or de-orbit another nation's or company's debris without explicit written permission**. Additionally, close-approach orbital cameras require **NOAA commercial remote sensing licensing** (in the US), RF links require **FCC/ITU filing**, and controlled Point Nemo re-entry requires an **Orbital Debris Assessment Report (ODAR)** verifying NASA-STD-8719.14C $E_c < 10^{-4}$ and NOTAM/NOTMAR maritime hazard clearances.

---

## 7. Phased TRL 1 $\to$ 6 Master Roadmap & Risk Register

```text
  PHASE 1 (Mo 0–4)        PHASE 2 (Mo 4–10)        PHASE 3 (Mo 10–22)       PHASE 4 (Mo 22–36)
  TRL 2 -> 3              TRL 3 -> 4               TRL 4 -> 5               TRL 5 -> 6
 ┌───────────────────┐   ┌───────────────────┐    ┌───────────────────┐    ┌───────────────────┐
 │ Simulator v3      │   │ 3-DOF Air-Bearing │    │ TVAC ReBCO Cryo   │    │ 16U Rideshare     │
 │ (SI Scale, CWH,   │──▶│ 6-DOF Detumble &  │───▶│ Coil OR Vacuum    │───▶│ Orbital Tech Demo │
 │ 3D EM Tensor) +   │   │ Closed-Loop Drop  │    │ Chamber Dual-IBS  │    │ (Cooperative Sat  │
 │ 3.0 m Drop Rig    │   │ Collimation Tests │    │ Plume Validation  │    │ Detumble + Catch) │
 └───────────────────┘   └───────────────────┘    └───────────────────┘    └───────────────────┘
```

### Top Engineering Risks & Concrete Mitigations

| Risk ID | Failure Mode | Severity | Likelihood | Engineering Mitigation |
| :---: | :--- | :---: | :---: | :--- |
| **R-01** | **Proximity Collision (>40 J/g Kessler Breakup)** | Catastrophic | Medium | Enforce passive $e/i$-vector safety ellipses; hardware geofence keep-out sphere; autonomous abort thruster burn on LiDAR lock loss |
| **R-02** | **HTS Coil Quench in Orbit** | High | Medium | Conduction-cooled ReBCO tape (high thermal margin at $40\text{ K}$), active quench-detection voltage taps, external dump resistor |
| **R-03** | **Geomagnetic Torque Wheel Saturation** | High | High | Counter-wound quadrupole or antisymmetric multi-drone coil phasing; torque-cancellation control allocation |
| **R-04** | **Net Entanglement / Premature Tumble Snag** | High | Medium | Hard flight-software gate requiring UKF-verified $\omega \le 2.0^\circ/\text{s}$ and $v_{\text{rel}} \le 5\text{ m/s}$ for 60 s continuously before net pyros arm |
| **R-05** | **IBS Plume Backscatter & Charging** | Medium | High | Dual hollow-cathode neutralizers, $12^\circ$ collimated thruster optics, conductive ITO coatings on servicer arrays |
| **R-06** | **Refractory Survival Outside SPOUA** | Catastrophic | Low | Dual-burn retrograde verification; track $F_{10.7}$ thermospheric drag uncertainty via 100-run Monte Carlo dispersion prior to final kick |

---

## 8. Concluding Synthesis

This project began with a napkin-style orbital drawing and an exciting question: *Could a ring of magnetic-repulsor drones shape and slow down LEO debris?* By subjecting that intuition to rigorous literature review (Volumes 01–04), auditing our first simulator (Volume 05), and building an honest multi-physics Version 2 workbench, we discovered something even better than the original concept:

- **What fails physics:** Stationary hovering in LEO ($8.07\text{ m/s}^2$ gravity loss), solar impact disposal ($21.4\text{ km/s}$), and relying on magnets alone for composite/dielectric debris.
- **What actually works:** Free-falling **co-orbital and $J_2$-drift servicers** combining **ReBCO HTS eddy-current detumbling + tethered net capture + controlled Point Nemo de-orbit** for massive tumbling rocket bodies, paired with **Ion Beam Shepherds** and **Pulsed UV Lasers** for non-metallic and scattered debris clouds.
- **What comes next:** Building the **3.0 m Benchtop Drop Rig + Air-Bearing Testbed** described in Section 5 is an immediately achievable, <\$5,000 hardware milestone that turns orbital math into unmistakable physical footage—a spinning aluminum cylinder arresting cleanly in mid-air and steering into a target net with zero physical contact.

---

### Key Technical References
1. Gómez, N. O., & Walker, S. J. I. (2015). *Eddy currents applied to de-tumbling of space debris: Analysis and validation of approximate proposed methods.* Acta Astronautica, 114, 34–53.
2. Bombardelli, C., & Peláez, J. (2011). *Ion Beam Shepherd for Contactless Space Debris Removal.* Journal of Guidance, Control, and Dynamics, 34(3), 916–920.
3. Forshaw, J. L., et al. (2020). *The active space debris removal mission RemoveDEBRIS. Part 2: In orbit operations.* Acta Astronautica, 168, 293–309.
4. D'Amico, S., & Montenbruck, O. (2006). *Proximity Operations of Formation-Flying Spacecraft Using an Eccentricity/Inclination Vector Separation.* Journal of Guidance, Control, and Dynamics, 29(3), 554–563.
5. NASA-STD-8719.14C (2021). *Process for Limiting Orbital Debris.* National Aeronautics and Space Administration.
6. Ferreira, J. P., Huang, Z., Nomura, K., & Wang, J. (2024). *Potential Ozone Depletion From Satellite Demise During Atmospheric Reentry in the Era of Mega-Constellations.* Geophysical Research Letters, 51(11), e2024GL109280.
