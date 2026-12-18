import * as THREE from 'three';

/**
 * Simulation scaling constants.
 * Scene coordinates use a clean visual-scaled orbital system with exact Newtonian
 * gravity (a = -MU_SIM * r / |r|^3) so Kepler's laws, apsidal shifts, eccentricities,
 * atmospheric re-entry, and hyperbolic escape trajectories behave authentically while
 * remaining visually legible at interactive framerates.
 */

export const R_PLANET = 5.0; // Scene units representing Earth (6,371 km)
export const R_ATMO_BURN = 5.65; // Upper atmospheric thermal re-entry interface (~120 km)
export const R_ATMO_HALO = 5.95; // Visual outer atmosphere glow boundary
export const MU_SIM = 340.0; // Gravitational parameter in scene units^3 / s^2

// Linear altitude mapping for LEO telemetry readouts:
// r = 5.0 -> 0 km, r = 5.65 -> 120 km, r = 8.4 -> 628 km, r = 11.2 -> 1145 km
export const KM_PER_SIM_ALT = 120.0 / (R_ATMO_BURN - R_PLANET); // ~184.6 km / unit

// Real-world velocity scaling: circular speed at r = 8.4 (628 km LEO) is sqrt(340/8.4) = 6.362 u/s -> 7.54 km/s
export const KM_S_PER_SIM_VEL = 7.54 / Math.sqrt(MU_SIM / 8.4); // ~1.185 km/s per sim u/s

// Burn-up survivability threshold (cm diameter for metallic fragments)
// Objects <= 18 cm typically ablate completely; larger dense metal chunks pose ground casualty risk
export const SAFE_BURNUP_DIAMETER_CM = 18;

// Net capture safe relative velocity threshold (m/s)
// Above this, kinetic energy shreds the capture net tether mesh
export const NET_SAFE_REL_SPEED_MS = 180;

// Far Sun direction vector (in scene space) for Solar Ejection guidance
export const SUN_DIRECTION = new THREE.Vector3(0.84, 0.24, -0.49).normalize();
export const SUN_DISTANCE = 95;

// Distinct muted aerospace colors for up to 4 debris trajectories
export const TRAJECTORY_COLORS = [
  '#38bdf8', // Sky cyan (Primary)
  '#f59e0b', // Amber telemetry gold
  '#34d399', // Emerald orbital green
  '#f472b6', // Rose tracking magenta
];

export function simRadiusToAltKm(r: number): number {
  return Math.max(0, (r - R_PLANET) * KM_PER_SIM_ALT);
}

export function altKmToSimRadius(altKm: number): number {
  return R_PLANET + altKm / KM_PER_SIM_ALT;
}

export function simVelToKmS(v: number): number {
  return v * KM_S_PER_SIM_VEL;
}

export function simVelToMS(v: number): number {
  return v * KM_S_PER_SIM_VEL * 1000;
}
