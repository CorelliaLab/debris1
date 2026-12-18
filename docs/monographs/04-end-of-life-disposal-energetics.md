# Monograph 04: End-of-Life Disposal Energetics — Atmospheric Demise vs. Solar Ejection

**Subtitle:** Casualty-Area Compliance (NASA-STD-8719.14 / ESA DRAMA), Stratospheric Alumina Pollution, Heliocentric Graveyards, and Why Reaching the Sun Costs More $\Delta v$ Than Leaving the Solar System

**Series:** LEO Magnetic Swarm Research Monographs — Vol. 04  
**Project:** `CorelliaLab/debris1` (Foundations for Simulation v2)  
**Target Regime:** LEO Re-Entry Interface ($120\text{ km}$) to Interplanetary & Solar-Impact Trajectories ($1\text{ R}_\odot$ to $\infty$)

---

## Abstract

Our v1 experiment explored two non-capture end-of-life (EOL) disposal pathways alongside net capture: (1) **collapsing the debris orbit into Earth's atmosphere** (conditionally safe only if fragments ablate completely without threatening populations on the ground) and (2) **boosting debris onto a Sun-bound trajectory** to incinerate it permanently. This monograph evaluates both strategies against international debris-mitigation standards, aerothermal demise physics, atmospheric chemistry, and patched-conic interplanetary astrodynamics. Using exact vis-viva and Oberth-effect calculations from a $650\text{ km}$ circular LEO baseline, we establish an extraordinary energetic hierarchy: **controlled atmospheric re-entry costs only $169.8\text{ m/s}$ ($5.2\%$ chemical propellant)**, **Earth escape ($C_3 = 0$) and heliocentric graveyard disposal cost $3.12\text{–}3.13\text{ km/s}$ ($63.0\%$ propellant)**, **complete Solar System escape costs $8.77\text{ km/s}$ ($93.9\%$ propellant)**, and **direct Hohmann Solar impact ($r_p = 1 R_\odot$) costs $21.42\text{ km/s}$ ($99.89\%$ propellant, mass ratio $920:1$)**—nearly **2.5× more $\Delta v$ than ejecting debris out of the Solar System altogether**! Even bi-elliptic transfers via $5.2\text{ AU}$ ($13.15\text{ km/s}$) or Jupiter Gravity Assists ($6.28\text{ km/s}$) remain $37\times$ to $77\times$ costlier than controlled ocean re-entry. Conversely, we show that atmospheric demise is not purely "free": surviving refractory components (titanium tanks, stainless steel spheres, SiC optics) trigger strict $10^{-4}$ human casualty limits under **NASA-STD-8719.14C** and **ESA DRAMA/SCARAB**, while recent atmospheric chemistry studies (Ferreira et al., *Geophysical Research Letters*, 2024) reveal that vaporizing aluminum satellites deposits catalytic **alumina ($\text{Al}_2\text{O}_3$) nanoparticles** into the stratosphere that accelerate ozone depletion. We conclude with concrete demise and disposal trade models for v2.

---

## 1. Atmospheric Re-Entry Demise: Physics, Standards, and Survivability

### 1.1 Regulatory Landscape: NASA-STD-8719.14, ESA Zero Debris, and the FCC 5-Year Rule

International space debris disposal is governed by binding national regulations and technical standards:

- **Post-Mission Disposal Lifetime:** Historically, NASA, ESA, and the Inter-Agency Space Debris Coordination Committee (IADC-02-01) mandated a **25-year** post-mission orbital lifetime limit in LEO. Recognizing the explosive growth of megaconstellations, the U.S. Federal Communications Commission adopted its landmark **5-year de-orbit rule (FCC 22-74)** in September 2022 (effective September 2024), and the European Space Agency formalized the **ESA Zero Debris Policy (`ESA/ADMIN/IPOL(2023)15`)** and **Zero Debris Charter (2023)** targeting debris-neutral LEO/GEO operations by 2030 ($\ge 99\%$ disposal reliability, $< 10^{-3}$ collision/breakup probability per object, and casualty risk strictly below $10^{-4}$).
- **The $10^{-4}$ Human Casualty Threshold:** Under **NASA-STD-8719.14C** (*Process for Limiting Orbital Debris*) and **ESA Space Debris Mitigation Requirements**, any uncontrolled atmospheric re-entry must demonstrate an expected human casualty risk:
  $$E_c = D_A \cdot P_D(i) < 1 \times 10^{-4} \quad (1\text{ in }10{,}000)$$
  where $P_D(i)$ is the latitude-weighted average population density beneath the orbit of inclination $i$ (roughly $12\text{–}20\text{ people/km}^2$ for typical LEO inclinations in the 2020s–2030s) and $D_A$ is the **total debris casualty area**, summed over all surviving fragments reaching the ground with impact kinetic energy $E_{\text{imp}} \ge 15\text{ J}$:
  $$D_A = \sum_{k=1}^{N_{\text{surv}}} \left(\sqrt{A_{d,k}} + 0.6\text{ m}\right)^2$$
  Here $A_{d,k}$ is the average projected cross-sectional area of surviving fragment $k$ and $0.6\text{ m}$ is the standard projected radius of a standing human body. For $P_D \approx 15\text{ km}^{-2}$, meeting $E_c < 10^{-4}$ restricts total surviving casualty area to roughly **$D_A \lesssim 6.7\text{–}8.0\text{ m}^2$**. If an object exceeds this limit, uncontrolled decay is prohibited—requiring **controlled targeted re-entry** into the **South Pacific Ocean Uninhabited Area (SPOUA)** centered near Point Nemo ($48^\circ 52'\text{ S}, 123^\circ 23'\text{ W}$).

### 1.2 Aerothermal Ablation Physics (Why Material Matters More Than Diameter Alone!)

In our v1 simulator, we used a clean single-parameter burn-up limit (`diameter <= 18 cm`). In real re-entry engineering—modeled by object-oriented tools like **NASA DAS / ORSAT** and **ESA DRAMA (SESAM/SARA)**, or spacecraft-oriented 3D finite-panel codes like **ESA SCARAB** (Lips & Fritsche; Ostrom et al., 2025)—demisability is governed by the interplay of **convective stagnation heating** (Detra-Kemp-Riddell / Sutton-Graves correlation), **radiative cooling**, **ballistic coefficient** $\beta = m / (C_D A)$, and **specific heat of demise** $h_{\text{dem}} = c_p (T_m - T_0) + L_f$:

$$\dot{q}_{\text{conv}} = k_{\text{SG}} \sqrt{\frac{\rho_{\text{atm}}(h)}{R_n}}\, v^3, \qquad \dot{q}_{\text{net}} = \dot{q}_{\text{conv}} - \varepsilon \sigma_{\text{SB}} T_w^4$$

where $k_{\text{SG}} \approx 1.7415 \times 10^{-4}\text{ W}\cdot\text{m}^{-3/2}\cdot\text{s}^3/\text{kg}^{1/2}$ for Earth's atmosphere, $R_n$ is the effective nose radius, $\varepsilon$ is surface emissivity, and $\sigma_{\text{SB}}$ is the Stefan-Boltzmann constant.

Integrating $\dot{q}_{\text{net}}$ along a grazing orbital decay entry ($\gamma \approx -0.1^\circ$ to $-1^\circ$, typical breakup altitude $78\text{ km}$) reveals why **material melting point and emissivity dominate survival**:

| Material | Density $\rho$ (kg/m³) | Melting Point $T_m$ (K) | Heat of Demise $h_{\text{dem}}$ (MJ/kg) | Max Demisable Solid Sphere Diameter (Uncontrolled LEO Entry) | Typical Surviving Spacecraft Hardware |
| :--- | ---: | ---: | ---: | :--- | :--- |
| **Al-6061 / 7075** | 2,700 | 933 | ~0.95 | **~15–22 cm** (thin shells demise easily up to meters!) | Usually demises completely ("Design-for-Demise" baseline) |
| **304 Stainless Steel** | 8,000 | 1,700 | ~1.05 | **~4–7 cm** | Ball bearings, valve housings, heavy fasteners often survive |
| **Ti-6Al-4V** | 4,430 | 1,933 | ~1.45 | **~3–5 cm** | **Propellant tanks & COPV liners routinely reach the ground intact!** |
| **Inconel / Tungsten / Beryllium / SiC** | 3,100–19,300 | 1,650–3,695 | 1.2–4.0+ | **< 1–2 cm** | Reaction wheel shafts, thruster nozzles, telescope mirrors survive |

**Key Correction for v2:** Our v1 `18 cm` threshold is surprisingly accurate for **solid aluminum fragments**, but wildly optimistic for **titanium propellant tanks or stainless steel thruster hardware** (which survive re-entry at just $4\text{–}6\text{ cm}$ and routinely hit the ground with $E_{\text{imp}} \gg 15\text{ J}$, as seen in real recovered SpaceX Dragon trunk and Delta-II titanium COPV re-entries!).

### 1.3 The Emerging Atmospheric Externality: Stratospheric Alumina & Ozone Depletion

Until recently, "Design-for-Demise" (burning up satellites completely in the mesosphere) was assumed environmentally benign. Recent high-altitude sampling and molecular-dynamics research has shattered that assumption:

- **Ferreira, Huang, Nomura, & Wang (*Geophysical Research Letters*, 2024)** modeled the oxidation of aluminum during satellite ablation and demonstrated that a single $250\text{ kg}$ satellite generates **$\sim 30\text{ kg}$ of aluminum oxide ($\text{Al}_2\text{O}_3$) nanoparticles** at $50\text{–}85\text{ km}$ altitude.
- Unlike natural chondritic micrometeoroids (which are silicate-rich and aluminum-poor), anthropogenic megaconstellation re-entries are projected to inject **$>360\text{ metric tons/year}$ of alumina** into the upper atmosphere—an increase of $>640\%$ above natural background!
- As these nanoparticles drift downward over 10–30 years through the stratosphere, they act as **heterogeneous catalysts** activating chlorine reservoirs that destroy stratospheric ozone ($\text{O}_3$) without being consumed themselves, potentially delaying recovery of the ozone layer for decades (Ferreira et al., 2024; Murphy et al., 2023).

Thus, the classic binary choice ("burn it up in Earth's atmosphere if small") now faces a genuine **planetary sustainability tension**—renewing long-term interest in **in-orbit capture, smelting, and recycling** (Net Capture + Depot!) over indiscriminate atmospheric incineration.

---

## 2. The Astrodynamics of Throwing Debris into the Sun

What about the user's second alternative disposal pathway: *"calculate a trajectory which would throw the debris into the sun"*? Intuitively, because the Sun is massive and sits at the bottom of the Solar System's gravity well, people often assume "dropping something into the Sun" should be easy—just push it out of Earth's orbit and let it fall!

**Astrodynamics delivers one of the most famous counterintuitive shocks in all of physics:** **It is vastly harder to hit the Sun from Earth than it is to escape the Solar System completely into interstellar space.**

### 2.1 Why the Sun Is So Hard to Hit: Conservation of Heliocentric Angular Momentum

Earth orbits the Sun at mean distance $r_\oplus = 1\text{ AU} = 1.496 \times 10^8\text{ km}$ ($\mu_\odot = 1.3271244 \times 10^{11}\text{ km}^3/\text{s}^2$) with tangential orbital velocity:

$$v_\oplus = \sqrt{\frac{\mu_\odot}{1\text{ AU}}} = 29.785\text{ km/s}$$

Any piece of debris in LEO shares Earth's enormous $29.785\text{ km/s}$ sideways heliocentric velocity! Simply kicking debris past Earth escape velocity ($v_{\text{esc,LEO}} = \sqrt{2\mu_\oplus / r_0} = 10.650\text{ km/s}$ at $650\text{ km}$, requiring $\Delta v = 3.119\text{ km/s}$) leaves the debris with hyperbolic excess speed $v_\infty = 0$ relative to Earth—meaning it is **still orbiting the Sun at $29.785\text{ km/s}$ in a $1\text{ AU}$ Earth-crossing heliocentric orbit** (and will likely re-encounter Earth's sphere of influence later!).

To actually intersect the Sun's photosphere ($R_\odot = 696{,}340\text{ km} = 0.004655\text{ AU}$), a direct Hohmann transfer ellipse from $r_a = 1\text{ AU}$ to $r_p = R_\odot$ has semi-major axis $a_{\text{imp}} = \frac{1}{2}(1\text{ AU} + R_\odot) = 0.50233\text{ AU}$. Its required heliocentric speed at $1\text{ AU}$ aphelion is:

$$v_{\text{aph,imp}} = \sqrt{\mu_\odot \left(\frac{2}{1\text{ AU}} - \frac{1}{a_{\text{imp}}}\right)} = 2.867\text{ km/s}$$

Therefore, the debris must depart Earth's sphere of influence **anti-parallel to Earth's orbital velocity** with a staggering hyperbolic excess speed:

$$v_{\infty,\text{Sun}} = v_\oplus - v_{\text{aph,imp}} = 29.785 - 2.867 = 26.918\text{ km/s}$$

By contrast, to **escape the Solar System completely** ($v_{\text{helio}} = \sqrt{2}\,v_\oplus = 42.122\text{ km/s}$), you push *prograde* along Earth's motion, requiring a hyperbolic excess speed of only:

$$v_{\infty,\text{SolEsc}} = (\sqrt{2} - 1) v_\oplus = 12.337\text{ km/s}$$

### 2.2 Applying the Oberth Effect from $650\text{ km}$ LEO

Departing deep inside Earth's gravity well at $r_0 = 7{,}028.1\text{ km}$ ($v_0 = 7.531\text{ km/s}$, $v_{\text{esc}} = 10.650\text{ km/s}$) leverages the **Oberth effect** to produce hyperbolic excess $v_\infty$ via a single tangential burn:

$$\Delta v_{\text{LEO}}(v_\infty) = \sqrt{v_{\text{esc}}^2 + v_\infty^2} - v_0$$

Alternatively, a **bi-elliptic transfer** first raises aphelion outward to a distant radius $r_b \gg 1\text{ AU}$ where heliocentric orbital velocity is slow, applies a smaller retrograde burn $\Delta v_2$ at aphelion to cancel angular momentum, and drops straight into the Sun. Better yet, a **Jupiter Gravity Assist (JGA)**—used conceptually for solar-probe studies—reaches Jupiter ($r_b = 5.2\text{ AU}$, $v_\infty = 8.791\text{ km/s}$) and uses Jupiter's massive gravity well to cancel heliocentric angular momentum for $\Delta v_2 \approx 0$! (Similarly, NASA's **Parker Solar Probe** executed seven repeated **Venus Gravity Assists [V7GA]** over 7 years after a high-energy $C_3 \approx 154\text{ km}^2/\text{s}^2$ Delta-IV Heavy launch to walk perihelion down to $8.86\text{ }R_\odot$; Guo et al., *Acta Astronautica*, 2021).

### 2.3 Master Disposal Energetics Table (All Computed from $650\text{ km}$ Circular LEO)

| Disposal Pathway | Required $v_\infty$ (km/s) | Total $\Delta v$ from $650\text{ km}$ LEO (km/s) | Chemical PMF ($I_{\text{sp}} = 320\text{ s}$) | Chemical Mass Ratio $m_0/m_f$ | Electric PMF ($I_{\text{sp}} = 2000\text{ s}$) | Time of Flight | Safety / Practical Verdict |
| :--- | ---: | ---: | ---: | ---: | ---: | :--- | :--- |
| **Uncontrolled De-orbit ($h_p = 120\text{ km}$)** | — | **0.149** | **4.6%** | 1.05 | **0.75%** | 45 min – weeks | Best for demisable debris ($D_A < 6.7\text{ m}^2$); alumina ozone concern at scale |
| **Controlled SPOUA Re-entry ($h_p = 50\text{ km}$)** | — | **0.170** | **5.2%** | 1.05 | **0.85%** | ~45 min | **Gold standard for heavy/refractory LEO derelicts** (Ti tanks, stages) |
| **Earth Escape ($C_3 = 0$)** | 0.000 | **3.119** | 63.0% | 2.70 | 14.7% | Days | **Hazard:** Debris stays on Earth-crossing $1\text{ AU}$ orbit! |
| **Heliocentric Graveyard ($1.00 \times 1.05\text{ AU}$)** | 0.361 | **3.126** | 63.1% | 2.71 | 14.7% | Months | Only $+7\text{ m/s}$ above $C_3 = 0$ (Oberth!); needs small $2^\text{nd}$ burn at $1.05\text{ AU}$ ($\sim 350\text{ m/s}$) to clear Earth's orbit |
| **Jupiter Gravity Assist → Solar Impact** | 8.791 | **6.279** | 86.5% | 7.40 | 27.4% | ~4.9 yr | Cheapest true solar impact, but requires rare Jupiter synodic windows (every 13 mo) + precision navigation |
| **Complete Solar System Escape** | 12.337 | **8.767** | 93.9% | 16.3 | 36.1% | Decades | **2.44× cheaper in $\Delta v$ than direct Solar impact!** |
| **Bi-Elliptic Solar Impact (via $5.2\text{ AU}$)** | 8.791 | **13.145** | 98.5% | 65.9 | 48.8% | ~4.8 yr | Still vastly more expensive than escaping the Solar System |
| **Bi-Elliptic Solar Impact (via $30\text{ AU}$)** | 11.652 | **9.541** | 95.2% | 20.9 | 38.5% | ~59.6 yr | Approaches Solar System escape cost asymptotically |
| **Direct Hohmann Solar Impact ($r_p = 1 R_\odot$)** | **26.918** | **21.417** | **99.89%** | **920 : 1** | **66.4%** | **64.6 days** | **Energetically prohibitive — 144× more $\Delta v$ than de-orbit!** |

### 2.4 Implications for a Multi-Pass Magnetic Mass-Driver Ring

Notice what happens if you attempt to replace chemical rockets with an orbital **electromagnetic mass-driver** (accelerating debris by repeated prograde kicks per pass, as in our v1 Scenario 5):
1. **Specific Kinetic Energy Cost:** Boosting just **$100\text{ kg}$** of aluminum debris from $650\text{ km}$ LEO to $C_3 = 0$ ($\Delta v = 3.12\text{ km/s}$) requires imparting $\Delta E_k = \frac{1}{2} m (v_{\text{esc}}^2 - v_0^2) = \mathbf{2.84\text{ GJ}}$ of mechanical energy (equal to running a $100\text{ kW}$ solar power array continuously at 100% efficiency for **7.9 hours** for a single $100\text{ kg}$ chunk!). Boosting that same $100\text{ kg}$ onto a direct Solar impact trajectory requires **$\mathbf{39.1\text{ GJ}}$**—over **4.5 full days** of $100\text{ kW}$ output per $100\text{ kg}$!
2. **Newton's Third Law Recoil:** By conservation of momentum, every $+3.12\text{ km/s}$ kick imparted to a $100\text{ kg}$ debris chunk imparts an equal and opposite **$-3.12 \times 10^5\text{ N}\cdot\text{s}$** retrograde impulse onto the drone swarm itself! Unless the swarm is either anchored to a much more massive propellant depot (which still must burn electric propulsion to restore its own lost orbital energy!) or uses an **electrodynamic tether** pushing against Earth's geomagnetic field (which converts solar electrical power into orbital momentum without propellant!), throwing debris away to the Sun simply **throws the drone swarm backward into Earth's atmosphere**!
3. **Final Strategic Verdict:** For heavy, non-demisable LEO debris (titanium tanks, spent stages), **controlled targeted de-orbit into the South Pacific (SPOUA)** ($170\text{ m/s}$, $5\%$ propellant) or **co-orbital capture & in-space recycling** completely dominates Earth escape ($3.12\text{ km/s}$) and Solar impact ($6.28\text{–}21.42\text{ km/s}$) by one to two orders of magnitude in energy and propellant.

---

## 3. Direct Mathematical Specifications for Simulator v2

To make disposal trade-offs quantitatively illuminating in v2:

1. **Replace Single-Diameter Burn-Up Check with a Material-Aware Aerothermal Demise Model:**
   Integrate stagnation heating $\dot{q}_{\text{SG}} = k_{\text{SG}} \sqrt{\rho(h)/R_n}\, v^3 - \varepsilon \sigma_{\text{SB}} T^4$ along the re-entry trajectory using real material constants (`Al-6061`, `Ti-6Al-4V`, `304 SS`, `CFRP`). Compute live **NASA-STD-8719.14 Casualty Area** $D_A = \sum (\sqrt{A_{d,k}} + 0.6)^2$, **Expected Casualty Risk** $E_c$ against the $10^{-4}$ compliance threshold, AND a live **Stratospheric $\text{Al}_2\text{O}_3$ Alumina Deposition Counter** (kg of alumina per Ferreira et al., 2024)!
2. **Add Controlled SPOUA Re-Entry Targeting:** Allow the user to aim the retrograde de-orbit burn phase angle so surviving refractory debris splashes down harmlessly inside a rendered **South Pacific Ocean Uninhabited Area (Point Nemo)** target corridor on the rotating Earth globe!
3. **Upgrade "Solar Ejection" to Show True $C_3$, Heliocentric Escape, and Solar-Impact $\Delta v$ Realities:**
   - Display exact real-world metrics alongside the visual escape trajectory: **$C_3 = v_\infty^2$ ($\text{km}^2/\text{s}^2$)**, **Total $\Delta v$ Imparted**, **Mechanical Energy Transferred (GJ)**, and a clear status callout distinguishing **Earth Escape ($C_3 = 0$, $3.12\text{ km/s}$ — Earth-crossing warning!)**, **Heliocentric Graveyard ($3.13\text{ km/s}$)**, **Solar System Escape ($8.77\text{ km/s}$)**, and **Direct Solar Impact ($21.42\text{ km/s}$)**.
   - Apply **Newton's 3rd Law Recoil** back onto the drone swarm when accelerating debris, demonstrating visually why momentum exchange requires re-boost propulsion or an electrodynamic tether!

---

## 4. References

1. **Federal Communications Commission (FCC) (2022).** *Mitigation of Orbital Debris in the New Space Age*, Second Report and Order, FCC 22-74 (5-Year Post-Mission Disposal Rule).
2. **European Space Agency (ESA) (2023).** *ESA Space Debris Mitigation Policy* (`ESA/ADMIN/IPOL(2023)15`) and *The Zero Debris Charter*. ESA Clean Space Office.
3. **Ferreira, J. P., Huang, Z., Nomura, K., & Wang, J. (2024).** "Potential Ozone Depletion From Satellite Demise During Atmospheric Reentry in the Era of Mega-Constellations." *Geophysical Research Letters*, 51(11), e2024GL109280. DOI: `10.1029/2024GL109280`.
4. **Guo, Y., Thompson, P., Wirzburger, J., Pinkine, N., Bushman, S., Goodson, T., Haw, R., Hudson, J., Jones, D., Kijewski, S., Lathrop, B., Lau, E., Mottinger, N., Ryne, M., Shyong, W., Valerino, P., & Whittenburg, K. (2021).** "Execution of Parker Solar Probe's unprecedented flight to the Sun and early results." *Acta Astronautica*, 179, 425–438. DOI: `10.1016/j.actaastro.2020.11.007`.
5. **Inter-Agency Space Debris Coordination Committee (IADC) (2002 / rev. 2021).** *IADC Space Debris Mitigation Guidelines*, IADC-02-01.
6. **Lips, T., & Fritsche, B. (2005).** "A comparison of commonly used re-entry analysis tools." *Acta Astronautica*, 57(2–8), 312–323. (ESA SCARAB / DRAMA / NASA ORSAT benchmark).
7. **Murphy, D. M., Abou-Ghanem, M., Cziczo, D. J., Froyd, K. D., Jacquot, J., Lawler, M. J., Maloney, C., Plane, J. M. C., Ross, M. N., Schill, G. P., & Shen, X. (2023).** "Metals from spacecraft reentry in stratospheric aerosol particles." *Proceedings of the National Academy of Sciences (PNAS)*, 120(43), e2313374120.
8. **NASA (2021).** *Process for Limiting Orbital Debris*, NASA Technical Standard `NASA-STD-8719.14C`. Office of Safety and Mission Assurance.
9. **Ostrom, C., et al. (2025).** "Comparison of CNES, ESA, JAXA, and NASA Reentry Analysis Tools." *Proceedings of the 9th European Conference on Space Debris* / NASA NTRS `20250002905`.
10. **Vallado, D. A. (2013).** *Fundamentals of Astrodynamics and Applications* (4th ed.). Microcosm Press. (Patched conics, Oberth effect, bi-elliptic transfers).
