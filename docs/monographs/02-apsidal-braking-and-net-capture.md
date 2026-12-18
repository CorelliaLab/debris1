# Monograph 02: Apsidal Mechanics of Impulsive Braking and Hypervelocity Net Capture

**Subtitle:** Why Single-Point Retrograde Braking Collapses Perigee Rather Than Stopping Orbital Debris, Co-Orbital Rendezvous Staging, and Tether-Net Capture Dynamics

**Series:** LEO Magnetic Swarm Research Monographs — Vol. 02  
**Project:** `CorelliaLab/debris1` (Foundations for Simulation v2)  
**Target Regime:** Low Earth Orbit ($h \in [400, 1200]\text{ km}$)

---

## Abstract

A core operational sequence proposed in our v1 experiment was to first collimate a metallic debris field into a tight stream, then apply small retrograde magnetic impulses across successive orbital passes until the debris slowed down enough to be caught cleanly by a capture net without obliterating the mesh. In this monograph, we prove analytically why **Keplerian apsidal mechanics prohibits slowing an orbiting body down to low inertial speed via single-point retrograde pulses**: from a $650\text{ km}$ circular LEO orbit ($v_0 = 7.531\text{ km/s}$), a cumulative retrograde impulse of just $149\text{ m/s}$ ($1.97\%$ of orbital speed) drops opposite-side perigee to the $120\text{ km}$ atmospheric entry interface—while *increasing* perigee velocity to $7.981\text{ km/s}$! We analyze the kinetic energy barrier of woven capture nets (Dyneema, Vectran, Technora), review the peer-reviewed tether-net contact dynamics literature (Botta, Sharf, & Misra, 2016–2020; Shan, Guo, & Gill, 2016) and the landmark in-orbit flight results of the **RemoveDEBRIS** mission (Forshaw et al., 2016, 2017; Aglietti et al., 2020), and show why all real space capture nets operate in **co-orbital rendezvous** ($v_{\text{rel}} \sim 0.5\text{–}3\text{ m/s}$) rather than stationary interception. Finally, we specify how v2 should model true two-burn staging, Clohessy-Wiltshire relative rendezvous, and spring-damper net compliance with realistic breach mechanics and secondary fragmentation risk.

---

## 1. The Orbital Braking Paradox

In terrestrial intuition—a train passing through a magnetic eddy-current brake on a flat track—applying a small reverse force on each pass steadily lowers the object's speed toward zero ($v \to 0$) while keeping it on the same track. In a Newtonian inverse-square gravitational field, **braking does the exact opposite of keeping an object on the same track** and produces a famous astrodynamic paradox:

> **The Orbital Braking Paradox:** Removing kinetic energy from an orbiting body causes it to fall deeper into Earth's gravity well, converting gravitational potential energy into kinetic energy such that its **average orbital speed actually increases**.

### 1.1 Exact Derivation from Vis-Viva and Conservation of Angular Momentum

Consider a debris fragment initially on a circular orbit of radius $r_0 = R_\oplus + h_0$ with circular speed $v_0 = \sqrt{\mu_\oplus / r_0}$. Suppose an electromagnetic ring stationed at true anomaly $\nu = 180^\circ$ applies a cumulative retrograde velocity decrement $\Delta v > 0$ purely anti-parallel to $\mathbf{v}_0$, reducing speed instantaneously at that point to $v_a = v_0 - \Delta v$.

Because the velocity vector remains purely horizontal ($\mathbf{r}_0 \cdot \mathbf{v}_a = 0$) and $v_a < v_0$, the burn location $r_0$ immediately becomes the **apogee** ($r_a = r_0$) of a new elliptical orbit! Its new specific mechanical energy $\varepsilon$ and semi-major axis $a$ are:

$$\varepsilon = \frac{v_a^2}{2} - \frac{\mu_\oplus}{r_0} = -\frac{\mu_\oplus}{2a} \implies a = \frac{r_0}{2 - \left(1 - \frac{\Delta v}{v_0}\right)^2}$$

Since $r_a + r_p = 2a$, the new **perigee radius** $r_p$ on the opposite side of Earth ($180^\circ$ away from the drone ring) drops to:

$$r_p = 2a - r_0 = r_0 \left[ \frac{\left(1 - \frac{\Delta v}{v_0}\right)^2}{2 - \left(1 - \frac{\Delta v}{v_0}\right)^2} \right]$$

By conservation of specific angular momentum $h = r_a v_a = r_p v_p$, the velocity at perigee rises to:

$$v_p = v_a \frac{r_a}{r_p} = v_0 \frac{2 - \left(1 - \frac{\Delta v}{v_0}\right)^2}{1 - \frac{\Delta v}{v_0}} > v_0$$

### 1.2 Quantitative Collapse of a $650\text{ km}$ Orbit Under Retrograde Braking

Evaluating these exact equations for a debris fragment starting at $h_0 = 650\text{ km}$ ($r_0 = 7{,}028.1\text{ km}$, $v_0 = 7.531\text{ km/s}$) yields a striking result:

| Cumulative Retrograde $\Delta v$ (m/s) | Fraction of Orbital Speed $\Delta v / v_0$ | New Semi-Major Axis $a$ (km) | Speed at Ring $v_a$ (km/s) | Opposite Perigee Altitude $h_p$ (km) | Perigee Speed $v_p$ (km/s) | Physical Outcome |
| ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| 0 | 0.00% | 7,028.1 | 7.531 | 650.0 | 7.531 | Nominal circular orbit |
| 25 | 0.33% | 6,981.9 | 7.506 | 557.4 | 7.606 | Slight elliptical dip |
| 50 | 0.66% | 6,936.3 | 7.481 | 466.4 | 7.682 | Perigee enters upper thermosphere |
| 100 | 1.33% | 6,847.5 | 7.431 | 288.7 | 7.834 | Rapid drag decay (days–weeks) |
| **149** | **1.98%** | **6,763.3** | **7.382** | **120.0** | **7.984** | **Thermal re-entry interface reached!** |
| **170** | **2.26%** | **6,727.8** | **7.361** | **50.0** | **8.049** | **Direct controlled atmospheric plunge** |
| 250 | 3.32% | 6,597.4 | 7.281 | $-211.5$ | 8.298 | Ballistic sub-orbital surface intercept |
| 500 | 6.64% | 6,228.5 | 7.031 | $-949.2$ | 9.102 | Steep hypersonic re-entry |
| 1,000 | 13.28% | 5,631.8 | 6.531 | $-2{,}142.7$ | 10.837 | Extreme ballistic impact |

**The Crucial Insight:** Before a single-point retrograde magnetic brake can reduce orbital speed at the ring by even **$2\%$** (from $7.531\text{ km/s}$ to $7.382\text{ km/s}$), the debris has already plunged into Earth's atmosphere half an orbit away! You can *never* use repeated single-point retrograde impulses to gently decelerate a LEO object down to $v \sim 50\text{ m/s}$ for a stationary capture net. Any debris that loses $>150\text{ m/s}$ at $650\text{ km}$ is already de-orbiting—which explains why atmospheric de-orbit is so extraordinarily cheap in $\Delta v$ (Monograph 04), and why **net capture must be formulated in relative co-orbital velocity, not inertial velocity**.

### 1.3 Sensitivity Across LEO Altitudes

Even at the very top of LEO ($1{,}200\text{ km}$), the de-orbit threshold remains less than $4\%$ of orbital speed:

| Initial Circular Altitude $h_0$ (km) | Orbital Speed $v_0$ (km/s) | $\Delta v$ to Drop Perigee to $120\text{ km}$ (m/s) | $\Delta v$ to Controlled Re-entry $50\text{ km}$ (m/s) | $\Delta v / v_0$ to Re-enter |
| ---: | ---: | ---: | ---: | ---: |
| 400 | 7.669 | 81.3 | 102.3 | 1.06% |
| 600 | 7.558 | 135.8 | 156.7 | 1.80% |
| 650 | 7.531 | 149.0 | 169.8 | 1.98% |
| 800 | 7.452 | 187.6 | 208.3 | 2.52% |
| 1,000 | 7.350 | 236.9 | 257.4 | 3.22% |
| 1,200 | 7.252 | 283.8 | 304.1 | 3.91% |

---

## 2. Hypervelocity Impact Energetics vs. Woven Capture Nets

Why is matching orbital velocity so strictly mandatory before deploying a capture net? Because kinetic energy scales quadratically with relative velocity ($E_k = \frac{1}{2} m v_{\text{rel}}^2$), whereas even the strongest engineered polymer fibers have finite specific strain energy to failure.

### 2.1 Specific Energy Absorption of Aerospace Net Fibers

Flight-qualified space tether nets (such as those tested on **RemoveDEBRIS** and designed for **ESA e.Deorbit**) use ultra-high-molecular-weight polyethylene (**UHMWPE / Dyneema**), liquid-crystal polymer (**Vectran**), or para-aramid (**Technora / Kevlar-49**). Under quasi-static tensile loading, the maximum elastic strain energy absorbed per unit mass of fiber prior to rupture is:

$$e_{\text{max}} = \frac{\sigma_{\text{ult}}^2}{2 E \rho} \quad \text{(linear elastic upper bound)}$$

| Fiber Material | Tensile Strength $\sigma_{\text{ult}}$ (GPa) | Modulus $E$ (GPa) | Density $\rho$ (kg/m³) | Strain to Failure $\varepsilon_f$ | Specific Energy to Rupture $e_{\text{max}}$ (kJ/kg) |
| :--- | ---: | ---: | ---: | ---: | ---: |
| **Kevlar-49** (para-aramid) | 3.0 | 112 | 1,440 | 2.4% | ~28 kJ/kg |
| **Technora** (used on RemoveDEBRIS) | 3.4 | 74 | 1,390 | 4.6% | ~56 kJ/kg |
| **Vectran** (LCP) | 3.2 | 75 | 1,410 | 3.8% | ~48 kJ/kg |
| **Dyneema SK78** (UHMWPE) | 3.5 | 115 | 970 | 3.5% | ~55 kJ/kg |

In hypervelocity impacts, however, the shock stress wave cannot even propagate along the yarn fast enough to mobilize the full net mass! Above the material's **Cunniff critical impact velocity** (typically $v_{\text{crit}} \sim 600\text{–}900\text{ m/s}$ for UHMWPE/aramid yarns), the projectile shears cleanly through individual threads locally like a bullet through tissue paper—depositing energy only into the tiny gram-scale strand directly in its path rather than stretching the whole net.

### 2.2 Relative Impact Velocity Envelope for a $1\text{ kg}$ Debris Fragment

| Relative Velocity $v_{\text{rel}}$ (m/s) | Impact Energy for $1\text{ kg}$ Debris | Equivalent TNT Mass | Net Structural Outcome (Typical $0.5\text{–}2\text{ kg}$ Technora Net) |
| ---: | ---: | ---: | :--- |
| **1 m/s** | **0.5 J** | $0.0001\text{ g}$ | **Ideal co-orbital capture** (RemoveDEBRIS flight regime) |
| **5 m/s** | **12.5 J** | $0.003\text{ g}$ | Safe capture with modest tether compliance & winch damping |
| **20 m/s** | **200 J** | $0.048\text{ g}$ | High tether rebound risk; potential tumbling snag/bounce |
| **50 m/s** | **1.25 kJ** | $0.30\text{ g}$ | Localized strand shear if edges are sharp; severe chaser recoil |
| **180 m/s** | **16.2 kJ** | $3.87\text{ g}$ | Exceeds local single-strand energy capacity — **net tear / breach** |
| **500 m/s** | **125 kJ** | $29.9\text{ g}$ | Instant perforation; secondary debris shedding possible |
| **1,000 m/s** | **500 kJ** | $120\text{ g}$ | Hypervelocity shred; net destroyed without braking target |
| **7,500 m/s** | **28,125 kJ (28.1 MJ)** | **$6.72\text{ kg}$ TNT** | **Catastrophic plasma vaporization & Kessler fragmentation cloud** |

**Key Engineering Lesson:** Even our v1 simulator's safe net threshold ($180\text{ m/s}$) is roughly **100× faster than actual flight-proven space net capture speeds**! In real orbital mechanics, nets do not act as high-speed "catcher's mitts" against crossing orbits; they act as **soft, compliant enveloping bags deployed after the chaser has already matched the target's orbital velocity to within $\sim 0.1\text{–}2\text{ m/s}$**.

---

## 3. What the Literature & Flight Heritage Say About Tether-Net Capture

Space net capture is one of the highest-Technology-Readiness-Level (TRL) ADR capture methods specifically because it tolerates residual target spin and uncertain geometry without requiring precision robotic grappling fixtures (Shan, Guo, & Gill, 2016).

### 3.1 Flight Heritage: The RemoveDEBRIS In-Orbit Demonstration (2018)

Led by the Surrey Space Centre and Airbus, the **RemoveDEBRIS** mission conducted the world's first in-orbit net capture experiment on **September 16, 2018** at ~$400\text{ km}$ LEO (Forshaw et al., 2016, 2017; Aglietti et al., 2020):

- **Target:** A 2U CubeSat surrogate (`DebrisSat-1`) ejected from the chaser with an inflatable structure expanding it to ~$1\text{ m}$ diameter, drifting away at a controlled relative velocity of only **$\sim 0.05\text{–}0.1\text{ m/s}$**.
- **Capture Net:** A $5\text{ m}$ diameter woven **Technora** mesh deployed by six corner corner-weights (bullets) fired via compressed-gas thrusters at **$\sim 1.5\text{–}2.5\text{ m/s}$** from a standoff distance of ~$7\text{ m}$.
- **Closing Mechanism:** As the corner weights wrapped around the target due to residual angular momentum and spring-motor winches, the net mouth cinched closed cleanly around the spinning surrogate without generating secondary debris, and the encapsulated target decayed naturally within months.

### 3.2 Contact Dynamics, Rebound, and Post-Capture Towing (Botta, Sharf, & Misra)

Extensive multibody dynamic modeling using lumped-parameter mass-spring-damper meshes and Vortex Dynamics by Botta, Sharf, and Misra (2016, 2017, 2020) uncovered four subtle failure modes critical to realistic simulation:

1. **Elastic Rebound ("Trampoline Effect"):** Without an active perimeter closing mechanism (a cinching drawstring actuated by corner masses or tether spooling; Botta, Miles, & Sharf, 2020), an un-cinched net rebounds off a rigid target within seconds, releasing the debris with altered spin.
2. **Tether Whip and Slack-Taut Snap Loads:** During post-capture de-orbit towing, if the tether connecting the chaser to the netted debris goes slack and snaps taut, impulsive tension spikes can either sever the tether or yank the debris back toward the chaser (requiring constant-tension winch control or low-thrust continuous towing).
3. **Angular Momentum Coupling:** Capturing a rapidly tumbling upper stage (e.g., Envisat at $3.5^\circ/\text{s}$ or spent Zenit stages at $>10^\circ/\text{s}$) twists the tether rapidly, motivating **pre-capture contactless detumbling** (Monograph 03) before net firing!
4. **Secondary Fragmentation Risk:** Recent studies (e.g., MDPI *Aerospace* 2024 analysis of secondary debris from net capture) caution that high-energy corner-weight impacts against brittle solar arrays or degraded multi-layer insulation (MLI) can shed paint chips and millimeter fragments if closing velocities exceed a few meters per second.

### 3.3 Why Collimation Still Matters—When Reframed Around Co-Orbital Swarms

Does the failure of stationary retrograde net braking invalidate the user's "collimation + net capture" idea? **No—it sharpens it into a physically coherent two-stage architecture!**

Consider a **fragmentation cloud** (e.g., a recent collision or explosion belt where dozens of small metallic fragments share nearly the same orbital plane and semi-major axis, differing by $\Delta v_{\text{disp}} \sim 5\text{–}50\text{ m/s}$):
- A **co-orbiting collector fleet** matches the cloud's mean orbital velocity ($v_{\text{rel,mean}} \approx 0$).
- Within the local **Hill / Clohessy-Wiltshire (CW)** rotating reference frame, individual fragments exhibit small relative dispersion velocities ($\Delta v \sim 1\text{–}30\text{ m/s}$) and epicyclic relative drift ellipses.
- Here, damping *relative velocity dispersion* ($\Delta v_{\text{disp}} \to 0$) and pinching cross-track spread DOES keep every fragment safely in orbit while shrinking their relative impact energy down into the safe **$1\text{–}5\text{ m/s}$** net-capture envelope!

---

## 4. Relative Motion Physics: Clohessy-Wiltshire Co-Orbital Rendezvous

For a collector net and drone swarm co-orbiting near a reference circular orbit of mean motion $n = \sqrt{\mu_\oplus / a_0^3}$, relative position $(x, y, z)$ in the Local-Vertical Local-Horizontal (LVLH) frame ($x$ radial outward, $y$ along-track prograde, $z$ cross-track normal) obeys the linearized **Clohessy-Wiltshire (Hill) equations**:

$$\ddot{x} - 2n\dot{y} - 3n^2 x = a_x$$
$$\ddot{y} + 2n\dot{x} = a_y$$
$$\ddot{z} + n^2 z = a_z$$

Notice the Coriolis coupling terms ($-2n\dot{y}$ and $+2n\dot{x}$):
- Firing **retrograde** ($a_y < 0$) in LVLH initially pushes a fragment backward, which drops it to a lower radius ($x < 0$), which **causes it to speed up and overtake the collector ahead in $+y$**!
- Conversely, firing **prograde** ($a_y > 0$) lifts a fragment to a higher orbit ($x > 0$), causing it to **fall behind** in $-y$!
- Meanwhile, out-of-plane motion ($z$) is a pure harmonic oscillator of frequency $n$ decoupled from $(x, y)$—meaning cross-track collimation impulses applied at orbital crossings ($z = 0$) damp $\dot{z}$ cleanly without coupling into orbital altitude!

This is why true orbital proximity operations and debris-cloud shepherding require **two-impulse (or continuous CW-feedback) rendezvous laws** rather than naive 1D braking!

---

## 5. Direct Mathematical Specifications for Simulator v2

Based on Monograph 02, v2 should upgrade the braking and net-capture physics in [`src/sim/physics.ts`](file:///home/antigravity/CorelliaLab/debris1/src/sim/physics.ts) as follows:

1. **Remove Artificial Perigee Clamping in Net Capture Mode:** In v1, we added a soft circularizing clamp to prevent single-point retrograde pulses from crashing Net-Capture debris into the atmosphere. In v2, let Newtonian gravity be **100% honest**:
   - If the user runs pure retrograde pulses from a fixed orbital point, perigee genuinely collapses into the atmosphere (confirming the Orbital Braking Paradox visually!).
   - To perform **Net Capture**, the drone swarm + capture net collector automatically enters **Co-Orbital Rendezvous** (matching the target trajectory's mean $(a, e, i, \Omega)$), so the HUD displays true **LVLH Relative Speed** $\|\mathbf{v}_{\text{debris}} - \mathbf{v}_{\text{net}}\|$ rather than a synthetic progress variable (`brakingProgress`).
2. **Realistic Kinetic-Energy Net Breach & Compliance Model:**
   - Replace the v1 `180 m/s` threshold with a physically parameterized **Fiber Energy Budget**:
     $$E_{\text{impact}} = \frac{1}{2} m_d \|\mathbf{v}_d - \mathbf{v}_{\text{net}}\|^2, \qquad v_{\text{safe}} \le 5\text{ m/s (nominal)}, \quad v_{\text{breach}} \approx 15\text{–}30\text{ m/s (sharp fragment shear)}$$
   - Include a damped spring-mass capture response (momentum conservation $\mathbf{v}_{\text{sys}} = \frac{m_n \mathbf{v}_n + m_d \mathbf{v}_d}{m_n + m_d}$) so catching heavy debris visibly transfers momentum and recoil to the collector spacecraft!
3. **Optional Post-Capture Tethered De-Orbit Burn:** Once debris is safely netted at $v_{\text{rel}} < 5\text{ m/s}$, let the user trigger a realistic single-impulse **Tethered De-Orbit Tug Burn** ($\Delta v \approx 150\text{ m/s}$ from $650\text{ km}$) that drags the captured mass cleanly down into the South Pacific re-entry corridor!

---

## 6. References

1. **Aglietti, G. S., Taylor, B., Fellowes, S., Salmon, T., Retat, I., Hall, A., Chabot, T., Pisseloup, A., Cox, C., Mafficini, A., Vinkoff, N., Bashford, K., Bernal, C., Chaumette, F., Pollini, A., & Steyn, W. H. (2020).** "The active space debris removal mission RemoveDebris. Part 2: In orbit operations." *Acta Astronautica*, 168, 310–322. DOI: `10.1016/j.actaastro.2019.09.001`.
2. **Botta, E. M., Sharf, I., Misra, A. K., & Teichmann, M. (2016).** "On the simulation of tether-nets for space debris capture with Vortex Dynamics." *Acta Astronautica*, 123, 91–102. DOI: `10.1016/j.actaastro.2016.02.012`.
3. **Botta, E. M., Sharf, I., & Misra, A. K. (2017).** "Contact Dynamics Modeling and Simulation of Tether Nets for Space-Debris Capture." *Journal of Guidance, Control, and Dynamics*, 40(1), 110–123. DOI: `10.2514/1.G000677`.
4. **Botta, E. M., Miles, C., & Sharf, I. (2020).** "Simulation and tension control of a tether-actuated closing mechanism for net-based capture of space debris." *Acta Astronautica*, 174, 347–358. DOI: `10.1016/j.actaastro.2020.04.052`.
5. **Clohessy, W. H., & Wiltshire, R. S. (1960).** "Terminal Guidance System for Satellite Rendezvous." *Journal of the Aerospace Sciences*, 27(9), 653–658.
6. **Forshaw, J. L., Aglietti, G. S., Navarathinam, N., Kadhem, H., Salmon, T., Pisseloup, A., Joffre, E., Chabot, T., Retat, I., Axthelm, R., Barraclough, S., Ratcliffe, A., Bernal, C., Chaumette, F., Pollini, A., & Steyn, W. H. (2016).** "RemoveDEBRIS: An in-orbit active debris removal demonstration mission." *Acta Astronautica*, 127, 448–463. DOI: `10.1016/j.actaastro.2016.06.018`.
7. **Forshaw, J. L., Aglietti, G. S., Salmon, T., Retat, I., Roe, M., Burgess, C., Chabot, T., Pisseloup, A., Phipps, A., Bernal, C., Chaumette, F., Pollini, A., & Steyn, W. H. (2017).** "Final payload test results for the RemoveDebris active debris removal mission." *Acta Astronautica*, 138, 326–342.
8. **Shan, M., Guo, J., & Gill, E. (2016).** "Review and comparison of active space debris capturing and removal methods." *Progress in Aerospace Sciences*, 80, 18–32. DOI: `10.1016/j.paerosci.2015.11.001`.
9. **Vallado, D. A. (2013).** *Fundamentals of Astrodynamics and Applications* (4th ed.). Microcosm Press.
