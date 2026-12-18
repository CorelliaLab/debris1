# LEO Debris Magnetic Swarm Simulator (`debris1`)

Interactive 3D Three.js orbital mechanics sandbox exploring a magnetic-repulsor drone swarm concept (inspired by the Lockheed Martin MKV-L hover test vehicle) for Low Earth Orbit (LEO) debris collimation, velocity braking, net capture, atmospheric burn-up de-orbiting, and solar ejection.

## Features
- **Parametric Orbital Sandbox**: Toggle between single metallic debris and multi-particle debris clouds; add multiple trajectories with live altitude, eccentricity, inclination, RAAN, size/mass, and ferrous/conductive ratio controls.
- **MKV-L Inspired Magnetic Repulsor Swarm**: Ring-formation thruster drones with animated pulsed RCS/divert plumes that collimate chaotic debris fields into tight laminar streams.
- **Shared Orbital Intersection Mode**: Automatically detects orbital plane crossing nodes of similar radii so the swarm pivots attitude in place instead of burning propellant translating between orbits, with live Δv savings telemetry.
- **Three Disposal Strategies**:
  1. **Net Capture**: Multi-pass braking to safe relative capture velocity with deployable capture net (and breach simulation if deployed too early).
  2. **Atmospheric De-orbit**: Retrograde pulses drop perigee into the thermal burn-up shell, with mass/diameter casualty safety warnings for pieces too large to fully ablate.
  3. **Solar Ejection**: Prograde magnetic mass-driver pulses accelerate debris past Earth escape velocity onto a Sun-bound hyperbolic departure trajectory.

## Research Monographs (Foundations for v2)
Five peer-reviewed astrodynamics and space-systems monographs live under [`docs/monographs/`](./docs/monographs/README.md) and are rendered online with KaTeX mathematics at `monographs.html`:
1. [Orbital Geometry, Hover Energetics & $J_2$ Precession](./docs/monographs/01-orbital-geometry-and-hover-energetics.md)
2. [Apsidal Braking & Hypervelocity Net Capture](./docs/monographs/02-apsidal-braking-and-net-capture.md)
3. [Contactless Electromagnetic Manipulation ($r^{-6}$ / $r^{-7}$)](./docs/monographs/03-contactless-electromagnetic-manipulation.md)
4. [End-of-Life Disposal Energetics: Demise vs. Solar Ejection](./docs/monographs/04-end-of-life-disposal-energetics.md)
5. [Professor-Level Systems Audit & Version 2 Physics MVP](./docs/monographs/05-v1-audit-and-v2-physics-mvp.md)

## Development

```bash
npm install
npm run dev
npm run build
```
