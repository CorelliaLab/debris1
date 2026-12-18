import * as THREE from 'three';

export type DisposalMode = 'net' | 'atmosphere' | 'solar';
export type SwarmFlightMode = 'coorbital' | 'j2_drift' | 'hover_nonkeplerian';
export type ActuatorType = 'hts_eddy' | 'ion_shepherd' | 'uv_laser';
export type DebrisMaterialId = 'aluminum' | 'titanium' | 'steel' | 'cfrp';
export type SpacecraftBusId = 'chemical_mkv' | 'electric_espa';
export type TargetMode = 'stage' | 'single' | 'cloud';
export type CameraMode = 'global' | 'ring' | 'chase' | 'node';
export type GlobeStyle = 'earth' | 'blueprint';
export type J2Mode = 'off' | 'real' | 'accelerated';

export type DebrisState =
  | 'orbiting'
  | 'captured'
  | 'burning'
  | 'burned_up'
  | 'spoua_splash'
  | 'ground_impact'
  | 'escaped_solar';

export interface TrajectoryConfig {
  id: string;
  label: string;
  color: string;
  altitudeKm: number;
  eccentricity: number;
  inclinationDeg: number;
  raanDeg: number;
  argPeriapsisDeg: number;
  initialAnomalyDeg: number;
  /** 'stage' = intact tumbling upper stage (6-DOF Ariane-4 H10), 'single' = single fragment, 'cloud' = multi-material cloud */
  mode: TargetMode;
  particleCount: number;
  cloudSpread: number;
  /** Typical fragment diameter in cm (4..180) */
  debrisDiameterCm: number;
  /** Primary material (in cloud mode can also mix materials via dielectricPercent) */
  material: DebrisMaterialId;
  /** Percentage of non-conductive CFRP dielectric fragments in cloud mode (0..100) */
  dielectricPercent: number;
  /** Initial rigid-body tumble speed in deg/s (especially visible on 'stage' targets) */
  initialSpinDegS: number;
}

export interface DebrisParticle {
  id: number;
  trajectoryId: string;
  isStage: boolean;
  isSecondaryFragment: boolean;
  material: DebrisMaterialId;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  /** 6-DOF rigid-body orientation quaternion & angular velocity (rad/s in world/body frame) */
  quaternion: THREE.Quaternion;
  omega: THREE.Vector3;
  /** Principal moments of inertia (kg*m^2) for Euler dynamics */
  inertia: THREE.Vector3;
  /** Mass in kg (derived from material density & geometry; ablates during re-entry) */
  initialMassKg: number;
  massKg: number;
  /** Characteristic diameter in cm */
  diameterCm: number;
  /** Visual scale factor */
  scale: number;
  state: DebrisState;
  /** Surface temperature in Kelvin during atmospheric re-entry (300 K baseline) */
  tempK: number;
  /** Normalized heat glow [0, 1] */
  heat: number;
  /** Recent actuator interaction highlight [0, 1] */
  pulseGlow: number;
  /** Cumulative passes or active engagement pulses */
  passes: number;
  lastPassTime: number;
  /** Offset inside capture net once captured */
  capturedOffset: THREE.Vector3;
  trail: THREE.Vector3[];
  trailTimer: number;
}

export interface IntersectionNode {
  position: THREE.Vector3;
  trajectoryIds: string[];
  tangents: Record<string, THREE.Vector3>;
  radialGapSim: number;
}

export interface SwarmConfig {
  enabled: boolean;
  flightMode: SwarmFlightMode;
  actuator: ActuatorType;
  bus: SpacecraftBusId;
  disposalMode: DisposalMode;
  j2Mode: J2Mode;
  /** True SI scaling vs interactive time-compressed acceleration for real-time visualization */
  timeCompressedPhysics: boolean;
  /** Number of drones in ring (3..10; 3-6 for ReBCO HTS cage, 1-6 for IBS/Laser) */
  droneCount: number;
  /** Visual ring aperture radius in scene units (0.7..2.2) */
  ringRadius: number;
  /** Physical standoff distance in meters (1.5..25 m) used for exact r^-6 / r^-7 EM scaling! */
  standoffMeters: number;
  /** HTS dipole moment exponent: 10^4, 10^5, or 10^6 A*m^2 */
  coilMomentAm2: number;
  /** Antisymmetric dipole phasing cancels net geomagnetic disturbance torque */
  antisymmetricCoils: boolean;
  /** Actuator throttle / pulse authority multiplier (0.2..2.0) */
  actuatorPower: number;
  /** Target controlled Point Nemo (SPOUA) ocean corridor for atmospheric de-orbit */
  targetSpoua: boolean;
  /** Auto-deploy net when co-orbital v_rel <= 5 m/s and target tumble <= 2 deg/s */
  autoDeployNet: boolean;
  /** Station orbit anomaly for Hover mode */
  stationAnomalyDeg: number;
}

export interface VisualConfig {
  showVelocityVectors: boolean;
  showOrbitLines: boolean;
  showMagneticField: boolean;
  showAtmosphereShell: boolean;
  showSpouaZone: boolean;
  showTrails: boolean;
  globeStyle: GlobeStyle;
}

export interface TelemetrySample {
  t: number;
  apogeeKm: number;
  perigeeKm: number;
  spinDegS: number;
  propPct: number;
}

export interface SwarmRuntimeState {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  targetPosition: THREE.Vector3;
  normal: THREE.Vector3;
  targetNormal: THREE.Vector3;
  activeTrajectoryId: string | null;
  activeIntersection: IntersectionNode | null;
  allIntersections: IntersectionNode[];

  // Tsiolkovsky propulsion state
  dryMassKg: number;
  initialPropMassKg: number;
  propMassKg: number;
  fuelExhausted: boolean;
  swarmDeltaVMs: number;
  gravityLossDeltaVMs: number;
  j2DriftSavingsPct: number | null;
  j2DriftPhase: 'idle' | 'lowering' | 'drifting' | 'raising' | 'aligned';

  // Live actuator visual & physical telemetry
  pulseIntensity: number;
  pulseType: 'detumble' | 'braking' | 'prograde' | 'ibs' | 'laser';
  laserTargetPos: THREE.Vector3 | null;
  laserBeamAlpha: number;
  rcsActivity: number;
  divertActivity: number;
  geomagneticTorqueNm: number;
  peakEddyTorqueNm: number;
  peakEddyForceN: number;
  recoilDeltaVMs: number;

  // Capture net & post-capture de-orbit tug
  netState: 'stowed' | 'deployed' | 'catching' | 'breached' | 'towing';
  netOpenFactor: number;
  netBreachTimer: number;
  netPosition: THREE.Vector3;
  phaseLabel: string;

  // Catastrophic NASA SBM breakup event flash
  breakupFlashTimer: number;
  breakupEvents: number;
  secondaryFragmentsSpawned: number;

  // Earth rotation angle (rad) so SPOUA corridor rotates accurately
  earthRotationRad: number;
}

export interface SimTelemetry {
  simTime: number;
  totalDebris: number;
  orbitingCount: number;
  capturedCount: number;
  burnedUpCount: number;
  spouaSplashCount: number;
  groundImpactCount: number;
  escapedSolarCount: number;
  meanSpeedKmS: number;
  meanAltKm: number;
  apogeeKm: number;
  perigeeKm: number;
  /** Target angular velocity magnitude (deg/s) for 6-DOF detumbling */
  leadSpinDegS: number;
  /** True relative closing speed between net/swarm and target (m/s) */
  relativeSpeedMs: number;
  netSafeToCatch: boolean;
  /** NASA-STD-8719.14C projected casualty area (m^2) & expected casualty risk Ec */
  casualtyAreaM2: number;
  expectedCasualtyRisk: number;
  /** Stratospheric Al2O3 alumina nanoparticles emitted (kg, Ferreira et al. 2024) */
  aluminaEmittedKg: number;
  /** Deep space disposal metrics */
  c3Km2S2: number;
  disposalEnergyGJ: number;
  solarTierLabel: string;
  solarEscapeProgressPct: number;
  /** Swarm Tsiolkovsky & EM metrics */
  propRemainingPct: number;
  propMassKg: number;
  swarmDeltaVMs: number;
  gravityLossDeltaVMs: number;
  geomagneticTorqueNm: number;
  peakEddyTorqueNm: number;
  peakEddyForceN: number;
  fuelExhausted: boolean;
  breakupEvents: number;
  j2DriftSavingsPct: number | null;
  /** Compliance scorecard flags */
  complianceFuel: boolean;
  complianceGroundSafety: boolean;
  complianceNoBreakup: boolean;
  /** Contextual status banner */
  statusLevel: 'idle' | 'active' | 'success' | 'warning' | 'danger';
  statusMessage: string;
}

export interface ScenarioPreset {
  id: string;
  name: string;
  shortDesc: string;
  cameraMode: CameraMode;
  swarm: Partial<SwarmConfig>;
  trajectories: TrajectoryConfig[];
}
