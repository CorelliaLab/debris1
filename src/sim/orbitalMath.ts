import * as THREE from 'three';
import { MU_SIM, SUN_DIRECTION, altKmToSimRadius } from './constants';
import type { IntersectionNode, TrajectoryConfig } from './types';

const DEG2RAD = Math.PI / 180;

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

  // Perifocal coordinates
  const xP = r * Math.cos(nu);
  const yP = r * Math.sin(nu);

  const vFac = Math.sqrt(mu / p);
  const vxP = -vFac * Math.sin(nu);
  const vyP = vFac * (e + Math.cos(nu));

  // Standard ECI rotation matrix components (Z_eci = north pole)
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

  // Map ECI (X, Y, Z_north) -> Three.js Y-up (X, Z_north, -Y)
  return {
    position: new THREE.Vector3(xEci, zEci, -yEci),
    velocity: new THREE.Vector3(vxEci, vzEci, -vyEci),
  };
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

/**
 * Compute the unit orbital angular momentum normal (plane normal) for a trajectory in Three.js Y-up coords.
 */
export function getOrbitPlaneNormal(traj: TrajectoryConfig): THREE.Vector3 {
  const s0 = getTrajectoryStateAtAnomaly(traj, 0);
  return new THREE.Vector3().crossVectors(s0.position, s0.velocity).normalize();
}

/**
 * Sample points along a trajectory's nominal Keplerian ellipse.
 */
export function sampleNominalOrbit(traj: TrajectoryConfig, segments = 160): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const deg = (i / segments) * 360;
    pts.push(getTrajectoryStateAtAnomaly(traj, deg).position);
  }
  return pts;
}

/**
 * Compute osculating orbit curve (ellipse or escape hyperbola) directly from an arbitrary (r, v) state.
 */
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

  // Eccentricity vector e = ((v^2 - mu/r)*r - (r.v)*v) / mu
  const rDotV = pos.dot(vel);
  const eVec = pos
    .clone()
    .multiplyScalar(v2 - mu / r)
    .addScaledVector(vel, -rDotV)
    .divideScalar(mu);
  const e = eVec.length();
  const p = (hMag * hMag) / mu;

  // Orthonormal perifocal basis in 3D
  const wHat = h.clone().divideScalar(hMag);
  let pHat: THREE.Vector3;
  if (e > 1e-4) {
    pHat = eVec.clone().divideScalar(e);
  } else {
    pHat = pos.clone().normalize();
  }
  const qHat = new THREE.Vector3().crossVectors(wHat, pHat).normalize();

  const periapsis = p / (1 + e);
  const points: THREE.Vector3[] = [];

  if (e < 0.985) {
    for (let i = 0; i <= segments; i++) {
      const nu = (i / segments) * Math.PI * 2;
      const rad = p / (1 + e * Math.cos(nu));
      if (rad > 0 && rad < 140) {
        const pt = pHat
          .clone()
          .multiplyScalar(rad * Math.cos(nu))
          .addScaledVector(qHat, rad * Math.sin(nu));
        points.push(pt);
      }
    }
    return { points, isHyperbolic: false, eccentricity: e, periapsis };
  } else {
    // Parabolic / hyperbolic escape trajectory — sample forward from current true anomaly out to max radius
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
        const pt = pHat
          .clone()
          .multiplyScalar(rad * Math.cos(nu))
          .addScaledVector(qHat, rad * Math.sin(nu));
        points.push(pt);
      }
    }
    return { points, isHyperbolic: true, eccentricity: e, periapsis };
  }
}

/**
 * Evaluate a trajectory's orbital radius & tangent velocity along a given unit direction lying in its plane.
 */
function evaluateOrbitAlongDirection(
  traj: TrajectoryConfig,
  unitDir: THREE.Vector3
): { position: THREE.Vector3; velocity: THREE.Vector3; radius: number; anomalyDeg: number } {
  const s0 = getTrajectoryStateAtAnomaly(traj, 0);
  const s90 = getTrajectoryStateAtAnomaly(traj, 90);
  const pHat = s0.position.clone().normalize();
  const qHat = s90.position.clone().normalize();

  const cosNu = unitDir.dot(pHat);
  const sinNu = unitDir.dot(qHat);
  const nuRad = Math.atan2(sinNu, cosNu);
  const anomalyDeg = ((nuRad * 180) / Math.PI + 360) % 360;

  const state = getTrajectoryStateAtAnomaly(traj, anomalyDeg);
  return {
    position: state.position,
    velocity: state.velocity,
    radius: state.position.length(),
    anomalyDeg,
  };
}

/**
 * Analytically finds 3D intersection nodes between pairs of orbital trajectories.
 * Two inclined orbits through Earth's center always share a line of nodes; if their
 * radii at either node are within `toleranceSim`, the drone swarm can park at that node
 * and simply pivot its attitude as debris from each trajectory passes through.
 */
export function findOrbitalIntersections(
  trajectories: TrajectoryConfig[],
  toleranceSim = 0.72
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
        // Nearly coplanar orbits: check if radii match around 0 deg / 180 deg
        const fallbackDir = getTrajectoryStateAtAnomaly(ti, 0).position.normalize();
        lineDir.copy(fallbackDir);
      } else {
        lineDir.normalize();
      }

      // Check both +lineDir (ascending crossing) and -lineDir (descending crossing)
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

  // Merge nodes that sit close together in 3D (e.g., 3 trajectories sharing a triple node)
  const merged: IntersectionNode[] = [];
  for (const node of rawNodes) {
    const existing = merged.find((m) => m.position.distanceTo(node.position) < 0.85);
    if (existing) {
      for (const tid of node.trajectoryIds) {
        if (!existing.trajectoryIds.includes(tid)) {
          existing.trajectoryIds.push(tid);
        }
        existing.tangents[tid] = node.tangents[tid];
      }
      existing.radialGapSim = Math.max(existing.radialGapSim, node.radialGapSim);
    } else {
      merged.push(node);
    }
  }

  // Sort by highest trajectory coverage first, then tightest radial match
  merged.sort((a, b) => {
    if (b.trajectoryIds.length !== a.trajectoryIds.length) {
      return b.trajectoryIds.length - a.trajectoryIds.length;
    }
    return a.radialGapSim - b.radialGapSim;
  });

  return merged;
}

/**
 * Find the optimal orbital true anomaly for prograde magnetic kicks so the resulting
 * hyperbolic departure trajectory points toward the Sun direction beacon.
 */
export function findOptimalSolarInjectionAnomaly(traj: TrajectoryConfig): number {
  let bestDeg = 0;
  let bestScore = -Infinity;

  for (let deg = 0; deg < 360; deg += 5) {
    const { position, velocity } = getTrajectoryStateAtAnomaly(traj, deg);
    const rHat = position.clone().normalize();
    const vHat = velocity.clone().normalize();
    // On a barely-hyperbolic escape (e ~ 1.15), the outgoing asymptote points ~58 deg ahead of vHat
    // (roughly rotated ~32 deg backward from vHat toward -rHat at periapsis).
    const asympApprox = vHat.clone().multiplyScalar(0.84).addScaledVector(rHat, -0.54).normalize();
    const score = asympApprox.dot(SUN_DIRECTION);
    if (score > bestScore) {
      bestScore = score;
      bestDeg = deg;
    }
  }
  return bestDeg;
}
