import * as THREE from 'three';
import {
  J2_EARTH,
  KM_S_PER_SIM_VEL,
  MU_SIM,
  R_PLANET,
  SPOUA_LAT_DEG,
  SPOUA_LON_DEG,
  SPOUA_RADIUS_DEG,
  SUN_DIRECTION,
  altKmToSimRadius,
  simRadiusToAltKm,
} from './constants';
import type { IntersectionNode, J2Mode, TrajectoryConfig } from './types';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

/**
 * Convert classical Keplerian elements into Three.js Y-up Cartesian state (position, velocity).
 * Equatorial plane is X-Z; North Pole is +Y. Right-handed basis.
 */
export function keplerToCartesian(
  a: number,
  e: number,
  incDeg: number,
  raanDeg: number,
  argPDeg: number,
  trueAnomalyDeg: number,
  mu: number = MU_SIM
): { position: THREE.Vector3; velocity: THREE.Vector3 } {
  const inc = incDeg * DEG2RAD;
  const raan = raanDeg * DEG2RAD;
  const argP = argPDeg * DEG2RAD;
  const nu = trueAnomalyDeg * DEG2RAD;

  const p = a * (1 - e * e);
  const r = p / (1 + e * Math.cos(nu));

  const xP = r * Math.cos(nu);
  const yP = r * Math.sin(nu);

  const vFac = Math.sqrt(mu / p);
  const vxP = -vFac * Math.sin(nu);
  const vyP = vFac * (e + Math.cos(nu));

  const cO = Math.cos(raan);
  const sO = Math.sin(raan);
  const cw = Math.cos(argP);
  const sw = Math.sin(argP);
  const ci = Math.cos(inc);
  const si = Math.sin(inc);

  const P1 = cO * cw - sO * sw * ci;
  const P2 = sO * cw + cO * sw * ci;
  const P3 = sw * si;

  const Q1 = -cO * sw - sO * cw * ci;
  const Q2 = -sO * sw + cO * cw * ci;
  const Q3 = cw * si;

  const xEci = P1 * xP + Q1 * yP;
  const yEci = P2 * xP + Q2 * yP;
  const zEci = P3 * xP + Q3 * yP;

  const vxEci = P1 * vxP + Q1 * vyP;
  const vyEci = P2 * vxP + Q2 * vyP;
  const vzEci = P3 * vxP + Q3 * vyP;

  return {
    position: new THREE.Vector3(xEci, zEci, -yEci),
    velocity: new THREE.Vector3(vxEci, vzEci, -vyEci),
  };
}

/**
 * Compute Earth J2 oblateness perturbation acceleration in Three.js Y-up coordinates (North Pole = +Y).
 */
export function addJ2Acceleration(pos: THREE.Vector3, j2Mode: J2Mode, out: THREE.Vector3): void {
  if (j2Mode === 'off') return;
  const scale = j2Mode === 'accelerated' ? 32.0 : 1.0;
  const r2 = pos.lengthSq();
  const r = Math.sqrt(Math.max(0.01, r2));
  const r5 = r2 * r2 * r;
  const c = (-1.5 * J2_EARTH * scale * MU_SIM * R_PLANET * R_PLANET) / r5;
  const yFactor = (5 * pos.y * pos.y) / r2;

  out.x += c * pos.x * (1 - yFactor);
  out.y += c * pos.y * (3 - yFactor);
  out.z += c * pos.z * (1 - yFactor);
}

/**
 * Compute real-world apogee altitude (km), perigee altitude (km), eccentricity, and C3 (km^2/s^2)
 * directly from instantaneous Cartesian state (r, v).
 */
export function computeOrbitalMetrics(
  pos: THREE.Vector3,
  vel: THREE.Vector3,
  mu: number = MU_SIM
): { apogeeKm: number; perigeeKm: number; eccentricity: number; c3Km2S2: number; specificEnergySim: number } {
  const r = Math.max(0.1, pos.length());
  const v2 = vel.lengthSq();
  const eps = 0.5 * v2 - mu / r;
  const h = new THREE.Vector3().crossVectors(pos, vel);
  const hMag = h.length();

  const rDotV = pos.dot(vel);
  const eVec = pos
    .clone()
    .multiplyScalar(v2 - mu / r)
    .addScaledVector(vel, -rDotV)
    .divideScalar(mu);
  const e = eVec.length();
  const p = (hMag * hMag) / mu;

  const rp = p / (1 + e);
  const perigeeKm = simRadiusToAltKm(rp);

  let apogeeKm: number;
  if (e < 0.99 && eps < -1e-4) {
    const a = -mu / (2 * eps);
    const ra = a * (1 + e);
    apogeeKm = simRadiusToAltKm(ra);
  } else {
    apogeeKm = 9999; // Hyperbolic / unbound escape
  }

  // Characteristic energy C3 = 2 * eps_real (in km^2/s^2)
  const c3Km2S2 = 2 * eps * KM_S_PER_SIM_VEL * KM_S_PER_SIM_VEL;

  return { apogeeKm, perigeeKm, eccentricity: e, c3Km2S2, specificEnergySim: eps };
}

/**
 * Convert a 3D world position on Earth into Earth-fixed latitude/longitude (deg) and check
 * whether it lies inside the South Pacific Ocean Uninhabited Area (SPOUA / Point Nemo).
 */
export function isPointInSpoua(worldPos: THREE.Vector3, earthRotationRad: number): boolean {
  const p = worldPos.clone().normalize();
  // Undo Earth's Y-axis rotation to recover body-fixed coordinates
  const cosR = Math.cos(-earthRotationRad);
  const sinR = Math.sin(-earthRotationRad);
  const bx = p.x * cosR + p.z * sinR;
  const by = p.y;
  const bz = -p.x * sinR + p.z * cosR;

  const latDeg = Math.asin(THREE.MathUtils.clamp(by, -1, 1)) * RAD2DEG;
  const lonDeg = Math.atan2(-bz, bx) * RAD2DEG;

  const dLat = (latDeg - SPOUA_LAT_DEG) * DEG2RAD;
  const dLon = (lonDeg - SPOUA_LON_DEG) * DEG2RAD;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(latDeg * DEG2RAD) * Math.cos(SPOUA_LAT_DEG * DEG2RAD) * Math.sin(dLon / 2) ** 2;
  const angDistDeg = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a))) * RAD2DEG;
  return angDistDeg <= SPOUA_RADIUS_DEG;
}

/**
 * Return the local unit direction vector of Point Nemo (SPOUA) in Earth's body-fixed mesh frame.
 */
export function getSpouaBodyUnitVector(): THREE.Vector3 {
  const lat = SPOUA_LAT_DEG * DEG2RAD;
  const lon = SPOUA_LON_DEG * DEG2RAD;
  return new THREE.Vector3(
    Math.cos(lat) * Math.cos(lon),
    Math.sin(lat),
    -Math.cos(lat) * Math.sin(lon)
  ).normalize();
}

export function getTrajectoryStateAtAnomaly(
  traj: TrajectoryConfig,
  anomalyDeg: number
): { position: THREE.Vector3; velocity: THREE.Vector3 } {
  const a = altKmToSimRadius(traj.altitudeKm);
  return keplerToCartesian(
    a,
    traj.eccentricity,
    traj.inclinationDeg,
    traj.raanDeg,
    traj.argPeriapsisDeg,
    anomalyDeg
  );
}

export function getOrbitPlaneNormal(traj: TrajectoryConfig): THREE.Vector3 {
  const s0 = getTrajectoryStateAtAnomaly(traj, 0);
  return new THREE.Vector3().crossVectors(s0.position, s0.velocity).normalize();
}

export function sampleNominalOrbit(traj: TrajectoryConfig, segments = 160): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const deg = (i / segments) * 360;
    pts.push(getTrajectoryStateAtAnomaly(traj, deg).position);
  }
  return pts;
}

export function sampleOsculatingOrbit(
  pos: THREE.Vector3,
  vel: THREE.Vector3,
  segments = 140,
  mu: number = MU_SIM
): { points: THREE.Vector3[]; isHyperbolic: boolean; eccentricity: number; periapsis: number } {
  const r = pos.length();
  const v2 = vel.lengthSq();
  const h = new THREE.Vector3().crossVectors(pos, vel);
  const hMag = h.length();

  if (r < 0.01 || hMag < 1e-4) {
    return { points: [], isHyperbolic: false, eccentricity: 0, periapsis: r };
  }

  const rDotV = pos.dot(vel);
  const eVec = pos
    .clone()
    .multiplyScalar(v2 - mu / r)
    .addScaledVector(vel, -rDotV)
    .divideScalar(mu);
  const e = eVec.length();
  const p = (hMag * hMag) / mu;

  const wHat = h.clone().divideScalar(hMag);
  const pHat = e > 1e-4 ? eVec.clone().divideScalar(e) : pos.clone().normalize();
  const qHat = new THREE.Vector3().crossVectors(wHat, pHat).normalize();

  const periapsis = p / (1 + e);
  const points: THREE.Vector3[] = [];

  if (e < 0.985) {
    for (let i = 0; i <= segments; i++) {
      const nu = (i / segments) * Math.PI * 2;
      const rad = p / (1 + e * Math.cos(nu));
      if (rad > 0 && rad < 140) {
        points.push(
          pHat
            .clone()
            .multiplyScalar(rad * Math.cos(nu))
            .addScaledVector(qHat, rad * Math.sin(nu))
        );
      }
    }
    return { points, isHyperbolic: false, eccentricity: e, periapsis };
  } else {
    const curX = pos.dot(pHat);
    const curY = pos.dot(qHat);
    const nuNow = Math.atan2(curY, curX);
    const nuMaxAsymp = Math.acos(-1 / Math.max(e, 1.001)) - 0.14;
    const nuStart = Math.max(-nuMaxAsymp, nuNow - 0.25);
    const nuEnd = Math.min(nuMaxAsymp, Math.max(nuNow + 1.4, nuMaxAsymp));

    for (let i = 0; i <= segments; i++) {
      const nu = nuStart + (i / segments) * (nuEnd - nuStart);
      const denom = 1 + e * Math.cos(nu);
      if (denom <= 0.04) continue;
      const rad = p / denom;
      if (rad > 0 && rad < 65) {
        points.push(
          pHat
            .clone()
            .multiplyScalar(rad * Math.cos(nu))
            .addScaledVector(qHat, rad * Math.sin(nu))
        );
      }
    }
    return { points, isHyperbolic: true, eccentricity: e, periapsis };
  }
}

function evaluateOrbitAlongDirection(
  traj: TrajectoryConfig,
  unitDir: THREE.Vector3
): { position: THREE.Vector3; velocity: THREE.Vector3; radius: number } {
  const s0 = getTrajectoryStateAtAnomaly(traj, 0);
  const s90 = getTrajectoryStateAtAnomaly(traj, 90);
  const pHat = s0.position.clone().normalize();
  const qHat = s90.position.clone().normalize();

  const cosNu = unitDir.dot(pHat);
  const sinNu = unitDir.dot(qHat);
  const nuRad = Math.atan2(sinNu, cosNu);
  const anomalyDeg = ((nuRad * RAD2DEG) + 360) % 360;

  const state = getTrajectoryStateAtAnomaly(traj, anomalyDeg);
  return {
    position: state.position,
    velocity: state.velocity,
    radius: state.position.length(),
  };
}

export function findOrbitalIntersections(
  trajectories: TrajectoryConfig[],
  toleranceSim = 0.78
): IntersectionNode[] {
  if (trajectories.length < 2) return [];

  const rawNodes: IntersectionNode[] = [];

  for (let i = 0; i < trajectories.length; i++) {
    for (let j = i + 1; j < trajectories.length; j++) {
      const ti = trajectories[i];
      const tj = trajectories[j];
      const ni = getOrbitPlaneNormal(ti);
      const nj = getOrbitPlaneNormal(tj);

      const lineDir = new THREE.Vector3().crossVectors(ni, nj);
      if (lineDir.lengthSq() < 1e-5) {
        lineDir.copy(getTrajectoryStateAtAnomaly(ti, 0).position.normalize());
      } else {
        lineDir.normalize();
      }

      for (const sign of [1, -1]) {
        const dir = lineDir.clone().multiplyScalar(sign);
        const evalI = evaluateOrbitAlongDirection(ti, dir);
        const evalJ = evaluateOrbitAlongDirection(tj, dir);
        const gap = Math.abs(evalI.radius - evalJ.radius);

        if (gap <= toleranceSim) {
          const midPos = evalI.position.clone().add(evalJ.position).multiplyScalar(0.5);
          rawNodes.push({
            position: midPos,
            trajectoryIds: [ti.id, tj.id],
            tangents: {
              [ti.id]: evalI.velocity.clone().normalize(),
              [tj.id]: evalJ.velocity.clone().normalize(),
            },
            radialGapSim: gap,
          });
        }
      }
    }
  }

  const merged: IntersectionNode[] = [];
  for (const node of rawNodes) {
    const existing = merged.find((m) => m.position.distanceTo(node.position) < 0.85);
    if (existing) {
      for (const tid of node.trajectoryIds) {
        if (!existing.trajectoryIds.includes(tid)) existing.trajectoryIds.push(tid);
        existing.tangents[tid] = node.tangents[tid];
      }
      existing.radialGapSim = Math.max(existing.radialGapSim, node.radialGapSim);
    } else {
      merged.push(node);
    }
  }

  merged.sort((a, b) => {
    if (b.trajectoryIds.length !== a.trajectoryIds.length) {
      return b.trajectoryIds.length - a.trajectoryIds.length;
    }
    return a.radialGapSim - b.radialGapSim;
  });

  return merged;
}

export function findOptimalSolarInjectionAnomaly(traj: TrajectoryConfig): number {
  let bestDeg = 0;
  let bestScore = -Infinity;

  for (let deg = 0; deg < 360; deg += 5) {
    const { position, velocity } = getTrajectoryStateAtAnomaly(traj, deg);
    const rHat = position.clone().normalize();
    const vHat = velocity.clone().normalize();
    const asympApprox = vHat.clone().multiplyScalar(0.84).addScaledVector(rHat, -0.54).normalize();
    const score = asympApprox.dot(SUN_DIRECTION);
    if (score > bestScore) {
      bestScore = score;
      bestDeg = deg;
    }
  }
  return bestDeg;
}
