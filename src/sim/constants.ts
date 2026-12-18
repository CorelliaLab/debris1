import * as THREE from 'three';
import type { DebrisMaterialId, SpacecraftBusId } from './types';

/**
 * Physical & scaled constants for Simulator v2.
 * Uses exact Newtonian + J2 gravity in visual-scaled orbital coordinates paired with
 * real SI physical mapping (WGS-84 Earth, Sutton-Graves aerothermal heating,
 * NASA-STD-8719.14C casualty area, NASA Standard Breakup Model, and Tsiolkovsky mass budgets).
 */

export const R_PLANET = 5.0; // Scene units representing Earth (6,378.137 km)
export const R_ATMO_BURN = 5.65; // Upper atmospheric thermal re-entry interface (~120 km)
export const R_ATMO_HALO = 5.95; // Visual outer atmosphere glow boundary
export const MU_SIM = 340.0; // Gravitational parameter in scene units^3 / s^2

// Real physical WGS-84 & SI constants for exact telemetry, demise & Tsiolkovsky calculations
export const R_EARTH_KM = 6378.137;
export const MU_EARTH_KM3_S2 = 398600.4418;
export const J2_EARTH = 1.08262668e-3;
export const G0_MS2 = 9.80665;
export const MU0_SI = 4 * Math.PI * 1e-7;
export const B_EARTH_LEO_T = 3.0e-5; // ~30 uT geomagnetic field in LEO
export const STEFAN_BOLTZMANN = 5.670374e-8;
export const SUTTON_GRAVES_K = 1.7415e-4; // Earth air (W * m^-1.5 * s^3 / kg^0.5)

// Linear altitude mapping for LEO telemetry readouts:
// r = 5.0 -> 0 km, r = 5.65 -> 120 km, r = 8.52 -> 650 km
export const KM_PER_SIM_ALT = 120.0 / (R_ATMO_BURN - R_PLANET); // 184.615 km / unit
export const KM_S_PER_SIM_VEL = 7.531 / Math.sqrt(MU_SIM / (R_PLANET + 650 / KM_PER_SIM_ALT));

// Net capture safe thresholds (Monograph 02 — RemoveDEBRIS flight heritage)
export const NET_SAFE_REL_SPEED_MS = 5.0; // Nominal safe capture <= 5 m/s
export const NET_BREACH_REL_SPEED_MS = 22.0; // Sharp fragment shear / breach > 22 m/s
export const NET_SAFE_SPIN_DEG_S = 2.0; // Safe target tumble rate for tethered net capture

// NASA-STD-8719.14C casualty threshold & population density
export const NASA_CASUALTY_LIMIT = 1e-4;
export const MEAN_POP_DENSITY_KM2 = 15.0; // ~15 people/km^2 under typical mid/high-inc LEO

// NASA Standard Breakup Model catastrophic specific energy threshold (Johnson et al., 2001)
export const SBM_CATASTROPHIC_J_PER_G = 40.0; // 40 J/g = 40 kJ/kg

// Point Nemo / South Pacific Ocean Uninhabited Area (SPOUA): ~48.87°S, 123.39°W
export const SPOUA_LAT_DEG = -48.87;
export const SPOUA_LON_DEG = -123.39;
export const SPOUA_RADIUS_DEG = 26.0; // Generous ocean target corridor (~2,800 km radius)

// Far Sun direction vector (in scene space) for Solar Ejection guidance
export const SUN_DIRECTION = new THREE.Vector3(0.84, 0.24, -0.49).normalize();
export const SUN_DISTANCE = 95;

// Distinct muted aerospace colors for up to 4 debris trajectories
export const TRAJECTORY_COLORS = [
  '#38bdf8', // Sky cyan
  '#f59e0b', // Amber telemetry gold
  '#34d399', // Emerald orbital green
  '#f472b6', // Rose tracking magenta
];

export interface MaterialSpec {
  id: DebrisMaterialId;
  name: string;
  shortName: string;
  densityKgM3: number;
  conductivitySM: number; // Electrical conductivity sigma (S/m)
  relPermeability: number; // mu_r
  meltTempK: number;
  heatOfDemiseJKg: number; // c_p*(T_m - T_0) + L_f
  emissivity: number;
  /** Fraction of ablated mass converted into stratospheric Al2O3 nanoparticles (Ferreira et al. 2024) */
  aluminaYield: number;
  colorHex: string;
}

export const MATERIAL_SPECS: Record<DebrisMaterialId, MaterialSpec> = {
  aluminum: {
    id: 'aluminum',
    name: 'Al-6061 Aluminum Alloy',
    shortName: 'Al-6061',
    densityKgM3: 2700,
    conductivitySM: 2.5e7,
    relPermeability: 1.00002,
    meltTempK: 933,
    heatOfDemiseJKg: 9.5e5,
    emissivity: 0.28,
    aluminaYield: 0.42, // Oxidation yields Al2O3 nanoparticles per Ferreira et al. (2024)
    colorHex: '#dbe5f1',
  },
  titanium: {
    id: 'titanium',
    name: 'Ti-6Al-4V Tank / COPV',
    shortName: 'Ti-6Al-4V',
    densityKgM3: 4430,
    conductivitySM: 5.8e5,
    relPermeability: 1.00005,
    meltTempK: 1933,
    heatOfDemiseJKg: 1.45e6,
    emissivity: 0.55,
    aluminaYield: 0.0,
    colorHex: '#b4bcc8',
  },
  steel: {
    id: 'steel',
    name: '304 Stainless / Ferro-Steel',
    shortName: 'Steel-304',
    densityKgM3: 8000,
    conductivitySM: 1.4e6,
    relPermeability: 120.0,
    meltTempK: 1700,
    heatOfDemiseJKg: 1.05e6,
    emissivity: 0.48,
    aluminaYield: 0.0,
    colorHex: '#94a3b8',
  },
  cfrp: {
    id: 'cfrp',
    name: 'CFRP / Dielectric Composite',
    shortName: 'CFRP',
    densityKgM3: 1550,
    conductivitySM: 0, // Transparent to magnetic eddy currents!
    relPermeability: 1.0,
    meltTempK: 1600,
    heatOfDemiseJKg: 1.25e6,
    emissivity: 0.85,
    aluminaYield: 0.0,
    colorHex: '#7c6558',
  },
};

export interface SpacecraftBusSpec {
  id: SpacecraftBusId;
  name: string;
  shortName: string;
  dryMassKg: number;
  initialPropMassKg: number;
  ispSec: number;
  maxThrustN: number;
  canHoverInLEO: boolean;
  description: string;
}

export const SPACECRAFT_BUSES: Record<SpacecraftBusId, SpacecraftBusSpec> = {
  chemical_mkv: {
    id: 'chemical_mkv',
    name: 'Chemical Biprop (MKV-L / Impulse Mira)',
    shortName: 'Biprop 320s',
    dryMassKg: 180,
    initialPropMassKg: 260,
    ispSec: 320,
    maxThrustN: 4200, // High T/W capable of short divert/hover bursts
    canHoverInLEO: true,
    description: 'High-thrust hypergolic bipropellant (320 s Isp). Capable of brief high-G hover but rapidly exhausts propellant.',
  },
  electric_espa: {
    id: 'electric_espa',
    name: 'Hall Electric (Apex Aries / ESPA)',
    shortName: 'Hall EP 1800s',
    dryMassKg: 240,
    initialPropMassKg: 85,
    ispSec: 1800,
    maxThrustN: 0.45, // Low thrust (T/W ~ 1.4e-4 << 0.82 g!) — cannot hover!
    canHoverInLEO: false,
    description: 'High-Isp Xenon Hall propulsion (1800 s). Ideal for J2 drift & co-orbital IBS, but T/W << 0.82g forbids LEO hover.',
  },
};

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

export function msToSimVel(ms: number): number {
  return ms / (KM_S_PER_SIM_VEL * 1000);
}
