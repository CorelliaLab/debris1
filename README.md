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

## Development

```bash
npm install
npm run dev
npm run build
```
