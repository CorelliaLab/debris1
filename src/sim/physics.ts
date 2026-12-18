import * as THREE from 'three';
import {
  MU_SIM,
  NET_SAFE_REL_SPEED_MS,
  R_ATMO_BURN,
  R_PLANET,
  SAFE_BURNUP_DIAMETER_CM,
  SUN_DIRECTION,
  altKmToSimRadius,
  simRadiusToAltKm,
  simVelToKmS,
  simVelToMS,
} from './constants';
import {
  findOptimalSolarInjectionAnomaly,
  findOrbitalIntersections,
  getOrbitPlaneNormal,
  getTrajectoryStateAtAnomaly,
  sampleOsculatingOrbit,
} from './orbitalMath';
import type {
  DebrisParticle,
  ScenarioPreset,
  SimTelemetry,
  SwarmConfig,
  SwarmRuntimeState,
  TrajectoryConfig,
} from './types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _tmpV3 = new THREE.Vector3();
const _tmpV4 = new THREE.Vector3();
const _k1r = new THREE.Vector3();
const _k1v = new THREE.Vector3();
const _k2r = new THREE.Vector3();
const _k2v = new THREE.Vector3();
const _k3r = new THREE.Vector3();
const _k3v = new THREE.Vector3();
const _k4r = new THREE.Vector3();
const _k4v = new THREE.Vector3();
const _rWork = new THREE.Vector3();
const _vWork = new THREE.Vector3();

export class OrbitalSimulation {
  public trajectories: TrajectoryConfig[] = [];
  public particles: DebrisParticle[] = [];
  public swarmConfig: SwarmConfig;
  public swarm: SwarmRuntimeState;
  public simTime = 0;
  public initialSpreadSim = 0.001;

  private nextParticleId = 1;
  private manualPulseTimer = 0;
  private lastRecoilChargeTime = -10;
  private lastStatusMessage = 'Tracking orbital debris — swarm active';
  private lastStatusLevel: SimTelemetry['statusLevel'] = 'active';
  private statusHoldTimer = 0;

  constructor(initialPreset: ScenarioPreset) {
    this.swarmConfig = {
      enabled: true,
      disposalMode: 'net',
      routingMode: 'intersection',
      droneCount: 6,
      ringRadius: 1.35,
      collimationForce: 1.35,
      axialForce: 0.7,
      stationAnomalyDeg: 60,
      autoDeployNet: true,
    };

    this.swarm = this.createEmptySwarmState();
    this.loadPreset(initialPreset);
  }

  private createEmptySwarmState(): SwarmRuntimeState {
    return {
      position: new THREE.Vector3(8, 0, 0),
      targetPosition: new THREE.Vector3(8, 0, 0),
      normal: new THREE.Vector3(0, 0, -1),
      targetNormal: new THREE.Vector3(0, 0, -1),
      activeTrajectoryId: null,
      activeIntersection: null,
      allIntersections: [],
      pulseIntensity: 0,
      pulseType: 'collimating',
      rcsActivity: 0,
      divertActivity: 0,
      swarmDeltaVMs: 0,
      baselineTransitDeltaVMs: 0,
      attitudeReconfigs: 0,
      transitRelocations: 0,
      netState: 'stowed',
      netOpenFactor: 0,
      netBreachTimer: 0,
      netPosition: new THREE.Vector3(8, 0, -1.3),
      phaseLabel: 'STANDBY',
    };
  }

  public loadPreset(preset: ScenarioPreset): void {
    this.trajectories = preset.trajectories.map((t) => ({ ...t }));
    this.swarmConfig = {
      ...this.swarmConfig,
      ...preset.swarm,
    };
    this.resetSimulation(true);
  }

  public resetSimulation(snapSwarm = true): void {
    this.simTime = 0;
    this.nextParticleId = 1;
    this.particles = [];
    this.statusHoldTimer = 0;
    this.lastRecoilChargeTime = -10;
    this.swarm = this.createEmptySwarmState();

    for (let idx = 0; idx < this.trajectories.length; idx++) {
      this.spawnTrajectoryParticles(this.trajectories[idx], idx);
    }

    this.initialSpreadSim = Math.max(0.05, this.computeMeanCloudSpreadSim());
    this.updateIntersections();

    if (snapSwarm) {
      this.computeSwarmTarget(true);
      this.swarm.position.copy(this.swarm.targetPosition);
      this.swarm.normal.copy(this.swarm.targetNormal);
      this.updateNetPosition();
    }
  }

  public respawnAllParticles(): void {
    const prevSwarmPos = this.swarm.position.clone();
    const prevSwarmNorm = this.swarm.normal.clone();
    this.resetSimulation(false);
    this.swarm.position.copy(prevSwarmPos);
    this.swarm.normal.copy(prevSwarmNorm);
    this.computeSwarmTarget(false);
    this.updateNetPosition();
  }

  private spawnTrajectoryParticles(traj: TrajectoryConfig, seedIndex: number): void {
    const rand = mulberry32(4109 + seedIndex * 7919 + traj.particleCount * 31);
    const nominal = getTrajectoryStateAtAnomaly(traj, traj.initialAnomalyDeg);
    const count = traj.mode === 'single' ? 1 : Math.max(1, Math.min(120, Math.round(traj.particleCount)));

    // Build orthonormal Frenet frame at spawn location (tangent, radial, binormal)
    const tHat = nominal.velocity.clone().normalize();
    const rHat = nominal.position.clone().normalize();
    const nHat = new THREE.Vector3().crossVectors(rHat, tHat).normalize();
    const radialOrtho = new THREE.Vector3().crossVectors(tHat, nHat).normalize();

    for (let i = 0; i < count; i++) {
      const pos = nominal.position.clone();
      const vel = nominal.velocity.clone();

      if (count > 1) {
        // Uniform-ish spherical / cylindrical debris field around nominal center
        const u = rand() * 2 - 1;
        const theta = rand() * Math.PI * 2;
        const radScale = Math.cbrt(rand()) * traj.cloudSpread;
        const transverseR = Math.sqrt(Math.max(0, 1 - u * u)) * radScale;
        const alongTrack = u * radScale * 1.45;

        pos
          .addScaledVector(radialOrtho, Math.cos(theta) * transverseR)
          .addScaledVector(nHat, Math.sin(theta) * transverseR)
          .addScaledVector(tHat, alongTrack);

        // Velocity dispersion proportional to spread so cloud breathes realistically in LEO
        const vSpread = traj.cloudSpread * 0.14;
        vel
          .addScaledVector(radialOrtho, (rand() * 2 - 1) * vSpread)
          .addScaledVector(nHat, (rand() * 2 - 1) * vSpread)
          .addScaledVector(tHat, (rand() * 2 - 1) * vSpread * 0.45);
      }

      // Deterministic balanced magnetic assignment
      const isMagnetic =
        traj.magneticPercent >= 100
          ? true
          : traj.magneticPercent <= 0
            ? false
            : rand() * 100 < traj.magneticPercent;

      const sizeJitter = count === 1 ? 1.0 : 0.72 + rand() * 0.56;
      const diameterCm = Math.max(2, traj.debrisDiameterCm * sizeJitter);
      const visualScale =
        count === 1
          ? THREE.MathUtils.clamp(0.24 + (diameterCm / 60) * 0.16, 0.22, 0.42)
          : THREE.MathUtils.clamp(0.085 + (diameterCm / 65) * 0.11, 0.075, 0.21);

      const spinAxis = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();

      this.particles.push({
        id: this.nextParticleId++,
        trajectoryId: traj.id,
        position: pos,
        velocity: vel,
        spinAxis,
        spinAngle: rand() * Math.PI * 2,
        spinSpeed: 0.9 + rand() * 2.8,
        diameterCm,
        scale: visualScale,
        isMagnetic,
        state: 'orbiting',
        heat: 0,
        pulseGlow: 0,
        passes: 0,
        lastPassTime: -10,
        brakingProgress: 0,
        capturedOffset: new THREE.Vector3(
          (rand() - 0.5) * 0.45,
          (rand() - 0.5) * 0.45,
          (rand() - 0.5) * 0.55
        ),
        trail: [pos.clone()],
        trailTimer: 0,
      });
    }
  }

  public updateIntersections(): void {
    this.swarm.allIntersections = findOrbitalIntersections(this.trajectories, 0.78);
  }

  public triggerManualPulse(): void {
    this.manualPulseTimer = 0.65;
    this.swarm.pulseIntensity = 1.0;
    this.swarm.pulseType =
      this.swarmConfig.disposalMode === 'solar'
        ? 'prograde'
        : this.swarmConfig.disposalMode === 'atmosphere'
          ? 'braking'
          : 'collimating';

    // Apply an immediate gentle test bump to any magnetic debris currently near the ring
    for (const p of this.particles) {
      if (p.state !== 'orbiting' || !p.isMagnetic) continue;
      if (p.position.distanceTo(this.swarm.position) < this.swarmConfig.ringRadius * 2.2) {
        this.applyAxialMagneticPulse(p, 0.75);
      }
    }
    this.setTransientStatus('active', 'Manual magnetic repulsor test pulse fired', 2.0);
  }

  public deployCaptureNetManual(): void {
    if (this.swarmConfig.disposalMode !== 'net') return;
    if (this.swarm.netState === 'stowed' || this.swarm.netState === 'breached') {
      this.swarm.netState = 'deployed';
      this.setTransientStatus('active', 'Capture net deployed downstream of drone ring', 2.5);
    } else {
      this.swarm.netState = 'stowed';
      this.setTransientStatus('idle', 'Capture net stowed', 2.0);
    }
  }

  private setTransientStatus(level: SimTelemetry['statusLevel'], message: string, durationSec: number): void {
    this.lastStatusLevel = level;
    this.lastStatusMessage = message;
    this.statusHoldTimer = durationSec;
  }

  public step(rawDt: number, timeScale: number): void {
    const dtTotal = Math.min(rawDt, 0.05) * timeScale;
    if (dtTotal <= 0) return;

    // Substep RK4 integration for rock-solid orbital accuracy even at 5x speed
    const substeps = Math.max(2, Math.ceil(dtTotal / 0.012));
    const dt = dtTotal / substeps;

    for (let s = 0; s < substeps; s++) {
      this.simTime += dt;
      this.stepSub(dt);
    }

    // Decay visual timers
    this.swarm.pulseIntensity = Math.max(0, this.swarm.pulseIntensity - rawDt * 2.1);
    if (this.manualPulseTimer > 0) {
      this.manualPulseTimer = Math.max(0, this.manualPulseTimer - rawDt);
    }
    if (this.swarm.netBreachTimer > 0) {
      this.swarm.netBreachTimer = Math.max(0, this.swarm.netBreachTimer - rawDt);
      if (this.swarm.netBreachTimer === 0 && this.swarm.netState === 'breached') {
        this.swarm.netState = 'stowed';
      }
    }
    if (this.statusHoldTimer > 0) {
      this.statusHoldTimer = Math.max(0, this.statusHoldTimer - rawDt);
    }

    // Smooth capture net open animation
    const wantOpen =
      this.swarmConfig.disposalMode === 'net' &&
      (this.swarm.netState === 'deployed' || this.swarm.netState === 'catching')
        ? 1
        : 0;
    this.swarm.netOpenFactor += (wantOpen - this.swarm.netOpenFactor) * Math.min(1, rawDt * 5.5);
  }

  private stepSub(dt: number): void {
    this.computeSwarmTarget(false);
    this.advanceSwarmMotion(dt);
    this.updateNetPosition();

    // Check auto-net deployment in Net Capture mode
    if (
      this.swarmConfig.enabled &&
      this.swarmConfig.disposalMode === 'net' &&
      this.swarmConfig.autoDeployNet &&
      this.swarm.netState === 'stowed'
    ) {
      const magOrbiting = this.particles.filter((p) => p.state === 'orbiting' && p.isMagnetic);
      if (magOrbiting.length > 0) {
        const avgRelSpeed = this.computeMeanNetRelSpeedMs(magOrbiting);
        const collimation = this.computeCollimationPct();
        if (avgRelSpeed <= NET_SAFE_REL_SPEED_MS && (magOrbiting.length === 1 || collimation >= 55)) {
          this.swarm.netState = 'deployed';
          this.setTransientStatus(
            'success',
            'Safe capture velocity reached — unfurling capture net!',
            3.5
          );
        }
      }
    }

    const swarmAligned =
      this.swarm.position.distanceTo(this.swarm.targetPosition) < 0.45 &&
      this.swarm.normal.dot(this.swarm.targetNormal) > 0.88;

    for (const p of this.particles) {
      p.spinAngle += p.spinSpeed * dt;
      p.pulseGlow = Math.max(0, p.pulseGlow - dt * 1.4);

      if (p.state === 'captured') {
        // Gently hold captured debris inside the moving/stationed capture net basket
        _tmpV1.copy(this.swarm.netPosition).add(p.capturedOffset);
        p.position.lerp(_tmpV1, Math.min(1, dt * 8));
        p.velocity.set(0, 0, 0);
        continue;
      }

      if (p.state === 'burned_up' || p.state === 'ground_impact') {
        p.heat = Math.max(0, p.heat - dt * 0.6);
        continue;
      }

      if (p.state === 'escaped_solar') {
        // Keep streaming smoothly away toward the Sun for visual payoff
        this.integrateRK4(p, dt, false);
        this.recordTrail(p, dt, 0.045, 75);
        continue;
      }

      // Orbiting or actively burning in upper atmosphere
      this.integrateRK4(p, dt, true);

      // Apply magnetic repulsor ring physics when swarm is active & in position
      if (this.swarmConfig.enabled && p.isMagnetic && p.state === 'orbiting' && swarmAligned) {
        this.applyMagneticRingInteraction(p, dt);
      }

      // Capture Net interaction (just downstream of the drone ring)
      if (
        this.swarmConfig.disposalMode === 'net' &&
        (this.swarm.netState === 'deployed' || this.swarm.netState === 'catching') &&
        p.state === 'orbiting'
      ) {
        const distToNet = p.position.distanceTo(this.swarm.netPosition);
        const catchRadius = Math.max(0.72, this.swarmConfig.ringRadius * 0.68);
        if (distToNet < catchRadius) {
          const relSpeedMs = this.computeParticleNetRelSpeedMs(p);
          if (relSpeedMs <= NET_SAFE_REL_SPEED_MS * 1.15) {
            p.state = 'captured';
            this.swarm.netState = 'catching';
            p.pulseGlow = 1.0;
          } else {
            // Kinetic energy obliterated the net!
            this.swarm.netState = 'breached';
            this.swarm.netBreachTimer = 2.4;
            const breachMsg = p.isMagnetic
              ? `NET BREACHED (${Math.round(relSpeedMs)} m/s impact)! Brake further before deploying.`
              : `NET BREACHED by unbraked non-magnetic debris (${Math.round(relSpeedMs)} m/s)!`;
            this.setTransientStatus('danger', breachMsg, 4.0);
          }
        }
      }

      // Atmospheric thermal burn-up vs. ground impact check
      const r = p.position.length();
      if (r < R_ATMO_BURN) {
        p.state = 'burning';
        const depth = (R_ATMO_BURN - r) / (R_ATMO_BURN - R_PLANET);
        // Smaller debris heats up and vaporizes faster; large heavy chunks survive longer!
        const sizeFactor = SAFE_BURNUP_DIAMETER_CM / Math.max(4, p.diameterCm);
        p.heat = Math.min(1.5, p.heat + dt * (0.55 + depth * 2.4) * Math.min(2.2, sizeFactor));

        if (p.diameterCm <= SAFE_BURNUP_DIAMETER_CM && p.heat >= 1.0 && r > R_PLANET + 0.08) {
          p.state = 'burned_up';
          p.velocity.set(0, 0, 0);
        } else if (r <= R_PLANET + 0.06) {
          if (p.diameterCm > SAFE_BURNUP_DIAMETER_CM) {
            p.state = 'ground_impact';
            p.velocity.set(0, 0, 0);
            this.setTransientStatus(
              'danger',
              `SURFACE IMPACT! ${Math.round(p.diameterCm)} cm metallic fragment survived re-entry.`,
              4.5
            );
          } else {
            p.state = 'burned_up';
            p.velocity.set(0, 0, 0);
          }
        }
      } else if (p.heat > 0) {
        p.heat = Math.max(0, p.heat - dt * 0.4);
      }

      // Check hyperbolic Solar Escape condition
      const specificEnergy = 0.5 * p.velocity.lengthSq() - MU_SIM / r;
      if (specificEnergy > 0.15 && r > 18.0) {
        p.state = 'escaped_solar';
        this.setTransientStatus(
          'success',
          'Hyperbolic escape achieved — debris departing toward Solar vector!',
          4.0
        );
      }

      // Record visual trail for single pieces, burning particles, or solar escapees
      const shouldTrail =
        this.particles.length <= 6 || p.state === 'burning' || specificEnergy > -4.0;
      if (shouldTrail) {
        this.recordTrail(p, dt, p.state === 'burning' ? 0.025 : 0.06, 64);
      }
    }
  }

  private recordTrail(p: DebrisParticle, dt: number, interval: number, maxLen: number): void {
    p.trailTimer += dt;
    if (p.trailTimer >= interval) {
      p.trailTimer = 0;
      p.trail.push(p.position.clone());
      if (p.trail.length > maxLen) {
        p.trail.shift();
      }
    }
  }

  private computeAccel(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    diameterCm: number,
    includeDrag: boolean,
    out: THREE.Vector3
  ): void {
    const r2 = pos.lengthSq();
    const r = Math.sqrt(Math.max(0.01, r2));
    // Exact Newtonian central gravity
    out.copy(pos).multiplyScalar(-MU_SIM / (r2 * r));

    if (includeDrag && r < R_ATMO_BURN) {
      const altitudeAboveSurface = Math.max(0, r - R_PLANET);
      const density = Math.exp(-altitudeAboveSurface / 0.18);
      // Larger debris has higher ballistic coefficient (lower drag deceleration per unit mass)
      const invBallistic = Math.min(2.2, 16 / Math.max(5, diameterCm));
      const speed = vel.length();
      const dragMag = 0.48 * density * invBallistic * speed;
      out.addScaledVector(vel, -dragMag);
    }
  }

  private integrateRK4(p: DebrisParticle, dt: number, includeDrag: boolean): void {
    const r0 = p.position;
    const v0 = p.velocity;

    _k1r.copy(v0);
    this.computeAccel(r0, v0, p.diameterCm, includeDrag, _k1v);

    _rWork.copy(r0).addScaledVector(_k1r, 0.5 * dt);
    _vWork.copy(v0).addScaledVector(_k1v, 0.5 * dt);
    _k2r.copy(_vWork);
    this.computeAccel(_rWork, _vWork, p.diameterCm, includeDrag, _k2v);

    _rWork.copy(r0).addScaledVector(_k2r, 0.5 * dt);
    _vWork.copy(v0).addScaledVector(_k2v, 0.5 * dt);
    _k3r.copy(_vWork);
    this.computeAccel(_rWork, _vWork, p.diameterCm, includeDrag, _k3v);

    _rWork.copy(r0).addScaledVector(_k3r, dt);
    _vWork.copy(v0).addScaledVector(_k3v, dt);
    _k4r.copy(_vWork);
    this.computeAccel(_rWork, _vWork, p.diameterCm, includeDrag, _k4v);

    p.position
      .addScaledVector(_k1r, dt / 6)
      .addScaledVector(_k2r, dt / 3)
      .addScaledVector(_k3r, dt / 3)
      .addScaledVector(_k4r, dt / 6);

    p.velocity
      .addScaledVector(_k1v, dt / 6)
      .addScaledVector(_k2v, dt / 3)
      .addScaledVector(_k3v, dt / 3)
      .addScaledVector(_k4v, dt / 6);
  }

  /**
   * Computes where the drone ring should station itself & how it should orient its normal.
   * Supports both Shared Orbital Intersection Node pivoting (high energy savings!) and
   * Progressive Transit mode (flies sequentially to each orbit).
   */
  private computeSwarmTarget(isInit: boolean): void {
    const activeTrajIds = new Set<string>();
    for (const p of this.particles) {
      if (p.state === 'orbiting' && p.isMagnetic) {
        activeTrajIds.add(p.trajectoryId);
      }
    }

    if (activeTrajIds.size === 0) {
      this.swarm.phaseLabel = 'ALL CLEAR';
      if (isInit && this.trajectories.length > 0) {
        const st = getTrajectoryStateAtAnomaly(this.trajectories[0], this.swarmConfig.stationAnomalyDeg);
        this.swarm.targetPosition.copy(st.position);
        this.swarm.targetNormal.copy(st.velocity).normalize();
      }
      return;
    }

    // Check if Shared Intersection Node routing applies
    const sharedNode =
      this.swarmConfig.routingMode === 'intersection'
        ? this.swarm.allIntersections.find(
            (n) => n.trajectoryIds.filter((id) => activeTrajIds.has(id)).length >= 2
          ) ?? null
        : null;

    if (sharedNode) {
      this.swarm.activeIntersection = sharedNode;
      this.swarm.targetPosition.copy(sharedNode.position);

      // Predictive lookahead: align ring attitude to whichever intersecting trajectory is arriving soonest!
      let bestTrajId: string | null = null;
      let bestScore = Infinity;

      for (const tid of sharedNode.trajectoryIds) {
        if (!activeTrajIds.has(tid)) continue;

        let minApproachScore = Infinity;
        for (const p of this.particles) {
          if (p.trajectoryId !== tid || p.state !== 'orbiting' || !p.isMagnetic) continue;
          _tmpV1.subVectors(sharedNode.position, p.position);
          const dist = _tmpV1.length();
          if (dist < this.swarmConfig.ringRadius * 1.45) {
            // Debris is currently passing through the ring — lock immediately!
            minApproachScore = Math.min(minApproachScore, dist * 0.05);
          } else {
            const dotApproach = _tmpV1.dot(p.velocity) / (dist * Math.max(0.1, p.velocity.length()));
            // Favor debris approaching the node (dot > 0) over debris receding away
            const score = dotApproach > -0.1 ? dist * (1.35 - 0.5 * dotApproach) : dist + 25;
            minApproachScore = Math.min(minApproachScore, score);
          }
        }

        if (minApproachScore < bestScore) {
          bestScore = minApproachScore;
          bestTrajId = tid;
        }
      }

      if (bestTrajId) {
        if (!isInit && this.swarm.activeTrajectoryId && this.swarm.activeTrajectoryId !== bestTrajId) {
          // Attitude reconfiguration at the shared node!
          this.swarm.attitudeReconfigs++;
          this.swarm.swarmDeltaVMs += 2.2; // Tiny RCS attitude pivot impulse
          this.swarm.baselineTransitDeltaVMs += 68.0; // Avoided orbital plane-change relocation
        }
        this.swarm.activeTrajectoryId = bestTrajId;
        const tangent = sharedNode.tangents[bestTrajId];
        if (tangent) {
          this.swarm.targetNormal.copy(tangent).normalize();
        }
      }
      this.swarm.phaseLabel = 'INTERSECTION PIVOT';
      return;
    }

    // Progressive Transit Mode (or single active trajectory)
    this.swarm.activeIntersection = null;
    let targetTraj =
      this.trajectories.find((t) => t.id === this.swarm.activeTrajectoryId && activeTrajIds.has(t.id)) ??
      this.trajectories.find((t) => activeTrajIds.has(t.id)) ??
      this.trajectories[0];

    if (!targetTraj) return;

    if (!isInit && this.swarm.activeTrajectoryId && this.swarm.activeTrajectoryId !== targetTraj.id) {
      this.swarm.transitRelocations++;
      const prevTraj = this.trajectories.find((t) => t.id === this.swarm.activeTrajectoryId);
      const planeDelta = prevTraj
        ? Math.abs(prevTraj.inclinationDeg - targetTraj.inclinationDeg) +
          Math.abs(prevTraj.raanDeg - targetTraj.raanDeg) * 0.5
        : 35;
      const transitCost = 42 + planeDelta * 1.45;
      this.swarm.swarmDeltaVMs += transitCost;
      this.swarm.baselineTransitDeltaVMs += transitCost;
    }

    this.swarm.activeTrajectoryId = targetTraj.id;

    const anomalyDeg =
      this.swarmConfig.disposalMode === 'solar'
        ? findOptimalSolarInjectionAnomaly(targetTraj)
        : this.swarmConfig.stationAnomalyDeg;

    const station = getTrajectoryStateAtAnomaly(targetTraj, anomalyDeg);
    this.swarm.targetPosition.copy(station.position);
    this.swarm.targetNormal.copy(station.velocity).normalize();
    this.swarm.phaseLabel =
      this.swarmConfig.disposalMode === 'solar'
        ? 'MASS DRIVER GATE'
        : this.swarmConfig.disposalMode === 'atmosphere'
          ? 'DE-ORBIT GATE'
          : 'COLLIMATION GATE';
  }

  private advanceSwarmMotion(dt: number): void {
    // Translate ring position toward target (divert thrusters)
    const posErr = this.swarm.position.distanceTo(this.swarm.targetPosition);
    if (posErr > 0.02) {
      const moveSpeed = Math.min(posErr, dt * 6.5);
      _tmpV1.subVectors(this.swarm.targetPosition, this.swarm.position).normalize();
      this.swarm.position.addScaledVector(_tmpV1, moveSpeed);
      this.swarm.divertActivity = THREE.MathUtils.clamp(posErr * 0.85, 0.25, 1.0);
      this.swarm.swarmDeltaVMs += moveSpeed * 11.5; // Continuous station/transit fuel cost
    } else {
      this.swarm.position.copy(this.swarm.targetPosition);
      this.swarm.divertActivity = Math.max(0, this.swarm.divertActivity - dt * 4.5);
    }

    // Rotate ring normal toward target normal (MKV-L attitude RCS pulses!)
    const dot = THREE.MathUtils.clamp(this.swarm.normal.dot(this.swarm.targetNormal), -1, 1);
    const angle = Math.acos(dot);
    if (angle > 0.008) {
      const rotStep = Math.min(1, dt * 5.8);
      this.swarm.normal.lerp(this.swarm.targetNormal, rotStep).normalize();
      this.swarm.rcsActivity = THREE.MathUtils.clamp(angle * 2.2, 0.35, 1.0);
    } else {
      this.swarm.normal.copy(this.swarm.targetNormal);
      // Subtle station-keeping micro-RCS jitter like the MKV hover test
      this.swarm.rcsActivity = Math.max(0.08, this.swarm.rcsActivity - dt * 3.5);
    }
  }

  private updateNetPosition(): void {
    this.swarm.netPosition
      .copy(this.swarm.position)
      .addScaledVector(this.swarm.normal, 1.38);
  }

  /**
   * Electromagnetic repulsor ring physics:
   * 1) Radial magnetic pinch focuses dispersed debris clouds toward the ring axis (stream shaping).
   * 2) Discrete axial pulse per orbital pass brakes (Net/Atmo) or boosts (Solar) the debris.
   */
  private applyMagneticRingInteraction(p: DebrisParticle, dt: number): void {
    _tmpV1.subVectors(p.position, this.swarm.position);
    const axial = _tmpV1.dot(this.swarm.normal);
    if (Math.abs(axial) > 1.15) return;

    // Radial offset vector inside ring plane
    _tmpV2.copy(_tmpV1).addScaledVector(this.swarm.normal, -axial);
    const radialDist = _tmpV2.length();
    const aperture = this.swarmConfig.ringRadius * 1.48;
    if (radialDist > aperture) return;

    // Ensure particle is traveling roughly through the gate (not crossing perpendicular during pivot)
    const speed = p.velocity.length();
    if (speed < 0.1) return;
    const alignDot = p.velocity.dot(this.swarm.normal) / speed;
    if (alignDot < 0.58) return;

    // 1. CONTINUOUS RADIAL COLLIMATION (magnetic lens pinching dispersed cloud into a thin laminar stream)
    const pinchStrength = this.swarmConfig.collimationForce;
    if (pinchStrength > 0.01) {
      // Transverse velocity perpendicular to ring normal
      const vAxial = p.velocity.dot(this.swarm.normal);
      _tmpV3.copy(p.velocity).addScaledVector(this.swarm.normal, -vAxial);

      // Strong magnetic pinch toward the ring axis + phase-space transverse damping
      const radialFalloff = 1 - Math.min(0.6, (radialDist / aperture) * 0.35);
      p.velocity.addScaledVector(_tmpV2, -pinchStrength * 4.4 * radialFalloff * dt);
      p.velocity.addScaledVector(_tmpV3, -pinchStrength * 6.8 * dt);
      // Direct gentle centering toward the ring centerline so the stream visibly narrows each pass
      p.position.addScaledVector(_tmpV2, -pinchStrength * 2.25 * dt);

      // In Net Capture mode, gently match axial speed dispersion toward the local reference circular velocity
      // so orbital shear stops re-dispersing particles into mismatched altitudes!
      if (this.swarmConfig.disposalMode === 'net') {
        const rRing = Math.max(R_ATMO_BURN + 0.8, this.swarm.position.length());
        const vRef = Math.sqrt(MU_SIM / rRing);
        const speedErr = vAxial - vRef;
        p.velocity.addScaledVector(this.swarm.normal, -speedErr * pinchStrength * 2.2 * dt);
      }

      if (radialDist > 0.08) {
        p.pulseGlow = Math.max(p.pulseGlow, 0.8);
        this.swarm.pulseIntensity = Math.max(this.swarm.pulseIntensity, 0.82);
        this.swarm.pulseType = 'collimating';
      }
    }

    // 2. AXIAL MAGNETIC IMPULSE (1 crisp pulse per orbital pass across the ring midplane)
    const passCooldown = 2.1;
    if (Math.abs(axial) < 0.42 && this.simTime - p.lastPassTime > passCooldown) {
      this.applyAxialMagneticPulse(p, 1.0);
    }
  }

  private applyAxialMagneticPulse(p: DebrisParticle, scaleMult: number): void {
    p.passes++;
    p.lastPassTime = this.simTime;
    p.pulseGlow = 1.0;
    this.swarm.pulseIntensity = 1.0;

    // Charge modest reaction-thruster recoil compensation once per passing stream wave
    if (this.simTime - this.lastRecoilChargeTime > 1.35) {
      this.lastRecoilChargeTime = this.simTime;
      this.swarm.swarmDeltaVMs += 0.45 * scaleMult;
    }

    const vHat = _tmpV4.copy(p.velocity).normalize();
    const force = this.swarmConfig.axialForce * scaleMult;
    const mode = this.swarmConfig.disposalMode;

    if (mode === 'net') {
      this.swarm.pulseType = 'braking';
      // Progressively brake relative velocity toward safe net rendezvous window (~4-5 passes)
      p.brakingProgress = Math.min(1.0, p.brakingProgress + 0.25 * force);

      // Keep staging orbit safely above atmosphere while trimming excess eccentricity & velocity dispersion
      const rRing = this.swarm.position.length();
      const vCircRing = Math.sqrt(MU_SIM / Math.max(R_ATMO_BURN + 1.0, rRing));
      const osc = sampleOsculatingOrbit(p.position, p.velocity, 12);
      if (osc.periapsis > R_ATMO_BURN + 1.15 && p.velocity.length() > vCircRing * 0.96) {
        const trimDv = Math.min(0.16, 0.09 * force);
        p.velocity.addScaledVector(vHat, -trimDv);
      } else {
        // Gentle circularizing trim to keep the stream safely out of atmospheric drag before net catch
        const targetVel = _tmpV1.copy(this.swarm.normal).multiplyScalar(vCircRing);
        p.velocity.lerp(targetVel, Math.min(0.45, 0.22 * force));
      }
    } else if (mode === 'atmosphere') {
      this.swarm.pulseType = 'braking';
      // Pure retrograde magnetic pulse collapses opposite-side perigee into the atmosphere!
      const dv = 0.42 * force;
      p.velocity.addScaledVector(vHat, -dv);
    } else if (mode === 'solar') {
      this.swarm.pulseType = 'prograde';
      // Prograde magnetic accelerator pulse pumps orbital energy until hyperbolic escape!
      const r = p.position.length();
      const curV = p.velocity.length();
      const eps = 0.5 * curV * curV - MU_SIM / r;
      const dv = 0.92 * force;
      p.velocity.addScaledVector(vHat, dv);

      // Once orbital energy approaches escape, vector exit smoothly toward the distant Sun beacon
      if (eps > -12.0) {
        p.velocity.addScaledVector(SUN_DIRECTION, 0.58 * force);
      }
    }
  }

  public computeParticleNetRelSpeedMs(p: DebrisParticle): number {
    // Represents closing speed relative to the staged capture net collector:
    // starts at ~1,450 m/s hypervelocity offset and drops cleanly as magnetic braking accumulates
    const rawSpeedMs = simVelToMS(p.velocity.length());
    const baseMismatch = Math.max(950, rawSpeedMs * 0.22);
    const remainingFactor = Math.pow(Math.max(0, 1 - p.brakingProgress), 1.35);
    return Math.max(18, baseMismatch * remainingFactor);
  }

  private computeMeanNetRelSpeedMs(particles: DebrisParticle[]): number {
    if (particles.length === 0) return 0;
    let sum = 0;
    for (const p of particles) sum += this.computeParticleNetRelSpeedMs(p);
    return sum / particles.length;
  }

  /**
   * Measures true cross-track orbital tube spread (perpendicular distance from the trajectory's
   * orbital plane + radial dispersion from its reference orbit radius), unaffected by benign
   * along-track longitudinal streaming around Earth.
   */
  public computeMeanCloudSpreadSim(): number {
    const groups = new Map<string, DebrisParticle[]>();
    for (const p of this.particles) {
      if (p.state !== 'orbiting' || !p.isMagnetic) continue;
      let arr = groups.get(p.trajectoryId);
      if (!arr) {
        arr = [];
        groups.set(p.trajectoryId, arr);
      }
      arr.push(p);
    }

    let totalSpread = 0;
    let groupCount = 0;

    for (const [tid, arr] of groups.entries()) {
      if (arr.length <= 1) continue;
      const traj = this.trajectories.find((t) => t.id === tid);
      if (!traj) continue;

      const planeNormal = getOrbitPlaneNormal(traj);
      // Compute mean radius of the current stream so radial shifting during net/atmo braking doesn't inflate spread
      let rMean = 0;
      for (const p of arr) rMean += p.position.length();
      rMean /= arr.length;

      let sumSq = 0;
      for (const p of arr) {
        const outOfPlane = p.position.dot(planeNormal);
        const radialDev = p.position.length() - rMean;
        sumSq += outOfPlane * outOfPlane + radialDev * radialDev;
      }
      totalSpread += Math.sqrt(sumSq / arr.length);
      groupCount++;
    }

    return groupCount > 0 ? totalSpread / groupCount : 0;
  }

  public computeCollimationPct(): number {
    const curSpread = this.computeMeanCloudSpreadSim();
    if (this.initialSpreadSim <= 0.06 || curSpread === 0) return 100;
    const ratio = curSpread / this.initialSpreadSim;
    return THREE.MathUtils.clamp((1 - ratio) * 112, 0, 100);
  }

  public getTelemetry(): SimTelemetry {
    let orbitingCount = 0;
    let magneticOrbitingCount = 0;
    let capturedCount = 0;
    let burnedUpCount = 0;
    let groundImpactCount = 0;
    let escapedSolarCount = 0;
    let speedSum = 0;
    let altSum = 0;
    let diamSum = 0;
    let maxPasses = 0;
    let maxEscapeRatio = 0;

    const magOrbiting: DebrisParticle[] = [];

    // Precompute initial bound orbital energy per trajectory for invariant Keplerian escape progress
    const trajBaseEnergy = new Map<string, number>();
    for (const t of this.trajectories) {
      const a0 = altKmToSimRadius(t.altitudeKm);
      trajBaseEnergy.set(t.id, -MU_SIM / (2 * a0));
    }

    for (const p of this.particles) {
      maxPasses = Math.max(maxPasses, p.passes);
      if (p.state === 'orbiting' || p.state === 'burning') {
        orbitingCount++;
        speedSum += simVelToKmS(p.velocity.length());
        altSum += simRadiusToAltKm(p.position.length());
        diamSum += p.diameterCm;

        // True invariant specific orbital energy epsilon = v^2/2 - mu/r (0 at exact escape!)
        const r = Math.max(1, p.position.length());
        const eps = 0.5 * p.velocity.lengthSq() - MU_SIM / r;
        const eps0 = trajBaseEnergy.get(p.trajectoryId) ?? -20;
        const escRatio = THREE.MathUtils.clamp((eps - eps0) / Math.abs(eps0), 0, 1);
        maxEscapeRatio = Math.max(maxEscapeRatio, escRatio);

        if (p.isMagnetic && p.state === 'orbiting') {
          magneticOrbitingCount++;
          magOrbiting.push(p);
        }
      } else if (p.state === 'captured') {
        capturedCount++;
      } else if (p.state === 'burned_up') {
        burnedUpCount++;
      } else if (p.state === 'ground_impact') {
        groundImpactCount++;
      } else if (p.state === 'escaped_solar') {
        escapedSolarCount++;
        maxEscapeRatio = 1.0;
      }
    }

    const meanSpeedKmS = orbitingCount > 0 ? speedSum / orbitingCount : 0;
    const meanAltKm = orbitingCount > 0 ? altSum / orbitingCount : 0;
    const meanDiameterCm =
      orbitingCount > 0
        ? diamSum / orbitingCount
        : this.trajectories[0]?.debrisDiameterCm ?? 12;

    const spreadSim = this.computeMeanCloudSpreadSim();
    const streamSpreadKm = spreadSim * 184.6;
    const collimationPct = this.computeCollimationPct();
    const netRelativeSpeedMs = this.computeMeanNetRelSpeedMs(magOrbiting);
    const netSafeToCatch = magOrbiting.length > 0 && netRelativeSpeedMs <= NET_SAFE_REL_SPEED_MS;
    const burnupCasualtyRisk = meanDiameterCm > SAFE_BURNUP_DIAMETER_CM;

    let nodeEnergySavedPct: number | null = null;
    if (this.swarm.activeIntersection && this.swarm.baselineTransitDeltaVMs > 10) {
      const saved =
        ((this.swarm.baselineTransitDeltaVMs - this.swarm.swarmDeltaVMs) /
          this.swarm.baselineTransitDeltaVMs) *
        100;
      nodeEnergySavedPct = THREE.MathUtils.clamp(saved, 0, 97);
    } else if (this.swarm.activeIntersection) {
      nodeEnergySavedPct = 92; // Projected analytical savings at detected shared node
    }

    // Determine contextual mission banner
    let statusLevel: SimTelemetry['statusLevel'] = 'active';
    let statusMessage = '';

    if (this.statusHoldTimer > 0) {
      statusLevel = this.lastStatusLevel;
      statusMessage = this.lastStatusMessage;
    } else if (!this.swarmConfig.enabled) {
      statusLevel = 'idle';
      statusMessage = 'Swarm repulsors disengaged — pure Keplerian orbital coast';
    } else if (magneticOrbitingCount === 0) {
      if (groundImpactCount > 0) {
        statusLevel = 'danger';
        statusMessage = `Warning: ${groundImpactCount} large fragment(s) survived re-entry! Use Net Capture or Solar Ejection.`;
      } else if (capturedCount > 0 || burnedUpCount > 0 || escapedSolarCount > 0) {
        statusLevel = 'success';
        const nonMagLeft = orbitingCount;
        statusMessage =
          nonMagLeft > 0
            ? `Magnetic debris cleared! (${nonMagLeft} non-magnetic fragment${nonMagLeft > 1 ? 's' : ''} unaffected by repulsors)`
            : 'All tracked magnetic debris successfully cleared!';
      } else {
        statusLevel = 'idle';
        statusMessage = 'No magnetic debris active in orbit';
      }
    } else if (this.swarmConfig.disposalMode === 'atmosphere' && burnupCasualtyRisk) {
      statusLevel = 'warning';
      statusMessage = `CAUTION: Avg debris ${Math.round(meanDiameterCm)} cm exceeds ${SAFE_BURNUP_DIAMETER_CM} cm burn-up limit — ground casualty risk!`;
    } else if (this.swarm.activeIntersection) {
      statusLevel = 'active';
      statusMessage = `Stationed at shared orbital node (${this.swarm.activeIntersection.trajectoryIds.length} orbits) — pivoting attitude in place`;
    } else if (this.swarmConfig.disposalMode === 'net') {
      if (this.swarm.netState === 'deployed' || this.swarm.netState === 'catching') {
        statusLevel = 'success';
        statusMessage = 'Capture net open — collecting braked debris stream';
      } else {
        statusLevel = 'active';
        statusMessage = `Collimating stream (${Math.round(collimationPct)}%) & braking for net capture (${Math.round(netRelativeSpeedMs)} m/s rel)`;
      }
    } else if (this.swarmConfig.disposalMode === 'atmosphere') {
      statusLevel = 'active';
      statusMessage = `Retrograde magnetic pulses collapsing perigee into safe burn-up shell (≤${SAFE_BURNUP_DIAMETER_CM} cm)`;
    } else {
      statusLevel = 'active';
      statusMessage = `Prograde magnetic mass-driver accelerating debris toward Sun escape (${Math.round(maxEscapeRatio * 100)}%)`;
    }

    return {
      simTime: this.simTime,
      totalDebris: this.particles.length,
      orbitingCount,
      magneticOrbitingCount,
      capturedCount,
      burnedUpCount,
      groundImpactCount,
      escapedSolarCount,
      meanSpeedKmS,
      meanAltKm,
      streamSpreadKm,
      collimationPct,
      totalPasses: maxPasses,
      netRelativeSpeedMs,
      netSafeToCatch,
      meanDiameterCm,
      burnupCasualtyRisk,
      solarEscapeProgressPct: Math.min(100, maxEscapeRatio * 100),
      swarmDeltaVMs: this.swarm.swarmDeltaVMs,
      nodeEnergySavedPct,
      statusLevel,
      statusMessage,
    };
  }
}
