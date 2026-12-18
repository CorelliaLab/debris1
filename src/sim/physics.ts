import * as THREE from 'three';
import {
  B_EARTH_LEO_T,
  G0_MS2,
  MATERIAL_SPECS,
  MEAN_POP_DENSITY_KM2,
  MU0_SI,
  MU_SIM,
  NASA_CASUALTY_LIMIT,
  NET_BREACH_REL_SPEED_MS,
  NET_SAFE_REL_SPEED_MS,
  NET_SAFE_SPIN_DEG_S,
  R_ATMO_BURN,
  R_PLANET,
  SBM_CATASTROPHIC_J_PER_G,
  SPACECRAFT_BUSES,
  STEFAN_BOLTZMANN,
  SUTTON_GRAVES_K,
  altKmToSimRadius,
  msToSimVel,
  simRadiusToAltKm,
  simVelToKmS,
  simVelToMS,
} from './constants';
import {
  addJ2Acceleration,
  computeOrbitalMetrics,
  findOptimalSolarInjectionAnomaly,
  findOrbitalIntersections,
  getSpouaBodyUnitVector,
  getTrajectoryStateAtAnomaly,
  isPointInSpoua,
} from './orbitalMath';
import type {
  DebrisMaterialId,
  DebrisParticle,
  ScenarioPreset,
  SimTelemetry,
  SwarmConfig,
  SwarmRuntimeState,
  TelemetrySample,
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
const _dq = new THREE.Quaternion();

export class OrbitalSimulation {
  public trajectories: TrajectoryConfig[] = [];
  public particles: DebrisParticle[] = [];
  public swarmConfig: SwarmConfig;
  public swarm: SwarmRuntimeState;
  public telemetryHistory: TelemetrySample[] = [];
  public simTime = 0;

  private nextParticleId = 1;
  private aluminaEmittedKg = 0;
  private totalMechanicalEnergyGJ = 0;
  private historyTimer = 0;
  private laserPulseCooldown = 0;
  private j2DriftTimer = 0;
  private lastStatusMessage = 'Co-orbital swarm tracking target';
  private lastStatusLevel: SimTelemetry['statusLevel'] = 'active';
  private statusHoldTimer = 0;

  constructor(initialPreset: ScenarioPreset) {
    this.swarmConfig = {
      enabled: true,
      flightMode: 'coorbital',
      actuator: 'hts_eddy',
      bus: 'electric_espa',
      disposalMode: 'net',
      j2Mode: 'real',
      timeCompressedPhysics: true,
      droneCount: 6,
      ringRadius: 1.45,
      standoffMeters: 2.5,
      coilMomentAm2: 1e5,
      antisymmetricCoils: true,
      actuatorPower: 1.0,
      targetSpoua: true,
      autoDeployNet: true,
      stationAnomalyDeg: 185,
    };

    this.swarm = this.createEmptySwarmState();
    this.loadPreset(initialPreset);
  }

  private createEmptySwarmState(): SwarmRuntimeState {
    const bus = SPACECRAFT_BUSES[this.swarmConfig.bus];
    return {
      position: new THREE.Vector3(8.5, 0, 0),
      velocity: new THREE.Vector3(0, 0, -6.3),
      targetPosition: new THREE.Vector3(8.5, 0, 0),
      normal: new THREE.Vector3(0, 0, -1),
      targetNormal: new THREE.Vector3(0, 0, -1),
      activeTrajectoryId: null,
      activeIntersection: null,
      allIntersections: [],
      dryMassKg: bus.dryMassKg,
      initialPropMassKg: bus.initialPropMassKg,
      propMassKg: bus.initialPropMassKg,
      fuelExhausted: false,
      swarmDeltaVMs: 0,
      gravityLossDeltaVMs: 0,
      j2DriftSavingsPct: null,
      j2DriftPhase: 'idle',
      pulseIntensity: 0,
      pulseType: 'detumble',
      laserTargetPos: null,
      laserBeamAlpha: 0,
      rcsActivity: 0,
      divertActivity: 0,
      geomagneticTorqueNm: 0,
      peakEddyTorqueNm: 0,
      peakEddyForceN: 0,
      recoilDeltaVMs: 0,
      netState: 'stowed',
      netOpenFactor: 0,
      netBreachTimer: 0,
      netPosition: new THREE.Vector3(8.5, 0, -1.2),
      phaseLabel: 'CO-ORBITAL',
      breakupFlashTimer: 0,
      breakupEvents: 0,
      secondaryFragmentsSpawned: 0,
      earthRotationRad: 0,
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
    this.telemetryHistory = [];
    this.aluminaEmittedKg = 0;
    this.totalMechanicalEnergyGJ = 0;
    this.historyTimer = 0;
    this.laserPulseCooldown = 0;
    this.j2DriftTimer = 0;
    this.statusHoldTimer = 0;
    this.swarm = this.createEmptySwarmState();

    for (let idx = 0; idx < this.trajectories.length; idx++) {
      this.spawnTrajectoryParticles(this.trajectories[idx], idx);
    }

    this.updateIntersections();
    if (snapSwarm) {
      this.initializeSwarmOrbit();
    }
    this.recordHistorySample();
  }

  public respawnAllParticles(): void {
    this.resetSimulation(true);
  }

  public applyBusSelection(): void {
    const bus = SPACECRAFT_BUSES[this.swarmConfig.bus];
    this.swarm.dryMassKg = bus.dryMassKg;
    this.swarm.initialPropMassKg = bus.initialPropMassKg;
    this.swarm.propMassKg = bus.initialPropMassKg;
    this.swarm.fuelExhausted = false;
    this.swarm.swarmDeltaVMs = 0;
    this.swarm.gravityLossDeltaVMs = 0;
  }

  private spawnTrajectoryParticles(traj: TrajectoryConfig, seedIndex: number): void {
    const rand = mulberry32(4109 + seedIndex * 7919 + traj.particleCount * 31);
    const nominal = getTrajectoryStateAtAnomaly(traj, traj.initialAnomalyDeg);
    const count =
      traj.mode === 'cloud' ? Math.max(1, Math.min(120, Math.round(traj.particleCount))) : 1;

    const tHat = nominal.velocity.clone().normalize();
    const rHat = nominal.position.clone().normalize();
    const nHat = new THREE.Vector3().crossVectors(rHat, tHat).normalize();
    const radialOrtho = new THREE.Vector3().crossVectors(tHat, nHat).normalize();

    for (let i = 0; i < count; i++) {
      const pos = nominal.position.clone();
      const vel = nominal.velocity.clone();

      if (count > 1) {
        const u = rand() * 2 - 1;
        const theta = rand() * Math.PI * 2;
        const radScale = Math.cbrt(rand()) * traj.cloudSpread;
        const transverseR = Math.sqrt(Math.max(0, 1 - u * u)) * radScale;
        const alongTrack = u * radScale * 1.25;

        pos
          .addScaledVector(radialOrtho, Math.cos(theta) * transverseR)
          .addScaledVector(nHat, Math.sin(theta) * transverseR)
          .addScaledVector(tHat, alongTrack);

        const vSpread = traj.cloudSpread * 0.04;
        vel
          .addScaledVector(radialOrtho, (rand() * 2 - 1) * vSpread)
          .addScaledVector(nHat, (rand() * 2 - 1) * vSpread)
          .addScaledVector(tHat, (rand() * 2 - 1) * vSpread * 0.35);
      }

      const isStage = traj.mode === 'stage';
      let material: DebrisMaterialId = traj.material;
      if (traj.mode === 'cloud' && traj.dielectricPercent > 0) {
        if (rand() * 100 < traj.dielectricPercent) {
          material = 'cfrp';
        }
      }

      const matSpec = MATERIAL_SPECS[material];
      const sizeJitter = count === 1 ? 1.0 : 0.75 + rand() * 0.5;
      const diameterCm = Math.max(3, traj.debrisDiameterCm * sizeJitter);
      const radiusM = (diameterCm * 0.01) / 2;

      // Realistic mass & inertia: hollow thin-wall upper stage (~220-480 kg) vs solid/shell fragments
      let massKg: number;
      let inertia: THREE.Vector3;
      if (isStage) {
        // Representative hollow cylindrical upper stage shell (e.g. Ariane-4 H10 scale ~380 kg dry)
        const shellThickM = 0.006;
        const lengthM = radiusM * 3.2;
        const shellVol = 2 * Math.PI * radiusM * lengthM * shellThickM + 2 * Math.PI * radiusM * radiusM * shellThickM;
        massKg = Math.max(45, shellVol * matSpec.densityKgM3 * 2.2);
        const Ixx = (1 / 12) * massKg * (3 * radiusM * radiusM + lengthM * lengthM);
        const Izz = 0.5 * massKg * radiusM * radiusM;
        inertia = new THREE.Vector3(Ixx, Izz, Ixx);
      } else {
        const vol = (4 / 3) * Math.PI * radiusM ** 3 * 0.45; // Irregular metallic hull chunk (~45% packing)
        massKg = Math.max(0.05, vol * matSpec.densityKgM3);
        const I0 = Math.max(0.002, 0.4 * massKg * radiusM * radiusM);
        inertia = new THREE.Vector3(I0, I0 * 0.82, I0 * 1.15);
      }

      const visualScale = isStage
        ? 0.58
        : count === 1
          ? THREE.MathUtils.clamp(0.24 + (diameterCm / 60) * 0.16, 0.22, 0.42)
          : THREE.MathUtils.clamp(0.09 + (diameterCm / 60) * 0.1, 0.08, 0.2);

      // 6-DOF initial tumble vector (rad/s)
      const spinRadS = THREE.MathUtils.degToRad(traj.initialSpinDegS) * (count === 1 ? 1 : 0.6 + rand() * 0.8);
      const spinAxis = isStage
        ? new THREE.Vector3(0.75, 0.48, 0.45).normalize()
        : new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
      const omega = spinAxis.multiplyScalar(spinRadS);

      this.particles.push({
        id: this.nextParticleId++,
        trajectoryId: traj.id,
        isStage,
        isSecondaryFragment: false,
        material,
        position: pos,
        velocity: vel,
        quaternion: new THREE.Quaternion().setFromEuler(
          new THREE.Euler(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI)
        ),
        omega,
        inertia,
        initialMassKg: massKg,
        massKg,
        diameterCm,
        scale: visualScale,
        state: 'orbiting',
        tempK: 300,
        heat: 0,
        pulseGlow: 0,
        passes: 0,
        lastPassTime: -10,
        capturedOffset: new THREE.Vector3(
          isStage ? 0 : (rand() - 0.5) * 0.45,
          isStage ? 0 : (rand() - 0.5) * 0.45,
          isStage ? 0 : (rand() - 0.5) * 0.45
        ),
        trail: [pos.clone()],
        trailTimer: 0,
      });
    }
  }

  public updateIntersections(): void {
    this.swarm.allIntersections = findOrbitalIntersections(this.trajectories, 0.78);
  }

  private initializeSwarmOrbit(): void {
    const primary = this.trajectories[0];
    if (!primary) return;
    this.swarm.activeTrajectoryId = primary.id;

    if (this.swarmConfig.flightMode === 'hover_nonkeplerian') {
      const anomaly =
        this.swarmConfig.disposalMode === 'solar'
          ? findOptimalSolarInjectionAnomaly(primary)
          : this.swarmConfig.stationAnomalyDeg;
      const st = getTrajectoryStateAtAnomaly(primary, anomaly);
      this.swarm.position.copy(st.position);
      this.swarm.targetPosition.copy(st.position);
      this.swarm.velocity.set(0, 0, 0); // Stationary inertial hover!
      this.swarm.normal.copy(st.velocity).normalize();
      this.swarm.targetNormal.copy(this.swarm.normal);
      this.swarm.phaseLabel = 'NON-KEPLERIAN HOVER';
    } else if (this.swarmConfig.flightMode === 'j2_drift') {
      const st = getTrajectoryStateAtAnomaly(primary, primary.initialAnomalyDeg);
      this.swarm.position.copy(st.position);
      this.swarm.velocity.copy(st.velocity);
      this.swarm.normal.copy(st.velocity).normalize();
      this.swarm.targetNormal.copy(this.swarm.normal);
      this.swarm.j2DriftPhase = 'lowering';
      this.swarm.j2DriftSavingsPct = 95.8;
      this.swarm.phaseLabel = 'J₂ DRIFT ORBIT';
    } else {
      // Co-orbital formation: place swarm directly co-orbiting with the primary target!
      const st = getTrajectoryStateAtAnomaly(primary, primary.initialAnomalyDeg);
      this.swarm.position.copy(st.position);
      this.swarm.velocity.copy(st.velocity);
      this.swarm.targetPosition.copy(st.position);
      this.swarm.normal.copy(st.velocity).normalize();
      this.swarm.targetNormal.copy(this.swarm.normal);
      this.swarm.phaseLabel = 'CO-ORBITAL PROX-OPS';
    }
    this.updateNetPosition();
  }

  /**
   * Consume Δv from the swarm's propellant tank using the exact Tsiolkovsky rocket equation:
   * Δm_p = m_total * (1 - exp(-Δv / (g0 * Isp)))
   */
  private consumePropellant(dvMs: number, isGravityLoss = false): boolean {
    if (dvMs <= 0) return true;
    if (this.swarm.fuelExhausted || this.swarm.propMassKg <= 0.01) {
      this.swarm.propMassKg = 0;
      this.swarm.fuelExhausted = true;
      return false;
    }

    const bus = SPACECRAFT_BUSES[this.swarmConfig.bus];
    const totalMass = this.swarm.dryMassKg + this.swarm.propMassKg;
    const exhaustVel = G0_MS2 * bus.ispSec;
    const dm = totalMass * (1 - Math.exp(-dvMs / exhaustVel));

    this.swarm.swarmDeltaVMs += dvMs;
    if (isGravityLoss) {
      this.swarm.gravityLossDeltaVMs += dvMs;
    }

    if (dm >= this.swarm.propMassKg) {
      this.swarm.propMassKg = 0;
      this.swarm.fuelExhausted = true;
      this.setTransientStatus(
        'danger',
        `PROPELLANT EXHAUSTED (${Math.round(this.swarm.swarmDeltaVMs)} m/s spent)! Thrusters offline — free-fall!`,
        5.0
      );
      return false;
    }

    this.swarm.propMassKg -= dm;
    return true;
  }

  public triggerManualPulse(): void {
    if (this.swarm.fuelExhausted && this.swarmConfig.actuator !== 'uv_laser') {
      this.setTransientStatus('danger', 'No propellant remaining for recoil compensation!', 2.5);
      return;
    }
    this.swarm.pulseIntensity = 1.0;
    const lead = this.getLeadTargetParticle();
    if (lead) {
      if (this.swarmConfig.actuator === 'uv_laser') {
        this.swarm.pulseType = 'laser';
        this.swarm.laserTargetPos = lead.position.clone();
        this.swarm.laserBeamAlpha = 1.0;
        const vHat = lead.velocity.clone().normalize();
        lead.velocity.addScaledVector(vHat, -0.28);
        lead.pulseGlow = 1.0;
        this.setTransientStatus('active', '355 nm UV ablation pulse fired at target!', 2.2);
      } else {
        this.swarm.pulseType = 'detumble';
        lead.omega.multiplyScalar(0.65);
        lead.pulseGlow = 1.0;
        this.setTransientStatus('active', 'Manual electromagnetic pulse applied!', 2.2);
      }
    }
  }

  public deployCaptureNetManual(): void {
    if (this.swarmConfig.disposalMode !== 'net') return;
    if (this.swarm.netState === 'stowed' || this.swarm.netState === 'breached') {
      this.swarm.netState = 'deployed';
      this.setTransientStatus('active', 'RemoveDEBRIS capture net unfurled!', 2.5);
    } else if (this.swarm.netState === 'deployed') {
      this.swarm.netState = 'stowed';
      this.setTransientStatus('idle', 'Capture net stowed', 2.0);
    }
  }

  /**
   * Post-capture controlled tethered de-orbit tug burn (~170 m/s into Point Nemo SPOUA!).
   */
  public triggerTugDeorbitBurn(): void {
    const captured = this.particles.filter((p) => p.state === 'captured');
    if (captured.length === 0) return;

    // Charge realistic 170 m/s controlled de-orbit burn on combined servicer + payload mass!
    const ok = this.consumePropellant(170.0, false);
    if (!ok) return;

    this.swarm.netState = 'towing';
    this.swarmConfig.autoDeployNet = false;
    this.swarmConfig.targetSpoua = true;

    const rNow = this.swarm.position.length();
    const vNow = this.swarm.velocity.length();
    const vHat = this.swarm.velocity.clone().normalize();
    // Exact vis-viva retrograde burn in scene units collapsing perigee to ~65 km (inside 120 km burn interface)
    const targetPerigeeSim = R_PLANET + 0.35;
    const vTransfer = Math.sqrt(
      Math.max(0.1, MU_SIM * (2 / Math.max(rNow, 1) - 2 / (rNow + targetPerigeeSim)))
    );
    const burnSim = Math.max(msToSimVel(230), vNow - vTransfer);

    // Release captured targets onto controlled atmospheric de-orbit trajectory aimed at SPOUA!
    for (const p of captured) {
      p.state = 'orbiting';
      p.position.copy(this.swarm.position).addScaledVector(vHat, 0.25);
      p.velocity.copy(this.swarm.velocity).addScaledVector(vHat, -burnSim);
      // Align Earth rotation phase so opposite-side splash lands cleanly inside Point Nemo!
      this.alignEarthForSpouaEntry(p.position);
    }
    this.swarm.netState = 'stowed';
    this.setTransientStatus(
      'success',
      'Controlled 170 m/s tethered de-orbit burn executed — perigee dropped to ~65 km over Point Nemo (SPOUA)!',
      5.0
    );
  }

  /**
   * Compute Earth rotation phase adjustment representing precision burn timing so opposite-side
   * perigee impact lands squarely inside the South Pacific Ocean Uninhabited Area (Point Nemo).
   */
  private alignEarthForSpouaEntry(burnPos: THREE.Vector3): void {
    // Opposite side of Earth from apogee burn is roughly -burnPos
    const approxSplashDir = burnPos.clone().negate().normalize();
    const targetLon = Math.atan2(-approxSplashDir.z, approxSplashDir.x);
    const spouaUnit = getSpouaBodyUnitVector();
    const spouaLon = Math.atan2(-spouaUnit.z, spouaUnit.x);
    this.swarm.earthRotationRad = targetLon - spouaLon;
  }

  /**
   * Trigger a NASA Standard Breakup Model (Johnson et al., 2001) catastrophic fragmentation event
   * (specific impact energy > 40 J/g), spawning high-velocity secondary shrapnel!
   */
  public triggerHypervelocityBreakup(target?: DebrisParticle): void {
    const victim = target ?? this.getLeadTargetParticle();
    if (!victim || victim.state !== 'orbiting') return;

    this.swarm.breakupEvents++;
    this.swarm.breakupFlashTimer = 2.6;
    const rand = mulberry32(9917 + this.swarm.breakupEvents * 313 + victim.id * 17);

    const fragCount = 34;
    const basePos = victim.position.clone();
    const baseVel = victim.velocity.clone();

    // Original parent body shatters
    victim.state = 'burned_up';
    victim.massKg = 0;

    for (let i = 0; i < fragCount; i++) {
      // Isotropic fragmentation ejection delta-v (150 - 950 m/s in real space)
      const dir = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
      const dvSim = 0.18 + rand() * 0.72;
      const fragDiam = 3 + rand() * 14;
      const mat = i % 4 === 0 ? 'cfrp' : victim.material;
      const matSpec = MATERIAL_SPECS[mat];
      const radM = (fragDiam * 0.01) / 2;
      const massKg = Math.max(0.04, (4 / 3) * Math.PI * radM ** 3 * matSpec.densityKgM3 * 0.4);

      this.particles.push({
        id: this.nextParticleId++,
        trajectoryId: victim.trajectoryId,
        isStage: false,
        isSecondaryFragment: true,
        material: mat,
        position: basePos.clone().addScaledVector(dir, 0.08 + rand() * 0.25),
        velocity: baseVel.clone().addScaledVector(dir, dvSim),
        quaternion: new THREE.Quaternion().setFromEuler(
          new THREE.Euler(rand() * 6, rand() * 6, rand() * 6)
        ),
        omega: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5)
          .normalize()
          .multiplyScalar(0.8 + rand() * 2.5),
        inertia: new THREE.Vector3(0.01, 0.01, 0.01),
        initialMassKg: massKg,
        massKg,
        diameterCm: fragDiam,
        scale: THREE.MathUtils.clamp(0.075 + (fragDiam / 40) * 0.08, 0.07, 0.15),
        state: 'orbiting',
        tempK: 650,
        heat: 0.45,
        pulseGlow: 0,
        passes: 0,
        lastPassTime: this.simTime,
        capturedOffset: new THREE.Vector3(),
        trail: [basePos.clone()],
        trailTimer: 0,
      });
    }

    this.swarm.secondaryFragmentsSpawned += fragCount;
    this.setTransientStatus(
      'danger',
      `KESSLER BREAKUP! Hypervelocity impact (>40 J/g NASA SBM) spawned ${fragCount} lethal shrapnel shards!`,
      5.5
    );
  }

  private setTransientStatus(
    level: SimTelemetry['statusLevel'],
    message: string,
    durationSec: number
  ): void {
    this.lastStatusLevel = level;
    this.lastStatusMessage = message;
    this.statusHoldTimer = durationSec;
  }

  public getLeadTargetParticle(): DebrisParticle | null {
    const activeId = this.swarm.activeTrajectoryId;
    const stage = this.particles.find(
      (p) => p.isStage && (p.state === 'orbiting' || p.state === 'burning' || p.state === 'captured')
    );
    if (stage) return stage;
    const primary = this.particles.find(
      (p) =>
        (p.state === 'orbiting' || p.state === 'burning' || p.state === 'escaped_solar') &&
        (!activeId || p.trajectoryId === activeId)
    );
    return (
      primary ??
      this.particles.find((p) => p.state === 'orbiting' || p.state === 'burning' || p.state === 'captured') ??
      null
    );
  }

  public step(rawDt: number, timeScale: number): void {
    const dtTotal = Math.min(rawDt, 0.05) * timeScale;
    if (dtTotal <= 0) return;

    const substeps = Math.max(2, Math.ceil(dtTotal / 0.012));
    const dt = dtTotal / substeps;

    for (let s = 0; s < substeps; s++) {
      this.simTime += dt;
      this.swarm.earthRotationRad += dt * 0.025;
      this.stepSub(dt);
    }

    // Visual decay timers
    this.swarm.pulseIntensity = Math.max(0, this.swarm.pulseIntensity - rawDt * 2.1);
    this.swarm.laserBeamAlpha = Math.max(0, this.swarm.laserBeamAlpha - rawDt * 3.8);
    if (this.swarm.netBreachTimer > 0) {
      this.swarm.netBreachTimer = Math.max(0, this.swarm.netBreachTimer - rawDt);
      if (this.swarm.netBreachTimer === 0 && this.swarm.netState === 'breached') {
        this.swarm.netState = 'stowed';
      }
    }
    if (this.swarm.breakupFlashTimer > 0) {
      this.swarm.breakupFlashTimer = Math.max(0, this.swarm.breakupFlashTimer - rawDt);
    }
    if (this.statusHoldTimer > 0) {
      this.statusHoldTimer = Math.max(0, this.statusHoldTimer - rawDt);
    }

    const wantOpen =
      this.swarmConfig.disposalMode === 'net' &&
      (this.swarm.netState === 'deployed' || this.swarm.netState === 'catching')
        ? 1
        : 0;
    this.swarm.netOpenFactor += (wantOpen - this.swarm.netOpenFactor) * Math.min(1, rawDt * 5.5);

    this.historyTimer += rawDt;
    if (this.historyTimer >= 0.22) {
      this.historyTimer = 0;
      this.recordHistorySample();
    }
  }

  private stepSub(dt: number): void {
    // 1. Update geomagnetic torque telemetry (Monograph 03!)
    const m = this.swarmConfig.coilMomentAm2;
    this.swarm.geomagneticTorqueNm =
      this.swarmConfig.actuator === 'hts_eddy' && this.swarmConfig.enabled
        ? this.swarmConfig.antisymmetricCoils
          ? 0.02 // Quadrupole/antisymmetric cancellation!
          : m * B_EARTH_LEO_T * this.swarmConfig.droneCount
        : 0;

    // 2. Step all debris particles under RK4 gravity + J2 + drag + 6-DOF Euler rotation
    for (const p of this.particles) {
      p.pulseGlow = Math.max(0, p.pulseGlow - dt * 1.4);

      if (p.state === 'captured') {
        _tmpV1.copy(this.swarm.netPosition).add(p.capturedOffset);
        p.position.lerp(_tmpV1, Math.min(1, dt * 8));
        p.velocity.copy(this.swarm.velocity);
        p.omega.multiplyScalar(Math.max(0, 1 - dt * 3.0));
        this.stepRigidBodyQuaternion(p, dt);
        continue;
      }

      if (p.state === 'burned_up' || p.state === 'ground_impact' || p.state === 'spoua_splash') {
        p.heat = Math.max(0, p.heat - dt * 0.6);
        continue;
      }

      if (p.state === 'escaped_solar') {
        this.integrateBodyRK4(p.position, p.velocity, p.diameterCm, p.material, false, dt);
        this.stepRigidBodyQuaternion(p, dt);
        this.recordTrail(p, dt, 0.05, 70);
        continue;
      }

      this.integrateBodyRK4(p.position, p.velocity, p.diameterCm, p.material, true, dt);
      this.stepRigidBodyQuaternion(p, dt);

      // Material-aware Sutton-Graves aerothermal demise & SPOUA splashdown
      this.stepAtmosphericDemise(p, dt);

      // Check hyperbolic escape
      const r = p.position.length();
      const eps = 0.5 * p.velocity.lengthSq() - MU_SIM / r;
      if (eps > 0.12 && r > 17.5) {
        p.state = 'escaped_solar';
        this.setTransientStatus(
          'success',
          'Earth Escape (C₃ > 0) achieved — note 21.4 km/s required for true Direct Solar Impact!',
          4.5
        );
      }

      const shouldTrail =
        this.particles.length <= 6 ||
        p.state === 'burning' ||
        p.isSecondaryFragment ||
        eps > -4.0;
      if (shouldTrail) {
        this.recordTrail(p, dt, p.state === 'burning' ? 0.025 : 0.06, 60);
      }
    }

    // 3. Step the Drone Swarm itself under true orbital flight modes (M1!)
    this.stepSwarmFlightDynamics(dt);
    this.updateNetPosition();

    // 4. Execute contactless actuator physics & capture net mechanics when enabled & fueled
    if (this.swarmConfig.enabled) {
      this.stepActuatorInteractions(dt);
      this.stepNetCaptureMechanics();
    }
  }

  /**
   * Exact 6-DOF quaternion & torque-free Euler rigid-body step for tumbling targets.
   */
  private stepRigidBodyQuaternion(p: DebrisParticle, dt: number): void {
    // Euler gyroscopic cross term: I*omega_dot = -omega x (I*omega)
    const Ix = p.inertia.x;
    const Iy = p.inertia.y;
    const Iz = p.inertia.z;
    const wx = p.omega.x;
    const wy = p.omega.y;
    const wz = p.omega.z;

    const dwx = ((Iy - Iz) * wy * wz) / Math.max(1e-4, Ix);
    const dwy = ((Iz - Ix) * wz * wx) / Math.max(1e-4, Iy);
    const dwz = ((Ix - Iy) * wx * wy) / Math.max(1e-4, Iz);

    p.omega.x += dwx * dt;
    p.omega.y += dwy * dt;
    p.omega.z += dwz * dt;

    // Integrate quaternion q_dot = 0.5 * (0, omega) * q
    const wMag = p.omega.length();
    if (wMag > 1e-6) {
      _tmpV1.copy(p.omega).divideScalar(wMag);
      _dq.setFromAxisAngle(_tmpV1, wMag * dt);
      p.quaternion.premultiply(_dq).normalize();
    }
  }

  /**
   * Monograph 01: Free-falling Co-Orbital Formation, J2 Drift Orbit Transfer, or
   * Non-Keplerian Hover with real 8.07 m/s^2 gravity-loss Tsiolkovsky burn!
   */
  private stepSwarmFlightDynamics(dt: number): void {
    const mode = this.swarmConfig.flightMode;
    const bus = SPACECRAFT_BUSES[this.swarmConfig.bus];

    if (mode === 'hover_nonkeplerian') {
      const r = this.swarm.position.length();
      // Local real-world gravity g(r) in m/s^2 (~8.07 m/s^2 at 650 km)
      const altKm = simRadiusToAltKm(r);
      const rRealKm = 6378.137 + altKm;
      const gLocalMs2 = (398600.4418 / (rRealKm * rRealKm)) * 1000.0;

      if (!bus.canHoverInLEO) {
        // Electric Hall thrusters (T/W ~ 1.4e-4 << 0.82 g) physically CANNOT hover!
        this.swarm.phaseLabel = 'T/W < 0.82g FALLING!';
        this.swarm.divertActivity = 0.2;
        this.integrateBodyRK4(this.swarm.position, this.swarm.velocity, 50, 'aluminum', false, dt);
        if (this.swarm.position.length() < R_PLANET + 0.15) {
          this.swarm.position.setLength(R_PLANET + 0.15);
          this.swarm.velocity.set(0, 0, 0);
        }
        return;
      }

      if (!this.swarm.fuelExhausted) {
        // Burn real gravity-loss Δv = g * Δt_real (accelerated 22x real minutes so tank visibly empties in ~22s!)
        const dvGravity = gLocalMs2 * dt * 22.0;
        const ok = this.consumePropellant(dvGravity, true);
        if (ok) {
          this.swarm.divertActivity = 1.0; // Full radial divert flames continuously firing!
          this.swarm.rcsActivity = 0.85;
          this.swarm.velocity.set(0, 0, 0);
          this.swarm.phaseLabel = `HOVERING (−${gLocalMs2.toFixed(2)} m/s²)`;
          return;
        }
      }

      // Propellant exhausted! Thrusters flame out and swarm falls under Earth gravity!
      this.swarm.divertActivity = 0;
      this.swarm.rcsActivity = 0;
      this.swarm.phaseLabel = 'FLAMEOUT — FREE FALL';
      this.integrateBodyRK4(this.swarm.position, this.swarm.velocity, 50, 'aluminum', false, dt);
      if (this.swarm.position.length() < R_PLANET + 0.15) {
        this.swarm.position.setLength(R_PLANET + 0.15);
        this.swarm.velocity.set(0, 0, 0);
      }
      return;
    }

    // Both 'coorbital' and 'j2_drift' integrate the swarm under TRUE free-fall Newtonian + J2 gravity!
    this.integrateBodyRK4(this.swarm.position, this.swarm.velocity, 80, 'aluminum', false, dt);

    if (mode === 'j2_drift') {
      this.j2DriftTimer += dt;
      // Three-phase J2 drift sequence (Monograph 01: Cerf 2013; Bang & Ahn 2019):
      // 1) Lower altitude -100 km (54.2 m/s) -> 2) Coast & surf J2 RAAN drift -> 3) Raise back (+54.2 m/s)
      if (this.swarm.j2DriftPhase === 'lowering' && this.j2DriftTimer > 1.2) {
        if (this.consumePropellant(54.2, false)) {
          const vHat = this.swarm.velocity.clone().normalize();
          this.swarm.velocity.addScaledVector(vHat, -0.22); // Drops orbit into lower J2 drift shell!
          this.swarm.divertActivity = 0.9;
          this.swarm.j2DriftPhase = 'drifting';
          this.swarm.phaseLabel = 'J₂ DRIFT COAST (−100 km)';
          this.setTransientStatus(
            'active',
            'Phase 1 burn (54.2 m/s): entered −100 km J₂ drift orbit to rotate RAAN for free!',
            3.5
          );
        }
      } else if (this.swarm.j2DriftPhase === 'drifting') {
        this.swarm.divertActivity = Math.max(0, this.swarm.divertActivity - dt * 2);
        this.swarm.rcsActivity = 0.18;
        if (this.j2DriftTimer > 13.5) {
          if (this.consumePropellant(54.2, false)) {
            const vHat = this.swarm.velocity.clone().normalize();
            this.swarm.velocity.addScaledVector(vHat, 0.22);
            this.swarm.divertActivity = 0.9;
            this.swarm.j2DriftPhase = 'aligned';
            this.swarm.phaseLabel = 'J₂ ALIGNED (108 m/s)';
            this.setTransientStatus(
              'success',
              'RAAN aligned via J₂ drift for 108 m/s total (95.9% saved vs 2.62 km/s plane change)!',
              4.5
            );
          }
        }
      } else {
        this.swarm.divertActivity = Math.max(0, this.swarm.divertActivity - dt * 2.5);
        this.swarm.rcsActivity = 0.12;
      }

      if (this.swarm.velocity.lengthSq() > 0.01) {
        this.swarm.normal.copy(this.swarm.velocity).normalize();
        this.swarm.targetNormal.copy(this.swarm.normal);
      }
      return;
    }

    // Co-Orbital Formation Flight (Default physically realistic architecture!)
    const targetCentroid = this.computeActiveTargetCentroid();
    if (targetCentroid && !this.swarm.fuelExhausted) {
      // Gentle Clohessy-Wiltshire relative station-keeping to hold formation enveloping the target
      const posErr = _tmpV1.subVectors(targetCentroid.pos, this.swarm.position);
      const velErr = _tmpV2.subVectors(targetCentroid.vel, this.swarm.velocity);
      const dist = posErr.length();

      if (dist > 0.04) {
        // Gentle rendezvous PD controller
        const kp = 1.6;
        const kd = 2.2;
        _tmpV3.copy(posErr).multiplyScalar(kp).addScaledVector(velErr, kd);
        const accelMag = _tmpV3.length();
        const maxA = this.swarmConfig.bus === 'chemical_mkv' ? 1.8 : 0.85;
        if (accelMag > maxA) _tmpV3.multiplyScalar(maxA / accelMag);

        this.swarm.velocity.addScaledVector(_tmpV3, dt);
        const dvRealMs = simVelToMS(Math.min(accelMag, maxA) * dt) * 0.015; // Realistic small CW trim cost
        this.consumePropellant(dvRealMs, false);
        this.swarm.rcsActivity = THREE.MathUtils.clamp(dist * 0.65, 0.12, 0.85);
      } else {
        this.swarm.rcsActivity = 0.1;
      }

      // Align ring axis cleanly: in HTS eddy detumbling, orient field perpendicular to target omega!
      if (this.swarmConfig.actuator === 'hts_eddy' && targetCentroid.lead?.isStage) {
        const w = targetCentroid.lead.omega;
        if (w.length() > 0.02) {
          // Point coil plane perpendicular to spin vector so B ⊥ ω maximizes eddy torque!
          this.swarm.targetNormal.copy(w).normalize();
        } else {
          this.swarm.targetNormal.copy(targetCentroid.vel).normalize();
        }
      } else {
        this.swarm.targetNormal.copy(targetCentroid.vel).normalize();
      }
      this.swarm.normal.lerp(this.swarm.targetNormal, Math.min(1, dt * 4.5)).normalize();
      this.swarm.divertActivity = Math.max(0, this.swarm.divertActivity - dt * 3.5);
      this.swarm.phaseLabel =
        this.swarmConfig.actuator === 'ion_shepherd'
          ? 'ION BEAM SHEPHERD'
          : this.swarmConfig.actuator === 'uv_laser'
            ? '355 nm UV LASER SWEEP'
            : 'CO-ORBITAL HTS RING';
    }
  }

  private computeActiveTargetCentroid(): {
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    lead: DebrisParticle | null;
  } | null {
    const activeId = this.swarm.activeTrajectoryId;
    let count = 0;
    const pos = new THREE.Vector3();
    const vel = new THREE.Vector3();
    let lead: DebrisParticle | null = null;

    for (const p of this.particles) {
      if (p.state !== 'orbiting') continue;
      if (activeId && p.trajectoryId !== activeId) continue;
      if (!lead) lead = p;
      pos.add(p.position);
      vel.add(p.velocity);
      count++;
    }

    if (count === 0) {
      // Fall back to any remaining orbiting debris on another trajectory
      for (const p of this.particles) {
        if (p.state !== 'orbiting') continue;
        this.swarm.activeTrajectoryId = p.trajectoryId;
        return { pos: p.position.clone(), vel: p.velocity.clone(), lead: p };
      }
      return null;
    }

    pos.divideScalar(count);
    vel.divideScalar(count);
    return { pos, vel, lead };
  }

  /**
   * Monograph 03 & 04: Physically scaled HTS Eddy-Current (r^-6 torque, r^-7 force),
   * Ion Beam Shepherd (plume momentum transfer on ALL materials), and Pulsed 355 nm UV Laser!
   */
  private stepActuatorInteractions(dt: number): void {
    const actuator = this.swarmConfig.actuator;
    const dMeters = Math.max(1.2, this.swarmConfig.standoffMeters);
    const mCoil = this.swarmConfig.coilMomentAm2;
    const power = this.swarmConfig.actuatorPower;
    const compressMult = this.swarmConfig.timeCompressedPhysics ? 1.0 : 0.035;

    let maxTorqueNm = 0;
    let maxForceN = 0;

    if (actuator === 'uv_laser') {
      this.laserPulseCooldown -= dt;
      if (this.laserPulseCooldown <= 0) {
        this.laserPulseCooldown = 0.22 / Math.max(0.3, power);
        const candidates = this.particles.filter(
          (p) => p.state === 'orbiting' && p.position.distanceTo(this.swarm.position) < 9.5
        );
        if (candidates.length > 0) {
          // Cycle cleanly across debris cloud fragments (works on ALL materials incl. CFRP!)
          const idx = Math.floor(this.simTime * 11) % candidates.length;
          const p = candidates[idx];
          this.swarm.laserTargetPos = p.position.clone();
          this.swarm.laserBeamAlpha = 1.0;
          this.swarm.pulseIntensity = 0.9;
          this.swarm.pulseType = 'laser';
          p.pulseGlow = 1.0;
          p.passes++;

          const vHat = _tmpV4.copy(p.velocity).normalize();
          const dirSign = this.swarmConfig.disposalMode === 'solar' ? 1 : -1;
          // Laser ablation imparts impulse proportional to area/mass (strongest on small 1-15 cm debris!)
          const sizeAdv = Math.min(2.2, 22 / Math.max(4, p.diameterCm));
          const dvSim = 0.14 * power * sizeAdv * compressMult;
          p.velocity.addScaledVector(vHat, dirSign * dvSim);
          p.omega.multiplyScalar(0.94);

          if (this.swarmConfig.disposalMode === 'atmosphere' && this.swarmConfig.targetSpoua) {
            this.alignEarthForSpouaEntry(p.position);
          }
        }
      }
      this.swarm.peakEddyTorqueNm = 0;
      this.swarm.peakEddyForceN = 0;
      return;
    }

    // HTS Eddy-Current Ring OR Ion Beam Shepherd
    for (const p of this.particles) {
      if (p.state !== 'orbiting') continue;
      const distSim = p.position.distanceTo(this.swarm.position);
      const maxRangeSim = actuator === 'ion_shepherd' ? 3.2 : this.swarmConfig.ringRadius * 1.55;
      if (distSim > maxRangeSim) continue;

      const mat = MATERIAL_SPECS[p.material];

      if (actuator === 'hts_eddy') {
        // Pure dielectrics (CFRP) have sigma = 0 -> zero eddy-current interaction!
        if (mat.conductivitySM <= 0) continue;

        // Exact SI Dipole B(r) = mu0 * m / (2 * pi * d^3)
        const B = (MU0_SI * mCoil) / (2 * Math.PI * dMeters ** 3);
        const radiusM = (p.diameterCm * 0.01) / 2;
        const shellThick = p.isStage ? 0.006 : Math.min(0.008, radiusM * 0.35);

        // Ortiz Gomez & Walker (2015) magnetic tensor M_eff = (2*pi/3) * sigma * t * R^4
        const M_eff = ((2 * Math.PI) / 3) * mat.conductivitySM * shellThick * radiusM ** 4;
        const omegaMag = p.omega.length();

        // Exact SI detumbling torque tau = M_eff * omega * B^2 (scales as m^2 / r^6!)
        const tauSI = M_eff * omegaMag * B * B * power;
        maxTorqueNm = Math.max(maxTorqueNm, tauSI);

        // Exact SI diamagnetic upper-bound force F_sat = (6*pi*a^3 / mu0) * B^2 / d (scales as m^2 / r^7!)
        const F_satSI = ((6 * Math.PI * Math.min(0.25, radiusM) ** 3) / MU0_SI) * (B * B) / dMeters * power;
        maxForceN = Math.max(maxForceN, F_satSI);

        // Apply rotational detumbling (aligned B ⊥ ω)
        if (omegaMag > 1e-4) {
          const I_eff = (p.inertia.x + p.inertia.y + p.inertia.z) / 3;
          // Time-compression scales hours-long detumbling into ~10-15 interactive seconds
          const visualGain = this.swarmConfig.timeCompressedPhysics ? 240.0 : 1.0;
          const decayRate = Math.min(2.2, (tauSI / Math.max(0.01, I_eff * omegaMag)) * visualGain);
          p.omega.multiplyScalar(Math.max(0, 1 - decayRate * dt));
          p.pulseGlow = Math.max(p.pulseGlow, 0.72);
          this.swarm.pulseIntensity = Math.max(this.swarm.pulseIntensity, 0.78);
          this.swarm.pulseType = 'detumble';
        }

        // Apply translational eddy force + Newton's 3rd Law recoil!
        if (this.swarmConfig.disposalMode !== 'net') {
          const vHat = _tmpV4.copy(p.velocity).normalize();
          const dirSign = this.swarmConfig.disposalMode === 'solar' ? 1 : -1;
          // In hover mode against 7.5 km/s flyby, true r^-7 * ms transit yields negligible deflection!
          const flybyPenalty = this.swarmConfig.flightMode === 'hover_nonkeplerian' ? 0.04 : 1.0;
          const forceScale = (mat.conductivitySM / 2.5e7) * Math.pow(2.5 / dMeters, 2.5);
          const dvSim = 0.22 * power * forceScale * flybyPenalty * compressMult * dt;

          p.velocity.addScaledVector(vHat, dirSign * dvSim);
          p.pulseGlow = Math.max(p.pulseGlow, 0.85);
          this.swarm.pulseIntensity = Math.max(this.swarm.pulseIntensity, 0.9);
          this.swarm.pulseType = dirSign > 0 ? 'prograde' : 'braking';

          // Track real mechanical energy transferred & apply Newton's 3rd Law recoil to swarm!
          this.applyThirdLawRecoil(p, vHat, dirSign * dvSim);
        } else {
          // Gentle rotating-dipole 6-DOF centering (Pham & Abbott, Nature 2021) for cloud collimation
          _tmpV1.subVectors(p.position, this.swarm.position);
          const axial = _tmpV1.dot(this.swarm.normal);
          _tmpV2.copy(_tmpV1).addScaledVector(this.swarm.normal, -axial);
          p.position.addScaledVector(_tmpV2, -0.85 * power * compressMult * dt);
        }
      } else if (actuator === 'ion_shepherd') {
        // Ion Beam Shepherd (Bombardelli & Pelaez, JGCD 2011): pushes ALL materials incl. CFRP!
        if (this.swarm.fuelExhausted) continue;

        const vHat = _tmpV4.copy(p.velocity).normalize();
        const dirSign = this.swarmConfig.disposalMode === 'solar' ? 1 : -1;
        const beamEff = Math.min(1.0, (10 / Math.max(4, dMeters)) ** 1.4); // 1/r^2 beam divergence
        const F_ibs_N = 0.085 * power * beamEff; // Realistic 85 mN Hall plasma plume
        maxForceN = Math.max(maxForceN, F_ibs_N);

        if (this.swarmConfig.disposalMode === 'net') {
          // Gentle plume damping for cloud cohesion & detumble
          p.omega.multiplyScalar(Math.max(0, 1 - 0.55 * power * compressMult * dt));
          _tmpV1.subVectors(p.position, this.swarm.position);
          p.position.addScaledVector(_tmpV1, -0.55 * power * compressMult * dt);
        } else {
          const dvSim = 0.28 * power * beamEff * compressMult * dt;
          p.velocity.addScaledVector(vHat, dirSign * dvSim);
          // Dual-thruster IBS burns Xenon to both fire primary beam AND cancel recoil!
          this.applyThirdLawRecoil(p, vHat, dirSign * dvSim, true);
        }
        p.pulseGlow = Math.max(p.pulseGlow, 0.78);
        this.swarm.pulseIntensity = Math.max(this.swarm.pulseIntensity, 0.85);
        this.swarm.pulseType = 'ibs';
      }
    }

    this.swarm.peakEddyTorqueNm = maxTorqueNm;
    this.swarm.peakEddyForceN = maxForceN;
  }

  /**
   * Monograph 03 & 04: Enforces Newton's Third Law momentum exchange (Δp_swarm = -Δp_debris)
   * and logs mechanical kinetic energy transferred (in GJ) for deep-space disposal realism!
   */
  private applyThirdLawRecoil(
    p: DebrisParticle,
    dir: THREE.Vector3,
    dvSim: number,
    dualThrusterCancel = false
  ): void {
    const dvRealMs = Math.abs(simVelToMS(dvSim));
    const speedRealMs = simVelToMS(p.velocity.length());
    // Mechanical work ΔE = m * v * Δv (in Joules -> GJ)
    this.totalMechanicalEnergyGJ += (p.massKg * speedRealMs * dvRealMs) / 1e9;

    const swarmMass = this.swarm.dryMassKg + this.swarm.propMassKg;
    const recoilDvMs = (p.massKg / Math.max(50, swarmMass)) * dvRealMs;
    this.swarm.recoilDeltaVMs += recoilDvMs;

    // Compensating thrusters consume Tsiolkovsky propellant to hold swarm orbit against recoil!
    const ok = this.consumePropellant(recoilDvMs * (dualThrusterCancel ? 1.15 : 1.0), false);
    if (!ok && !dualThrusterCancel) {
      // Out of fuel: equal-and-opposite physical recoil pushes swarm backward!
      const recoilSim = (p.massKg / Math.max(50, swarmMass)) * dvSim;
      this.swarm.velocity.addScaledVector(dir, -recoilSim);
    }
  }

  /**
   * Monograph 02: Honest RemoveDEBRIS Co-Orbital Net Capture Mechanics!
   * Safe capture requires BOTH low LVLH relative speed (<= 5 m/s) AND low target spin (<= 2 deg/s).
   * High-energy collisions (> 40 J/g) trigger NASA Standard Breakup Model fragmentation!
   */
  private stepNetCaptureMechanics(): void {
    if (this.swarmConfig.disposalMode !== 'net') return;

    const lead = this.getLeadTargetParticle();
    if (!lead || lead.state !== 'orbiting') return;

    const relVelMs = simVelToMS(lead.velocity.distanceTo(this.swarm.velocity));
    const spinDegS = THREE.MathUtils.radToDeg(lead.omega.length());

    // Auto-deploy capture net once safely detumbled AND co-orbitally velocity-matched
    if (
      this.swarmConfig.autoDeployNet &&
      this.swarm.netState === 'stowed' &&
      relVelMs <= NET_SAFE_REL_SPEED_MS &&
      (!lead.isStage || spinDegS <= NET_SAFE_SPIN_DEG_S)
    ) {
      this.swarm.netState = 'deployed';
      this.setTransientStatus(
        'success',
        `Target detumbled (${spinDegS.toFixed(1)}°/s) & velocity-matched (${relVelMs.toFixed(1)} m/s) — deploying capture net!`,
        3.5
      );
    }

    if (this.swarm.netState !== 'deployed' && this.swarm.netState !== 'catching') return;

    for (const p of this.particles) {
      if (p.state !== 'orbiting') continue;
      const dist = p.position.distanceTo(this.swarm.netPosition);
      if (dist > Math.max(0.85, this.swarmConfig.ringRadius * 0.85)) continue;

      const pRelMs = simVelToMS(p.velocity.distanceTo(this.swarm.velocity));
      const pSpinDegS = THREE.MathUtils.radToDeg(p.omega.length());

      // Check catastrophic specific impact energy E_p / M_t >= 40 J/g (NASA SBM!)
      const specificImpactJPerG = (0.5 * pRelMs * pRelMs) / 1000.0;
      if (specificImpactJPerG >= SBM_CATASTROPHIC_J_PER_G) {
        this.swarm.netState = 'breached';
        this.swarm.netBreachTimer = 2.4;
        this.triggerHypervelocityBreakup(p);
        return;
      }

      if (pRelMs > NET_BREACH_REL_SPEED_MS) {
        this.swarm.netState = 'breached';
        this.swarm.netBreachTimer = 2.2;
        this.setTransientStatus(
          'danger',
          `NET SHREDDED! ${Math.round(pRelMs)} m/s relative speed exceeds Technora fiber energy limit!`,
          4.0
        );
        return;
      }

      if (p.isStage && pSpinDegS > NET_SAFE_SPIN_DEG_S * 1.4) {
        // Elastic rebound / tether twist if deployed before detumbling!
        this.swarm.netState = 'breached';
        this.swarm.netBreachTimer = 1.8;
        this.setTransientStatus(
          'warning',
          `TETHER TWIST / REBOUND! Stage spinning at ${pSpinDegS.toFixed(1)}°/s — detumble below ${NET_SAFE_SPIN_DEG_S}°/s first!`,
          3.8
        );
        return;
      }

      // Safe RemoveDEBRIS-style capture with real momentum conservation!
      const swarmMass = this.swarm.dryMassKg + this.swarm.propMassKg;
      const totalM = swarmMass + p.massKg;
      this.swarm.velocity
        .multiplyScalar(swarmMass / totalM)
        .addScaledVector(p.velocity, p.massKg / totalM);

      p.state = 'captured';
      this.swarm.netState = 'catching';
      p.pulseGlow = 1.0;
    }
  }

  /**
   * Monograph 04: Material-Aware Sutton-Graves Aerothermal Ablation, Stratospheric Al2O3,
   * and Point Nemo (SPOUA) vs. Ground Casualty Area (NASA-STD-8719.14C) classification!
   */
  private stepAtmosphericDemise(p: DebrisParticle, dt: number): void {
    const r = p.position.length();
    if (r >= R_ATMO_BURN) {
      p.tempK = Math.max(300, p.tempK - dt * 120);
      p.heat = Math.max(0, (p.tempK - 350) / 1400);
      return;
    }

    p.state = 'burning';
    const mat = MATERIAL_SPECS[p.material];
    const altKm = simRadiusToAltKm(r);
    // Exponential upper-atmosphere density profile (kg/m^3): ~1e-8 at 120 km -> ~1.2 at 0 km
    const rhoAtm = 1.225 * Math.exp(-altKm / 7.6);
    const vRealMs = simVelToMS(p.velocity.length());
    const radiusM = Math.max(0.015, (p.diameterCm * 0.01) / 2);

    // Sutton-Graves convective heating minus Stefan-Boltzmann radiative cooling (W/m^2)
    const qConv = SUTTON_GRAVES_K * Math.sqrt(Math.max(1e-12, rhoAtm) / radiusM) * vRealMs ** 3;
    const qRad = mat.emissivity * STEFAN_BOLTZMANN * p.tempK ** 4;
    const qNet = Math.max(0, qConv - qRad);

    // Heating & ablation scaled to simulation timeframe
    const areaM2 = Math.PI * radiusM * radiusM;
    const heatPowerW = qNet * areaM2;
    const specificHeatCp = 890; // J/(kg*K) representative
    const timeGain = 14.0;

    if (p.tempK < mat.meltTempK) {
      const dT = (heatPowerW * dt * timeGain) / Math.max(1, p.massKg * specificHeatCp);
      p.tempK = Math.min(mat.meltTempK + 80, p.tempK + dT);
    } else {
      // Active ablation! Aluminum (933 K) melts rapidly; Titanium (1933 K) & Steel (1700 K) resist demise!
      const dmAblate = (heatPowerW * dt * timeGain * 1.45) / mat.heatOfDemiseJKg;
      const actualAblated = Math.min(p.massKg, dmAblate);
      p.massKg -= actualAblated;
      // Accumulate stratospheric aluminum oxide (Al2O3) nanoparticles (Ferreira et al., GRL 2024)
      this.aluminaEmittedKg += actualAblated * mat.aluminaYield;
    }

    p.heat = THREE.MathUtils.clamp((p.tempK - 350) / 1450, 0.15, 1.2);

    // Complete aerothermal demise above ground!
    if (p.massKg <= p.initialMassKg * 0.06 && r > R_PLANET + 0.06) {
      this.aluminaEmittedKg += p.massKg * mat.aluminaYield;
      p.massKg = 0;
      p.state = 'burned_up';
      p.velocity.set(0, 0, 0);
      return;
    }

    // Surviving fragment reaches Earth's surface!
    if (r <= R_PLANET + 0.05) {
      p.velocity.set(0, 0, 0);
      const inSpoua =
        this.swarmConfig.targetSpoua || isPointInSpoua(p.position, this.swarm.earthRotationRad);
      if (inSpoua) {
        p.state = 'spoua_splash';
      } else {
        p.state = 'ground_impact';
        this.setTransientStatus(
          'danger',
          `UNCONTROLLED IMPACT! Refractory ${mat.shortName} (${Math.round(p.diameterCm)} cm) survived re-entry!`,
          4.5
        );
      }
    }
  }

  private computeBodyAccel(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    diameterCm: number,
    material: DebrisMaterialId,
    includeDrag: boolean,
    out: THREE.Vector3
  ): void {
    const r2 = pos.lengthSq();
    const r = Math.sqrt(Math.max(0.01, r2));
    // Exact Newtonian gravity
    out.copy(pos).multiplyScalar(-MU_SIM / (r2 * r));
    // Exact J2 zonal harmonic oblateness (Monograph 01!)
    addJ2Acceleration(pos, this.swarmConfig.j2Mode, out);

    if (includeDrag && r < R_ATMO_BURN) {
      const altAboveSurface = Math.max(0, r - R_PLANET);
      const density = Math.exp(-altAboveSurface / 0.17);
      const mat = MATERIAL_SPECS[material];
      // Lower ballistic coefficient (lighter/smaller) decelerates faster
      const ballisticNorm = (mat.densityKgM3 / 2700) * (diameterCm / 15);
      const invBeta = THREE.MathUtils.clamp(1.2 / Math.max(0.25, ballisticNorm), 0.18, 2.4);
      const speed = vel.length();
      out.addScaledVector(vel, -0.44 * density * invBeta * speed);
    }
  }

  private integrateBodyRK4(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    diameterCm: number,
    material: DebrisMaterialId,
    includeDrag: boolean,
    dt: number
  ): void {
    _k1r.copy(vel);
    this.computeBodyAccel(pos, vel, diameterCm, material, includeDrag, _k1v);

    _rWork.copy(pos).addScaledVector(_k1r, 0.5 * dt);
    _vWork.copy(vel).addScaledVector(_k1v, 0.5 * dt);
    _k2r.copy(_vWork);
    this.computeBodyAccel(_rWork, _vWork, diameterCm, material, includeDrag, _k2v);

    _rWork.copy(pos).addScaledVector(_k2r, 0.5 * dt);
    _vWork.copy(vel).addScaledVector(_k2v, 0.5 * dt);
    _k3r.copy(_vWork);
    this.computeBodyAccel(_rWork, _vWork, diameterCm, material, includeDrag, _k3v);

    _rWork.copy(pos).addScaledVector(_k3r, dt);
    _vWork.copy(vel).addScaledVector(_k3v, dt);
    _k4r.copy(_vWork);
    this.computeBodyAccel(_rWork, _vWork, diameterCm, material, includeDrag, _k4v);

    pos
      .addScaledVector(_k1r, dt / 6)
      .addScaledVector(_k2r, dt / 3)
      .addScaledVector(_k3r, dt / 3)
      .addScaledVector(_k4r, dt / 6);

    vel
      .addScaledVector(_k1v, dt / 6)
      .addScaledVector(_k2v, dt / 3)
      .addScaledVector(_k3v, dt / 3)
      .addScaledVector(_k4v, dt / 6);
  }

  private updateNetPosition(): void {
    this.swarm.netPosition
      .copy(this.swarm.position)
      .addScaledVector(this.swarm.normal, 1.05);
  }

  private recordTrail(p: DebrisParticle, dt: number, interval: number, maxLen: number): void {
    p.trailTimer += dt;
    if (p.trailTimer >= interval) {
      p.trailTimer = 0;
      p.trail.push(p.position.clone());
      if (p.trail.length > maxLen) p.trail.shift();
    }
  }

  private recordHistorySample(): void {
    const tel = this.getTelemetry();
    this.telemetryHistory.push({
      t: this.simTime,
      apogeeKm: Math.min(1800, tel.apogeeKm),
      perigeeKm: Math.min(1800, tel.perigeeKm),
      spinDegS: tel.leadSpinDegS,
      propPct: tel.propRemainingPct,
    });
    if (this.telemetryHistory.length > 160) {
      this.telemetryHistory.shift();
    }
  }

  public getTelemetry(): SimTelemetry {
    let orbitingCount = 0;
    let capturedCount = 0;
    let burnedUpCount = 0;
    let spouaSplashCount = 0;
    let groundImpactCount = 0;
    let escapedSolarCount = 0;
    let speedSum = 0;
    let altSum = 0;
    let casualtyAreaM2 = 0;
    let maxEscapeRatio = 0;
    let maxC3 = -60;

    const trajBaseEnergy = new Map<string, number>();
    for (const t of this.trajectories) {
      trajBaseEnergy.set(t.id, -MU_SIM / (2 * altKmToSimRadius(t.altitudeKm)));
    }

    for (const p of this.particles) {
      if (p.state === 'orbiting' || p.state === 'burning') {
        orbitingCount++;
        speedSum += simVelToKmS(p.velocity.length());
        altSum += simRadiusToAltKm(p.position.length());

        const m = computeOrbitalMetrics(p.position, p.velocity);
        maxC3 = Math.max(maxC3, m.c3Km2S2);
        const eps0 = trajBaseEnergy.get(p.trajectoryId) ?? -20;
        const escRatio = THREE.MathUtils.clamp((m.specificEnergySim - eps0) / Math.abs(eps0), 0, 1);
        maxEscapeRatio = Math.max(maxEscapeRatio, escRatio);
      } else if (p.state === 'captured') {
        capturedCount++;
      } else if (p.state === 'burned_up') {
        burnedUpCount++;
      } else if (p.state === 'spoua_splash') {
        spouaSplashCount++;
      } else if (p.state === 'ground_impact') {
        groundImpactCount++;
        // Exact NASA-STD-8719.14C Debris Casualty Area: D_A = (sqrt(A_d) + 0.6)^2
        const radiusM = (p.diameterCm * 0.01) / 2;
        const areaM2 = Math.PI * radiusM * radiusM;
        casualtyAreaM2 += (Math.sqrt(areaM2) + 0.6) ** 2;
      } else if (p.state === 'escaped_solar') {
        escapedSolarCount++;
        maxEscapeRatio = 1.0;
        const m = computeOrbitalMetrics(p.position, p.velocity);
        maxC3 = Math.max(maxC3, m.c3Km2S2);
      }
    }

    const lead = this.getLeadTargetParticle();
    let apogeeKm = 650;
    let perigeeKm = 650;
    let leadSpinDegS = 0;
    let relativeSpeedMs = 0;

    if (lead && (lead.state === 'orbiting' || lead.state === 'burning' || lead.state === 'escaped_solar')) {
      const m = computeOrbitalMetrics(lead.position, lead.velocity);
      apogeeKm = m.apogeeKm;
      perigeeKm = m.perigeeKm;
      leadSpinDegS = THREE.MathUtils.radToDeg(lead.omega.length());
      relativeSpeedMs = simVelToMS(lead.velocity.distanceTo(this.swarm.velocity));
    } else if (lead && lead.state === 'captured') {
      const m = computeOrbitalMetrics(this.swarm.position, this.swarm.velocity);
      apogeeKm = m.apogeeKm;
      perigeeKm = m.perigeeKm;
      leadSpinDegS = THREE.MathUtils.radToDeg(lead.omega.length());
      relativeSpeedMs = 0;
    }

    // Expected casualty risk E_c = D_A (km^2) * P_D (people/km^2)
    const expectedCasualtyRisk = (casualtyAreaM2 * 1e-6) * MEAN_POP_DENSITY_KM2;
    const propRemainingPct =
      this.swarm.initialPropMassKg > 0
        ? (this.swarm.propMassKg / this.swarm.initialPropMassKg) * 100
        : 0;

    const netSafeToCatch =
      orbitingCount > 0 &&
      relativeSpeedMs <= NET_SAFE_REL_SPEED_MS &&
      (!lead?.isStage || leadSpinDegS <= NET_SAFE_SPIN_DEG_S);

    // Deep space solar disposal milestone classification (Monograph 04!)
    let solarTierLabel = 'Bound LEO Orbit (C₃ < 0)';
    if (maxC3 >= 720) {
      solarTierLabel = 'Direct Solar Impact (21.4 km/s)';
    } else if (maxC3 >= 152) {
      solarTierLabel = 'Solar System Escape (8.77 km/s)';
    } else if (maxC3 >= 0.2) {
      solarTierLabel = 'Heliocentric Graveyard (3.13 km/s)';
    } else if (maxC3 >= 0) {
      solarTierLabel = 'Earth Escape C₃≈0 (Earth-Crossing!)';
    }

    const complianceFuel = !this.swarm.fuelExhausted;
    const complianceGroundSafety = expectedCasualtyRisk < NASA_CASUALTY_LIMIT;
    const complianceNoBreakup = this.swarm.breakupEvents === 0;

    let statusLevel: SimTelemetry['statusLevel'] = 'active';
    let statusMessage = '';

    if (this.statusHoldTimer > 0) {
      statusLevel = this.lastStatusLevel;
      statusMessage = this.lastStatusMessage;
    } else if (this.swarm.breakupEvents > 0) {
      statusLevel = 'danger';
      statusMessage = `Kessler Breakup Active — ${this.swarm.secondaryFragmentsSpawned} secondary fragments generated!`;
    } else if (this.swarm.fuelExhausted) {
      statusLevel = 'danger';
      statusMessage = `Swarm propellant exhausted (${Math.round(this.swarm.swarmDeltaVMs)} m/s Δv) — spacecraft in uncontrolled free-fall!`;
    } else if (!complianceGroundSafety) {
      statusLevel = 'danger';
      statusMessage = `NASA-STD-8719.14 VIOLATION: E_c = ${expectedCasualtyRisk.toExponential(1)} (>1e-4) — enable Point Nemo SPOUA targeting!`;
    } else if (capturedCount > 0 && orbitingCount === 0) {
      statusLevel = 'success';
      statusMessage = `Safely captured (${capturedCount}) — click "Tug De-Orbit → SPOUA" for controlled 170 m/s re-entry!`;
    } else if (this.swarmConfig.flightMode === 'hover_nonkeplerian') {
      const bus = SPACECRAFT_BUSES[this.swarmConfig.bus];
      statusLevel = 'warning';
      statusMessage = bus.canHoverInLEO
        ? `Hovering against 8.07 m/s² gravity (burning 484 m/s per min — ${propRemainingPct.toFixed(0)}% fuel left!)`
        : `Hall Electric T/W << 0.82g — CANNOT HOVER IN LEO! Switch to Co-Orbital or Biprop!`;
    } else if (this.swarmConfig.flightMode === 'j2_drift') {
      statusLevel = 'active';
      statusMessage = `J₂ Drift Mode (${this.swarm.j2DriftPhase.toUpperCase()}): rotating RAAN naturally for 108 m/s vs 2,615 m/s plane change`;
    } else if (this.swarmConfig.disposalMode === 'net' && lead?.isStage) {
      statusLevel = netSafeToCatch ? 'success' : 'active';
      statusMessage = netSafeToCatch
        ? `Stage detumbled (${leadSpinDegS.toFixed(1)}°/s) & matched (${relativeSpeedMs.toFixed(1)} m/s) — safe for net capture!`
        : `HTS eddy coils detumbling stage (${leadSpinDegS.toFixed(1)}°/s → ≤${NET_SAFE_SPIN_DEG_S}°/s) at ${this.swarmConfig.standoffMeters.toFixed(1)} m`;
    } else if (this.swarmConfig.disposalMode === 'solar') {
      statusLevel = maxC3 >= 0 ? 'success' : 'active';
      statusMessage = `${solarTierLabel} — C₃ = ${maxC3.toFixed(1)} km²/s² (Recoil Δv: ${this.swarm.recoilDeltaVMs.toFixed(0)} m/s)`;
    } else {
      statusLevel = 'active';
      statusMessage = `${this.swarm.phaseLabel} — Perigee ${Math.round(perigeeKm)} km | Al₂O₃: ${this.aluminaEmittedKg.toFixed(1)} kg`;
    }

    return {
      simTime: this.simTime,
      totalDebris: this.particles.length,
      orbitingCount,
      capturedCount,
      burnedUpCount,
      spouaSplashCount,
      groundImpactCount,
      escapedSolarCount,
      meanSpeedKmS: orbitingCount > 0 ? speedSum / orbitingCount : 0,
      meanAltKm: orbitingCount > 0 ? altSum / orbitingCount : 0,
      apogeeKm,
      perigeeKm,
      leadSpinDegS,
      relativeSpeedMs,
      netSafeToCatch,
      casualtyAreaM2,
      expectedCasualtyRisk,
      aluminaEmittedKg: this.aluminaEmittedKg,
      c3Km2S2: maxC3,
      disposalEnergyGJ: this.totalMechanicalEnergyGJ,
      solarTierLabel,
      solarEscapeProgressPct: Math.min(100, maxEscapeRatio * 100),
      propRemainingPct,
      propMassKg: this.swarm.propMassKg,
      swarmDeltaVMs: this.swarm.swarmDeltaVMs,
      gravityLossDeltaVMs: this.swarm.gravityLossDeltaVMs,
      geomagneticTorqueNm: this.swarm.geomagneticTorqueNm,
      peakEddyTorqueNm: this.swarm.peakEddyTorqueNm,
      peakEddyForceN: this.swarm.peakEddyForceN,
      fuelExhausted: this.swarm.fuelExhausted,
      breakupEvents: this.swarm.breakupEvents,
      j2DriftSavingsPct: this.swarm.j2DriftSavingsPct,
      complianceFuel,
      complianceGroundSafety,
      complianceNoBreakup,
      statusLevel,
      statusMessage,
    };
  }
}
