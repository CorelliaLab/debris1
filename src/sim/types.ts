import * as THREE from 'three';

export type DisposalMode = 'net' | 'atmosphere' | 'solar';
export type SwarmRoutingMode = 'intersection' | 'progressive';
export type CameraMode = 'global' | 'ring' | 'chase' | 'node';
export type GlobeStyle = 'earth' | 'blueprint';

export type DebrisState =
  | 'orbiting'
  | 'captured'
  | 'burning'
  | 'burned_up'
  | 'ground_impact'
  | 'escaped_solar';

export interface TrajectoryConfig {
  id: string;
  label: string;
  color: string;
  /** Semi-major axis altitude in km (mapped to sim radius) */
  altitudeKm: number;
  /** Orbital eccentricity [0, 0.42] */
  eccentricity: number;
  /** Inclination in degrees [0, 88] */
  inclinationDeg: number;
  /** Right Ascension of Ascending Node (RAAN) in degrees [0, 360] */
  raanDeg: number;
  /** Argument of periapsis in degrees [0, 360] */
  argPeriapsisDeg: number;
  /** Starting true anomaly in degrees [0, 360] */
  initialAnomalyDeg: number;
  /** Single piece vs debris cloud */
  mode: 'single' | 'cloud';
  /** Number of pieces when in cloud mode (1..120) */
  particleCount: number;
  /** Initial 3D cloud dispersion radius in sim units (0.1..1.8) */
  cloudSpread: number;
  /** Typical metallic fragment diameter in cm (4..65) — drives burn-up safety */
  debrisDiameterCm: number;
  /** Percentage of particles that are magnetic / eddy-current responsive (0..100) */
  magneticPercent: number;
}

export interface DebrisParticle {
  id: number;
  trajectoryId: string;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  /** Local reference spin vector */
  spinAxis: THREE.Vector3;
  spinAngle: number;
  spinSpeed: number;
  /** Fragment diameter in cm */
  diameterCm: number;
  /** Visual scale factor */
  scale: number;
  /** Whether magnetic repulsor forces act on this piece */
  isMagnetic: boolean;
  state: DebrisState;
  /** Heat level [0, 1] during atmospheric entry */
  heat: number;
  /** Recent magnetic pulse highlight [0, 1] */
  pulseGlow: number;
  /** Cumulative passes through the drone ring */
  passes: number;
  /** Last simulation time this particle received a ring gate pass */
  lastPassTime: number;
  /** In Net Capture mode: cumulative braking progress [0, 1] representing matched rendezvous */
  brakingProgress: number;
  /** Offset inside capture net once captured */
  capturedOffset: THREE.Vector3;
  /** Trail history for single debris or burning/escaping streaks */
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
  disposalMode: DisposalMode;
  routingMode: SwarmRoutingMode;
  /** Number of MKV-L drones forming the magnetic ring (4..12) */
  droneCount: number;
  /** Radius of the drone ring aperture in sim units (0.7..2.4) */
  ringRadius: number;
  /** Radial inward collimation pulse strength (0.2..2.5) */
  collimationForce: number;
  /** Axial pulse strength per pass (0.1..1.8) */
  axialForce: number;
  /** Station angular position along primary orbit (degrees) when no shared node is used */
  stationAnomalyDeg: number;
  /** Auto-deploy net once stream is collimated and braked to safe velocity */
  autoDeployNet: boolean;
}

export interface VisualConfig {
  showVelocityVectors: boolean;
  showOrbitLines: boolean;
  showMagneticField: boolean;
  showAtmosphereShell: boolean;
  showTrails: boolean;
  globeStyle: GlobeStyle;
}

export interface SwarmRuntimeState {
  /** Current 3D center of the drone ring */
  position: THREE.Vector3;
  /** Desired target 3D center (when translating between orbits) */
  targetPosition: THREE.Vector3;
  /** Current unit normal of the drone ring (aligned with debris stream direction) */
  normal: THREE.Vector3;
  /** Desired unit normal (for smooth attitude pivoting at intersection nodes) */
  targetNormal: THREE.Vector3;
  /** Active trajectory currently targeted by the ring */
  activeTrajectoryId: string | null;
  /** Active shared intersection node if detected & used */
  activeIntersection: IntersectionNode | null;
  /** All detected intersections across active trajectories */
  allIntersections: IntersectionNode[];
  /** Magnetic repulsor pulse intensity [0, 1] for visual glow rings */
  pulseIntensity: number;
  /** Pulse flavor: 'collimating' | 'braking' | 'prograde' */
  pulseType: 'collimating' | 'braking' | 'prograde';
  /** Attitude pivot activity [0, 1] — drives MKV-L micro-RCS thruster flashes */
  rcsActivity: number;
  /** Divert translation activity [0, 1] — drives heavy divert thruster plumes */
  divertActivity: number;
  /** Cumulative Δv spent by the swarm (m/s) */
  swarmDeltaVMs: number;
  /** Hypothetical Δv if the swarm had to transit between orbits instead of pivoting */
  baselineTransitDeltaVMs: number;
  /** Number of attitude reconfigurations completed at intersection */
  attitudeReconfigs: number;
  /** Number of orbital transit relocations performed */
  transitRelocations: number;
  /** Capture net state */
  netState: 'stowed' | 'deployed' | 'catching' | 'breached';
  /** Capture net visual open amount [0, 1] */
  netOpenFactor: number;
  /** Timer for breach feedback animation */
  netBreachTimer: number;
  /** 3D position of the capture net station just downstream of the ring */
  netPosition: THREE.Vector3;
  /** Current phase label for HUD */
  phaseLabel: string;
}

export interface SimTelemetry {
  simTime: number;
  totalDebris: number;
  orbitingCount: number;
  magneticOrbitingCount: number;
  capturedCount: number;
  burnedUpCount: number;
  groundImpactCount: number;
  escapedSolarCount: number;
  meanSpeedKmS: number;
  meanAltKm: number;
  streamSpreadKm: number;
  collimationPct: number;
  totalPasses: number;
  /** Estimated relative impact velocity on net in m/s */
  netRelativeSpeedMs: number;
  /** True if safe to deploy net without shredding */
  netSafeToCatch: boolean;
  /** Average debris diameter among orbiting particles */
  meanDiameterCm: number;
  /** True if atmospheric burn-up poses ground casualty risk */
  burnupCasualtyRisk: boolean;
  /** Maximum specific orbital energy ratio toward escape [0, 1+] */
  solarEscapeProgressPct: number;
  /** Swarm Δv spent (m/s) */
  swarmDeltaVMs: number;
  /** Percent fuel saved via intersection node pivoting */
  nodeEnergySavedPct: number | null;
  /** Contextual alert status */
  statusLevel: 'idle' | 'active' | 'success' | 'warning' | 'danger';
  statusMessage: string;
}

export interface ScenarioPreset {
  id: string;
  name: string;
  shortDesc: string;
  cameraMode: CameraMode;
  globeStyle?: GlobeStyle;
  swarm: Partial<SwarmConfig>;
  trajectories: TrajectoryConfig[];
}
