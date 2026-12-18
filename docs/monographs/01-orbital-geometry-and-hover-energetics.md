# Monograph 01: Orbital Geometry of Multi-Trajectory Debris Remediation

**Subtitle:** Line-of-Nodes Stationing, Non-Keplerian Hover Energetics, $J_2$ Nodal Precession, and Resonant Phasing Architectures in Low Earth Orbit

**Series:** LEO Magnetic Swarm Research Monographs — Vol. 01  
**Project:** `CorelliaLab/debris1` (Foundations for Simulation v2)  
**Target Altitude Regime:** Low Earth Orbit ($h \in [400, 1200]\text{ km}$)

---

## Abstract

A central architectural proposal of our v1 orbital debris simulator (`debris1`) is that a swarm of agile, thruster-stabilized spacecraft—inspired by the Lockheed Martin Multiple Kill Vehicle (MKV-L) hover test bed—could station itself at the 3D intersection node of two or more debris trajectories of comparable orbital radius and pivot its ring attitude in place rather than translating across space to service each orbit sequentially. This monograph subjects that concept to rigorous astrodynamic analysis grounded in the active debris removal (ADR) literature. We derive the impulsive plane-change penalty that motivates shared-node operations, prove via the Tsiolkovsky rocket equation why continuous non-Keplerian stationary hovering in Low Earth Orbit (LEO) is energetically untenable ($\Delta v \approx 29.1\text{ km/s}$ per hour at $650\text{ km}$), and analyze how Earth's oblateness ($J_2$) causes inclined orbital planes to precess at different secular rates, steadily rotating any geometric line of nodes. Finally, we synthesize the peer-reviewed multi-target ADR literature (Edelbaum, Cerf, Izzo, Casalino, and Shen et al.) to present two physically realizable architectures that preserve the energy-saving spirit of shared-node remediation without violating orbital mechanics: (1) **$J_2$-exploiting drift-orbit transfers** and (2) **resonant phasing orbits** that periodically rendezvous with orbital nodes at near-zero continuous thrust. We conclude with exact governing equations and verification criteria for the v2 simulator.

---

## 1. Introduction & Motivation from the v1 Experiment

In the v1 `debris1` sandbox, two distinct multi-trajectory swarm routing policies were contrasted:

1. **Progressive Transit Mode:** The MKV-L drone ring completes debris remediation on Orbit $\alpha$, fires its divert thrusters to translate through three-dimensional space to Orbit $\beta$, and repeats sequentially.
2. **Intersection Node Mode:** Whenever two or more trajectories pass within a radial tolerance of a shared geometric crossing point $\mathbf{P}_{\text{node}}$, the swarm parks at $\mathbf{P}_{\text{node}}$ and smoothly reorients its normal vector $\hat{\mathbf{n}}$ between the unit tangent velocities $\hat{\mathbf{v}}_\alpha(\mathbf{P}_{\text{node}})$ and $\hat{\mathbf{v}}_\beta(\mathbf{P}_{\text{node}})$ using micro-RCS attitude pulses.

In our v1 scenario (`3. Shared Node Pivot`), two circular orbits at $h = 680\text{ km}$ with inclinations $i_\alpha = 24^\circ$ and $i_\beta = 68^\circ$ shared an ascending node at identical radius. Pivoting attitude in place registered a simulated propellant savings exceeding $90\%$ compared to cross-orbit relocation.

This intuition captures a **profound truth** of orbital mechanics—out-of-plane orbital transfers in LEO are extraordinarily expensive—while simultaneously concealing **three major physical realities** that dominate real ADR mission design:

1. **Non-Keplerian Hover Deficit:** A spacecraft cannot remain stationary at a fixed point in LEO without continuously cancelling local gravitational acceleration ($g \approx 8.07\text{ m/s}^2$ at $650\text{ km}$). Unlike the MKV-L 20-second hover demonstration at Edwards Air Force Base, continuous hovering in space rapidly consumes impossible propellant mass ratios.
2. **Relative Encounter Velocity at Crossing Nodes:** Even if a swarm orbits on a Keplerian path intersecting Orbit $\alpha$ and Orbit $\beta$ at $\mathbf{P}_{\text{node}}$, objects on different orbital planes crossing a shared node do so at hypervelocity relative speeds ($v_{\text{rel}} \sim 3\text{–}15\text{ km/s}$), not quasi-statically.
3. **$J_2$ Differential Nodal Precession:** Earth's equatorial bulge rotates the Right Ascension of the Ascending Node ($\Omega$) at a rate proportional to $\cos i$. Orbits with different inclinations ($24^\circ$ vs. $68^\circ$) experience different precession rates, meaning their line of nodes sweeps continuously across inertial space rather than staying anchored at a single "geostationary-like" point.

Understanding each of these effects mathematically separates toy orbital cartoons from flight-viable multi-target ADR mission architectures.

---

## 2. Two-Body Orbital Geometry and the Plane-Change Penalty

### 2.1 Reference LEO Kinematic Baseline

In the two-body central-force problem around Earth ($\mu_\oplus = 398{,}600.4418\text{ km}^3/\text{s}^2$, equatorial radius $R_\oplus = 6{,}378.137\text{ km}$), a circular orbit at altitude $h$ (geocentric radius $r = R_\oplus + h$) satisfies the vis-viva balance between centripetal acceleration and gravity:

$$v_c(r) = \sqrt{\frac{\mu_\oplus}{r}}, \qquad T(r) = 2\pi\sqrt{\frac{r^3}{\mu_\oplus}}, \qquad g(r) = \frac{\mu_\oplus}{r^2}$$

| Altitude $h$ (km) | Radius $r$ (km) | Circular Speed $v_c$ (km/s) | Period $T$ (min) | Local Gravity $g(r)$ (m/s²) |
| ---: | ---: | ---: | ---: | ---: |
| 400 | 6,778.1 | 7.669 | 92.56 | 8.676 |
| 600 | 6,978.1 | 7.558 | 96.69 | 8.186 |
| **650** | **7,028.1** | **7.531** | **97.73** | **8.070** |
| 800 | 7,178.1 | 7.452 | 100.87 | 7.736 |
| 1,000 | 7,378.1 | 7.350 | 105.12 | 7.322 |
| 1,200 | 7,578.1 | 7.252 | 109.42 | 6.941 |

Notice a counterintuitive fact that surprises newcomers to spaceflight: at $650\text{ km}$ altitude—well inside the peak orbital debris belt—Earth's gravitational acceleration is still **$82.3\%$ of sea-level gravity** ($8.070\text{ m/s}^2$ vs. $9.807\text{ m/s}^2$). Astronauts and satellites do not float because gravity is absent; they float because their $7.531\text{ km/s}$ tangential velocity keeps them in continuous free-fall around Earth's curvature.

### 2.2 Geometry of Intersecting Orbital Planes

Every Keplerian orbit lies in a plane passing through Earth's center of mass, uniquely specified by its unit specific angular momentum vector $\hat{\mathbf{h}} = (\mathbf{r} \times \mathbf{v}) / \|\mathbf{r} \times \mathbf{v}\|$. In Earth-Centered Inertial (ECI) coordinates, $\hat{\mathbf{h}}$ is determined by inclination $i$ and RAAN $\Omega$:

$$\hat{\mathbf{h}} = \begin{bmatrix} \sin i \sin\Omega \\ -\sin i \cos\Omega \\ \cos i \end{bmatrix}$$

Any two non-coplanar orbits $\alpha$ and $\beta$ intersect along a straight **line of mutual nodes** passing through Earth's center along unit direction:

$$\hat{\mathbf{u}}_{\text{node}} = \pm \frac{\hat{\mathbf{h}}_\alpha \times \hat{\mathbf{h}}_\beta}{\|\hat{\mathbf{h}}_\alpha \times \hat{\mathbf{h}}_\beta\|}$$

The dihedral angle $\theta$ between the two orbital planes satisfies the spherical law of cosines:

$$\cos\theta = \hat{\mathbf{h}}_\alpha \cdot \hat{\mathbf{h}}_\beta = \cos i_\alpha \cos i_\beta + \sin i_\alpha \sin i_\beta \cos(\Omega_\beta - \Omega_\alpha)$$

Along $+\hat{\mathbf{u}}_{\text{node}}$ and $-\hat{\mathbf{u}}_{\text{node}}$, orbit $\alpha$ has true radius $r_\alpha(\pm\hat{\mathbf{u}}_{\text{node}}) = \frac{p_\alpha}{1 + e_\alpha \cos\nu_\alpha}$ and orbit $\beta$ has $r_\beta(\pm\hat{\mathbf{u}}_{\text{node}}) = \frac{p_\beta}{1 + e_\beta \cos\nu_\beta}$. A true three-dimensional intersection exists if and only if $|r_\alpha - r_\beta| \approx 0$ at either mutual node—precisely the "similar enough radii" condition identified in our initial concept.

### 2.3 Impulsive vs. Low-Thrust Plane-Change Cost

To rotate a circular velocity vector $\mathbf{v}$ through plane angle $\theta$ at a mutual node without changing orbital radius requires an instantaneous vector change $\Delta\mathbf{v} = \mathbf{v}_\beta - \mathbf{v}_\alpha$ of magnitude (Vallado, 2013):

$$\Delta v_{\text{imp}} = 2 v_c \sin\!\left(\frac{\theta}{2}\right)$$

For continuous low-thrust electric propulsion spiraling between inclined circular orbits of equal radius, Edelbaum (1961) derived the classic closed-form minimum-fuel transfer cost (later refined via Pontryagin's Maximum Principle by Kéchichian, 1997):

$$\Delta v_{\text{Edelbaum}} = \frac{\pi}{2} v_c \theta \quad (\text{small } \theta \text{ approximation for pure inclination change: } \Delta v = \frac{\pi}{2} v_c \Delta i)$$

which is a factor of $\pi / 2 \approx 1.571$ *higher* in $\Delta v$ than a single impulsive burn at the node (because thrust is spread away from the optimal nodal crossings), though its vastly higher specific impulse ($I_{\text{sp}} \approx 1800\text{–}3000\text{ s}$ vs. $320\text{ s}$ for hypergolic bipropellants) drastically lowers propellant mass fraction via the Tsiolkovsky rocket equation:

$$\text{PMF} = \frac{m_p}{m_0} = 1 - \exp\!\left(-\frac{\Delta v}{g_0 I_{\text{sp}}}\right)$$

| Plane Angle $\theta$ (deg) | Impulsive $\Delta v$ at $650\text{ km}$ (km/s) | Chemical Biprop PMF ($I_{\text{sp}} = 320\text{ s}$) | Hall Electric PMF ($I_{\text{sp}} = 1800\text{ s}$) | Crossing Relative Speed $v_{\text{rel}}$ (km/s) |
| ---: | ---: | ---: | ---: | ---: |
| 1° | 0.131 | 4.1% | 0.7% | 0.131 |
| 5° | 0.657 | 18.9% | 3.7% | 0.657 |
| 10° | 1.313 | 34.2% | 7.2% | 1.313 |
| **20°** | **2.615** | **56.5%** | **13.8%** | **2.615** |
| 30° | 3.898 | 71.1% | 19.8% | 3.898 |
| 45° | 5.764 | 84.1% | 27.9% | 5.764 |
| 60° | 7.531 | 90.9% | 34.7% | 7.531 |
| 90° | 10.650 | 96.6% | 45.3% | 10.650 |

**Key Takeaway:** Changing inclination by just $20^\circ$ at $650\text{ km}$ requires $2.615\text{ km/s}$—more than half the total launch mass of a chemical servicer—and changing by $60^\circ$ equals the entire circular orbital velocity ($7.531\text{ km/s}$, $>90\%$ chemical propellant). This single table explains why **avoiding direct impulsive plane changes is the #1 architectural driver in every multi-target ADR study in the literature** (Cerf, 2013; Izzo et al., 2015; Shen et al., 2018; Bang & Ahn, 2019).

---

## 3. Energetics of Non-Keplerian Stationary Hovering in LEO

Our v1 concept drew inspiration from the December 2, 2008 free-flight hover test of Lockheed Martin's MKV-L at Edwards Air Force Base, where four radial divert thrusters and corner RCS valves held the vehicle suspended against $1\,g$ gravity for ~20–30 seconds while tracking a surrogate target. It is tempting to imagine deploying a ring of MKV-L drones to hover at a fixed point—or "geostationary-like" point—in LEO while debris orbits pass through the aperture.

### 3.1 Why "Geostationary" Only Exists at $35{,}786\text{ km}$

A true **geostationary orbit (GEO)** is a Keplerian circular equatorial orbit whose orbital period exactly matches Earth's sidereal rotation period ($T_{\text{sid}} = 86{,}164.1\text{ s}$):

$$r_{\text{GEO}} = \left(\frac{\mu_\oplus T_{\text{sid}}^2}{4\pi^2}\right)^{1/3} = 42{,}164.2\text{ km} \implies h_{\text{GEO}} = 35{,}786.0\text{ km}$$

At $h = 650\text{ km}$, maintaining a point stationary in ECI (zero inertial velocity) or stationary above a fixed ground longitude (corotating at $\omega_\oplus r \approx 0.512\text{ km/s}$, requiring centripetal acceleration only $\omega_\oplus^2 r \approx 0.037\text{ m/s}^2$) leaves essentially the entire local gravitational acceleration uncancelled:

$$a_{\text{hover}} = g(r) - \omega_\oplus^2 r \cos^2\phi \approx 8.03\text{ to }8.07\text{ m/s}^2$$

### 3.2 Propellant Mass Ratio Catastrophe

Maintaining continuous thrust $T = m a_{\text{hover}}$ for duration $\Delta t$ integrates to an effective gravity-loss velocity increment:

$$\Delta v_{\text{hover}}(\Delta t) = a_{\text{hover}} \Delta t, \qquad \frac{m_0}{m_f} = \exp\!\left(\frac{a_{\text{hover}} \Delta t}{g_0 I_{\text{sp}}}\right)$$

| Hover Duration $\Delta t$ at $650\text{ km}$ | Cumulative $\Delta v_{\text{hover}}$ (km/s) | Chemical Mass Ratio ($I_{\text{sp}} = 320\text{ s}$) | Electric Mass Ratio ($I_{\text{sp}} = 1800\text{ s}$)* | Feasibility |
| ---: | ---: | ---: | ---: | :--- |
| 1.0 min | 0.484 | 1.17 | 1.03* | Feasible only as brief chemical divert |
| 5.0 min | 2.421 | 2.16 | 1.15* | Consumes >53% wet mass (chemical) |
| 10.0 min | 4.842 | 4.68 | 1.32* | Marginal even for single-stage tanker |
| 15.0 min | 7.263 | 10.12 | 1.51* | >90% propellant fraction |
| 30.0 min | 14.525 | 102.4 | 2.28* | Physically impossible (single-stage chemical) |
| 60.0 min | 29.051 | $1.05 \times 10^4$ | 5.19* | Impossible |
| **1 LEO Orbit (97.7 min)** | **47.305** | **$3.52 \times 10^6$** | **14.58*** | **Strictly impossible** |

*\*Note on Electric Propulsion:* Even though an idealized $1800\text{ s}$ Hall thruster shows a smaller theoretical mass ratio at 30 minutes, electric thrusters produce thrust-to-weight ratios of $T/W \sim 10^{-4}\text{–}10^{-3}$ (e.g., $0.2\text{ N}$ for a $300\text{ kg}$ spacecraft = $6.7 \times 10^{-4}\text{ m/s}^2$), which is **four orders of magnitude too weak** to oppose $8.07\text{ m/s}^2$ of gravity! Non-Keplerian displaced orbits studied in the literature (e.g., solar-sail displaced orbits by McInnes, 1999; Heiligers et al., 2012) operate only in weak-gravity heliocentric or high-altitude regimes where continuous low acceleration ($10^{-4}\text{–}10^{-3}\text{ m/s}^2$) is comparable to local gravity gradients—never at $650\text{ km}$ LEO.

**Engineering Verdict on Hovering:** The MKV-L propulsion bus is a **short-duration divert-and-attitude-control vehicle** designed for ~10–30 seconds of high-G terminal maneuvering, not continuous orbital stationing. Any viable LEO drone swarm **must itself remain on a free-falling Keplerian (or weakly perturbed) orbit**!

---

## 4. $J_2$ Oblateness and Secular Nodal Drift

Once the swarm is placed on a real LEO orbit, Earth's non-spherical gravitational potential—dominated by the second zonal harmonic $J_2 = 1.08262668 \times 10^{-3}$—becomes both a **complication for fixed-node concepts** and a **powerful propellant-saving ally** for multi-target ADR.

### 4.1 Secular Precession Equations

Averaging Lagrange's planetary equations over one orbital revolution yields the secular drift rates of RAAN ($\Omega$) and argument of periapsis ($\omega$) (Vallado, 2013):

$$\dot{\Omega} = -\frac{3}{2} n J_2 \left(\frac{R_\oplus}{a(1-e^2)}\right)^2 \cos i$$

$$\dot{\omega} = \frac{3}{4} n J_2 \left(\frac{R_\oplus}{a(1-e^2)}\right)^2 \left(5\cos^2 i - 1\right)$$

where $n = \sqrt{\mu_\oplus / a^3}$ is the mean motion.

### 4.2 Impact on Multi-Orbit Intersections

Consider our v1 Scenario 3 (`Shared Node Pivot`), where Orbit $\alpha$ ($i_\alpha = 24^\circ$) and Orbit $\beta$ ($i_\beta = 68^\circ$) both orbit at $h = 650\text{ km}$. Evaluating $\dot{\Omega}$ reveals:

| Inclination $i$ (deg) | $\dot{\Omega}$ at $650\text{ km}$ (deg/day) | $\dot{\Omega}$ at $550\text{ km}$ (deg/day) | Differential Drift $\Delta\dot{\Omega}$ (deg/day) | Time to Align $\Delta\Omega = 30^\circ$ (days) |
| ---: | ---: | ---: | ---: | ---: |
| 24.0° | $-6.481$ | $-6.815$ | $-0.333$ | 90.0 |
| 53.0° (Starlink shell) | $-4.270$ | $-4.489$ | $-0.220$ | 136.6 |
| 68.0° | $-2.658$ | $-2.794$ | $-0.137$ | 219.5 |
| 82.0° (Cosmos/Meteor) | $-0.987$ | $-1.038$ | $-0.051$ | 590.7 |
| 86.0° (Iridium/GTOC9) | $-0.495$ | $-0.520$ | $-0.025$ | 1,178.5 |
| 98.0° (Sun-Synchronous) | $+0.987$ | $+1.038$ | $+0.051$ | 590.7 |

Two critical insights emerge immediately:

1. **Moving Intersection Nodes:** Because Orbit $\alpha$ ($24^\circ$) regresses at $-6.481^\circ/\text{day}$ while Orbit $\beta$ ($68^\circ$) regresses at $-2.658^\circ/\text{day}$, their relative RAAN separates by **$3.823^\circ/\text{day}$**. The mutual line of nodes $\hat{\mathbf{u}}_{\text{node}}(t)$ does not stay fixed in space—it sweeps continuously in longitude and latitude!
2. **$J_2$-Assisted Drift Transfers (The Literature Standard for Multi-Target ADR):** Conversely, when debris clusters occupy **similar inclinations** (which real LEO debris heavily does! Over 70% of catalogued LEO mass concentrates in narrow inclination bands around $81\text{–}83^\circ$, $97\text{–}99^\circ$ SSO, $74^\circ$, and $53^\circ$), a servicer spacecraft can avoid paying thousands of m/s for RAAN plane changes by executing a **three-phase $J_2$ drift transfer** (Cerf, 2013; Izzo et al., 2015; Shen et al., 2018; Bang & Ahn, 2019):
   - **Phase 1:** Execute a small coplanar Hohmann burn to lower (or raise) altitude into a drift orbit (e.g., $650 \to 550\text{ km}$, $\Delta v_1 = 54.2\text{ m/s}$).
   - **Phase 2:** Coast in the drift orbit while Earth's $J_2$ torque rotates the chaser's RAAN faster than the target's until $\Omega_{\text{chaser}} = \Omega_{\text{target}}$ (paying **zero propellant** for the plane rotation!).
   - **Phase 3:** Execute the return Hohmann burn ($550 \to 650\text{ km}$, $\Delta v_2 = 54.2\text{ m/s}$).

The total round-trip transfer cost is just **$108.3\text{ m/s}$**—a **$95.9\%$ fuel reduction** compared to an impulsive $20^\circ$ plane change ($2{,}615\text{ m/s}$)! In the 9th Global Trajectory Optimization Competition (GTOC 9, the "Kessler Run" benchmark formulated by ESA's Advanced Concepts Team; Izzo & Martens, 2018), teams scheduled removals of 123 Sun-synchronous debris objects across varying RAANs almost exclusively by surfing differential $J_2$ nodal drift orbits—bringing total campaign $\Delta v$ down to $\sim 150\text{–}250\text{ m/s}$ per target (Bang & Ahn, 2019).

---

## 5. Physically Viable Alternatives to Stationary Node Hovering

If the drone swarm cannot hover stationary at $\mathbf{P}_{\text{node}}$ in LEO, how can we rescue the user's brilliant geometric insight—servicing multiple orbits or repeated passes with minimal translational propellant? Astrodynamics offers **two flight-viable architectures**:

### 5.1 Architecture A: Resonant Phasing Orbits (Repeated Periodic Node Encounters)

Instead of hovering at $\mathbf{P}_{\text{node}}$, place the drone swarm on a Keplerian orbit whose semi-major axis $a_s$ is tuned to a rational **orbital resonance** $p:q$ with the debris orbit $a_d$:

$$\frac{T_s}{T_d} = \left(\frac{a_s}{a_d}\right)^{3/2} = \frac{p}{q} \implies a_s = a_d \left(\frac{p}{q}\right)^{2/3}$$

- For example, if $a_d = 7028.1\text{ km}$ ($h = 650\text{ km}$, $T_d = 97.73\text{ min}$) and the swarm orbits at a slightly elliptical $q=9, p=10$ resonant orbit (apogee at $a_d$, perigee lowered so $T_s = \frac{9}{10} T_d$), the swarm naturally re-encounters the exact same debris stream at apogee every 9 debris orbits with **zero hover propellant**.
- However, a crucial kinematic limitation remains: if the swarm's orbit is inclined relative to the debris orbit (so it can visit Orbit $\alpha$ and Orbit $\beta$ at their mutual node), the encounter occurs at **hypervelocity** ($v_{\text{rel}} = 2 v_c \sin(\theta/2) \sim \text{km/s}$), giving only **milliseconds** of physical interaction time per pass (see Monograph 03).
- Therefore, resonant phasing orbits are ideal for **co-planar or near-co-planar** phasing (e.g., visiting successive fragments distributed in mean anomaly along the same debris ring, where $v_{\text{rel}} \sim 10\text{–}150\text{ m/s}$), or for **pulsed laser / directed-energy flyby platforms** that operate at kilometer standoff ranges—not for close-range mechanical or low-force magnetic capture across large inclination gaps.

### 5.2 Architecture B: Inclination-Clustered $J_2$ Drift Swarms (The Optimal Multi-Target ADR Pattern)

The peer-reviewed multi-target ADR literature (Cerf, 2013; Shen et al., 2018; Bang & Ahn, 2019) converges on a clean fleet decomposition:
1. Partition the LEO debris population into **inclination shells** (e.g., $98^\circ$ SSO, $82^\circ$, $74^\circ$, $53^\circ$). Never expend propellant jumping between disparate inclinations.
2. Deploy one dedicated servicer or drone swarm per major inclination shell.
3. Within a shell, sequence debris targets via a **Time-Dependent Traveling Salesman / Vehicle Routing Problem with Profits (TD-VRPP)** that exploits natural $J_2$ differential nodal drift to match RAANs sequentially at minimal $\Delta v$.
4. Once co-orbital with a target debris object or dense fragmentation ring ($\Delta i \approx 0, \Delta\Omega \approx 0$), the MKV-L inspired drone formation conducts **prolonged co-orbital proximity operations** (hours to days at $v_{\text{rel}} \approx 0$), where small electromagnetic, electrostatic, or mechanical forces accumulate meaningful impulse.

---

## 6. Direct Mathematical Specifications for Simulator v2

To bring the v2 Three.js simulator into alignment with orbital mechanics while preserving intuitive visual exploration, Monograph 01 specifies the following upgrades to [`src/sim/physics.ts`](file:///home/antigravity/CorelliaLab/debris1/src/sim/physics.ts) and [`src/sim/orbitalMath.ts`](file:///home/antigravity/CorelliaLab/debris1/src/sim/orbitalMath.ts):

1. **Add $J_2$ Gravitational Perturbation Acceleration to the RK4 Integrator:**
   $$\mathbf{a}_{J_2}(\mathbf{r}) = -\frac{3}{2} \frac{J_2 \mu_\oplus R_\oplus^2}{r^5} \begin{bmatrix} x \left(1 - 5\frac{y^2}{r^2}\right) \\ y \left(3 - 5\frac{y^2}{r^2}\right) \\ z \left(1 - 5\frac{y^2}{r^2}\right) \end{bmatrix}$$
   *(Note: Three.js uses Y-up coordinates, so polar coordinate $z_{\text{ECI}}$ maps to Three.js $y$!)* Allow toggling `J2 Perturbation` ON/OFF (with optional accelerated $J_2$ visualization mode) so users can watch two inclined orbits' shared node precess in real time and test $J_2$ drift-orbit RAAN matching.
2. **Replace "Magic Stationary Hover" with Three Explicit Swarm Flight Modes:**
   - **Co-Orbital Formation Flight (Physically Realistic Default):** The drone swarm orbits Earth under the exact same Newtonian + $J_2$ gravity as the debris, matching the debris cloud's orbital plane and maneuvering with real relative Clohessy-Wiltshire / Hill dynamics.
   - **Resonant Phasing Orbit Mode:** The swarm flies on a $p:q$ resonant Keplerian orbit intersecting the node periodically, displaying true encounter duration $\Delta t_{\text{enc}} = 2 R_{\text{ring}} / v_{\text{rel}}$ and true flyby speed $v_{\text{rel}}$.
   - **Non-Keplerian Hover Mode (Educational Sandbox Toggle):** Retains the v1 stationary node option *explicitly paired with a live Gravity-Loss Fuel Burn Gauge* ($\dot{\Delta v} = g(r) \approx 8.07\text{ m/s}^2$) and Tsiolkovsky wet-mass depletion bar so users immediately witness why hovering exhausts a chemical tank within minutes!
3. **Track Real Tsiolkovsky Propellant Mass Budget:** Replace the heuristic `swarmDeltaVMs` counter with exact mass integration $\Delta m_p = m(t)(1 - e^{-\Delta v / (g_0 I_{\text{sp}})})$, selectable between Chemical Hypergolic ($I_{\text{sp}} = 320\text{ s}$) and Hall Electric ($I_{\text{sp}} = 1800\text{ s}$).

---

## 7. References

1. **Bang, J., & Ahn, J. (2019).** "Multitarget Rendezvous for Active Debris Removal Using Multiple Spacecraft." *Journal of Spacecraft and Rockets*, 56(4), 1237–1247. DOI: `10.2514/1.A34344`.
2. **Cerf, M. (2013).** "Multiple Space Debris Collecting Mission—Debris Selection and Trajectory Optimization." *Journal of Optimization Theory and Applications*, 156(3), 761–796. DOI: `10.1007/s10957-012-0130-6`.
3. **Edelbaum, T. N. (1961).** "Propulsion Requirements for Controllable Satellites." *ARS Journal*, 31(8), 1079–1089. DOI: `10.2514/8.5723`.
4. **Heiligers, J., Ceriotti, M., McInnes, C. R., & Biggs, J. D. (2012).** "Displaced Geostationary Orbit Design Using Hybrid Sail Propulsion." *Journal of Guidance, Control, and Dynamics*, 34(6), 1852–1866.
5. **Izzo, D., Getzner, I., Hennes, D., & Simões, L. F. (2015).** "Evolving Solutions to TSP Variants for Active Space Debris Removal." *Proceedings of the Genetic and Evolutionary Computation Conference (GECCO)*, 1207–1214.
6. **Izzo, D., & Martens, M. (2018).** "The Kessler Run: On the Design of the GTOC9 Challenge." *Acta Futura*, 11, 11–24.
7. **Kéchichian, J. A. (1997).** "Reformulation of Edelbaum's Low-Thrust Transfer Problem Using Optimal Control Theory." *Journal of Guidance, Control, and Dynamics*, 20(5), 988–994.
8. **McInnes, C. R. (1999).** *Solar Sailing: Technology, Dynamics and Mission Applications*. Springer-Praxis.
9. **Shen, H.-X., Zhang, T.-J., Casalino, L., & Pastrone, D. (2018).** "Optimization of Active Debris Removal Missions with Multiple Targets." *Journal of Spacecraft and Rockets*, 55(1), 181–189. DOI: `10.2514/1.A33883`.
10. **Vallado, D. A. (2013).** *Fundamentals of Astrodynamics and Applications* (4th ed.). Microcosm Press / Springer.
