import * as THREE from 'three';
import type { SwarmConfig, SwarmRuntimeState } from '../sim/types';

interface DroneVisual {
  root: THREE.Group;
  divertFlames: THREE.Mesh[];
  rcsFlames: THREE.Mesh[];
  coilGlowMat: THREE.MeshStandardMaterial;
  phaseOffset: number;
}

/**
 * Procedural 3D rendering of the Lockheed Martin MKV-L inspired Magnetic Repulsor Drone Swarm,
 * including pulsed hydrazine divert & attitude RCS plumes, electromagnetic aperture pulse rings,
 * flux links, and the downstream deployable woven capture net.
 */
export class DroneSwarmRenderer {
  public readonly group = new THREE.Group();
  private readonly ringGroup = new THREE.Group();
  private readonly drones: DroneVisual[] = [];
  private builtDroneCount = 0;

  // Magnetic aperture visuals
  private apertureTorus: THREE.Mesh;
  private apertureMat: THREE.MeshBasicMaterial;
  private pulseWaves: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[] = [];
  private fluxLines: THREE.LineSegments;
  private fluxPositions: Float32Array;

  // Deployable Capture Net downstream of the drone ring
  private netGroup = new THREE.Group();
  private netConeMesh: THREE.Mesh;
  private netWireMesh: THREE.Mesh;
  private netRimTorus: THREE.Mesh;
  private netMat: THREE.MeshBasicMaterial;
  private netWireMat: THREE.MeshBasicMaterial;

  // Shared materials for MKV-L drones
  private matHullDark = new THREE.MeshStandardMaterial({
    color: '#2c3543',
    metalness: 0.72,
    roughness: 0.34,
  });
  private matTitanium = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    metalness: 0.85,
    roughness: 0.25,
  });
  private matGoldFoil = new THREE.MeshStandardMaterial({
    color: '#d99b26',
    metalness: 0.9,
    roughness: 0.28,
  });
  private matCopperCoil = new THREE.MeshStandardMaterial({
    color: '#c26d3a',
    metalness: 0.88,
    roughness: 0.26,
  });
  private matFlameCore = new THREE.MeshBasicMaterial({
    color: '#fef08a',
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private matFlameOuter = new THREE.MeshBasicMaterial({
    color: '#fb923c',
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  private animTime = 0;
  private _quat = new THREE.Quaternion();
  private _zAxis = new THREE.Vector3(0, 0, 1);

  constructor() {
    this.group.add(this.ringGroup);

    // Subtle electromagnetic aperture ring connecting the swarm
    this.apertureMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.apertureTorus = new THREE.Mesh(new THREE.TorusGeometry(1, 0.016, 12, 72), this.apertureMat);
    this.ringGroup.add(this.apertureTorus);

    // 3 animated magnetic pulse wave rings
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(1, 0.022, 10, 64), mat);
      this.ringGroup.add(mesh);
      this.pulseWaves.push({ mesh, mat, phase: i / 3 });
    }

    // Radial magnetic repulsor flux lines from each drone inward toward the gate centerline
    const maxSegments = 24;
    this.fluxPositions = new Float32Array(maxSegments * 2 * 3);
    const fluxGeo = new THREE.BufferGeometry();
    fluxGeo.setAttribute('position', new THREE.BufferAttribute(this.fluxPositions, 3));
    this.fluxLines = new THREE.LineSegments(
      fluxGeo,
      new THREE.LineBasicMaterial({
        color: '#7dd3fc',
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.ringGroup.add(this.fluxLines);

    // Build Capture Net (positioned downstream along +Z in ringGroup local coords!)
    const netGeo = new THREE.ConeGeometry(0.82, 1.55, 16, 6, true);
    // Point apex downstream (+Z), open mouth facing upstream (-Z toward drone ring)
    netGeo.rotateX(Math.PI / 2);
    this.netMat = new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.netConeMesh = new THREE.Mesh(netGeo, this.netMat);
    this.netGroup.add(this.netConeMesh);

    this.netWireMat = new THREE.MeshBasicMaterial({
      color: '#6ee7b7',
      wireframe: true,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.netWireMesh = new THREE.Mesh(netGeo, this.netWireMat);
    this.netGroup.add(this.netWireMesh);

    // Structural carbon rim + 4 anchor tethers on the capture net mouth
    const rimGeo = new THREE.TorusGeometry(0.82, 0.024, 10, 32);
    this.netRimTorus = new THREE.Mesh(
      rimGeo,
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        metalness: 0.8,
        roughness: 0.3,
      })
    );
    this.netRimTorus.position.z = -0.77;
    this.netGroup.add(this.netRimTorus);

    // 4 small collector anchor pods on the net mouth rim
    const podGeo = new THREE.BoxGeometry(0.09, 0.09, 0.14);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const pod = new THREE.Mesh(podGeo, this.matGoldFoil);
      pod.position.set(Math.cos(a) * 0.82, Math.sin(a) * 0.82, -0.77);
      this.netGroup.add(pod);
    }

    this.netGroup.position.z = 1.65;
    this.netGroup.visible = false;
    this.ringGroup.add(this.netGroup);

    this.rebuildDrones(6);
  }

  /**
   * Constructs a compact Lockheed Martin MKV-L inspired orbital thruster drone:
   * - Cylindrical avionics core & gold thermal foil telemetry cap
   * - 4 spherical titanium pressurized fuel tanks nestled around waist
   * - 4 radial divert thruster bells with animated flickering hydrazine plumes
   * - 4 corner micro-RCS attitude control thrusters
   * - Inward-facing copper-wound electromagnetic repulsor emitter coil
   */
  private createMkvDrone(index: number): DroneVisual {
    const root = new THREE.Group();

    // Central cylindrical propulsion bus (aligned with local +Y pointing radially inward!)
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.32, 12), this.matHullDark);
    root.add(core);

    // Rear thermal gold foil electronics cap
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.085, 0.08, 8), this.matGoldFoil);
    cap.position.y = -0.19;
    root.add(cap);

    // 4 spherical propellant tanks around waist (signature MKV-L hover-test look)
    const tankGeo = new THREE.SphereGeometry(0.056, 12, 10);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const tank = new THREE.Mesh(tankGeo, this.matTitanium);
      tank.position.set(Math.cos(ang) * 0.095, -0.02, Math.sin(ang) * 0.095);
      root.add(tank);
    }

    // 4 radial divert thruster nozzles + flickering flame cones
    const divertFlames: THREE.Mesh[] = [];
    const nozzleGeo = new THREE.ConeGeometry(0.028, 0.065, 8, 1, true);
    const flameGeo = new THREE.ConeGeometry(0.032, 0.24, 8);
    flameGeo.translate(0, -0.12, 0);

    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const dirX = Math.cos(ang);
      const dirZ = Math.sin(ang);

      const nozzleHolder = new THREE.Group();
      nozzleHolder.position.set(dirX * 0.11, 0.01, dirZ * 0.11);
      nozzleHolder.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, -1, 0),
        new THREE.Vector3(dirX, 0, dirZ)
      );

      const nozzle = new THREE.Mesh(nozzleGeo, this.matTitanium);
      nozzleHolder.add(nozzle);

      const flame = new THREE.Mesh(flameGeo, this.matFlameOuter);
      flame.position.y = -0.03;
      flame.scale.set(0.01, 0.01, 0.01);
      nozzleHolder.add(flame);
      divertFlames.push(flame);

      root.add(nozzleHolder);
    }

    // 4 small attitude-control micro-RCS thruster plumes (high-frequency stutter flashes!)
    const rcsFlames: THREE.Mesh[] = [];
    const rcsGeo = new THREE.ConeGeometry(0.018, 0.14, 6);
    rcsGeo.translate(0, -0.07, 0);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const rcsHolder = new THREE.Group();
      rcsHolder.position.set(Math.cos(ang) * 0.08, -0.14, Math.sin(ang) * 0.08);
      rcsHolder.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, -1, 0),
        new THREE.Vector3(Math.cos(ang), -0.35, Math.sin(ang)).normalize()
      );
      const rcsFlame = new THREE.Mesh(rcsGeo, this.matFlameCore);
      rcsFlame.scale.set(0.01, 0.01, 0.01);
      rcsHolder.add(rcsFlame);
      rcsFlames.push(rcsFlame);
      root.add(rcsHolder);
    }

    // Forward electromagnetic repulsor emitter coil (+Y points inward toward ring center!)
    const coilMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#38bdf8',
      emissiveIntensity: 0.7,
      metalness: 0.5,
      roughness: 0.2,
    });
    const coilHousing = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.022, 10, 24), this.matCopperCoil);
    coilHousing.rotation.x = Math.PI / 2;
    coilHousing.position.y = 0.19;
    root.add(coilHousing);

    const coilEmitter = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.013, 8, 20), coilMat);
    coilEmitter.rotation.x = Math.PI / 2;
    coilEmitter.position.y = 0.205;
    root.add(coilEmitter);

    // 3 slim support struts holding the emitter coil
    const strutGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.1, 6);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const strut = new THREE.Mesh(strutGeo, this.matTitanium);
      strut.position.set(Math.cos(a) * 0.075, 0.15, Math.sin(a) * 0.075);
      root.add(strut);
    }

    return {
      root,
      divertFlames,
      rcsFlames,
      coilGlowMat: coilMat,
      phaseOffset: index * 1.731,
    };
  }

  private rebuildDrones(count: number): void {
    for (const d of this.drones) {
      this.ringGroup.remove(d.root);
    }
    this.drones.length = 0;
    this.builtDroneCount = count;

    for (let i = 0; i < count; i++) {
      const drone = this.createMkvDrone(i);
      this.drones.push(drone);
      this.ringGroup.add(drone.root);
    }
  }

  public update(
    dt: number,
    swarm: SwarmRuntimeState,
    config: SwarmConfig,
    showMagneticField: boolean
  ): void {
    this.animTime += dt;

    if (config.droneCount !== this.builtDroneCount) {
      this.rebuildDrones(config.droneCount);
    }

    // Position and orient the entire ring group so local +Z matches swarm.normal (debris travel direction)
    this.ringGroup.position.copy(swarm.position);
    this._quat.setFromUnitVectors(this._zAxis, swarm.normal);
    this.ringGroup.quaternion.copy(this._quat);

    const radius = config.ringRadius;
    this.apertureTorus.scale.setScalar(radius);
    this.apertureTorus.visible = showMagneticField && config.enabled;

    // Color-code magnetic field by active pulse mode
    const fieldColor =
      config.disposalMode === 'solar'
        ? '#facc15'
        : config.disposalMode === 'atmosphere'
          ? '#fb923c'
          : '#38bdf8';
    this.apertureMat.color.set(fieldColor);
    this.apertureMat.opacity = 0.22 + swarm.pulseIntensity * 0.55;

    // Place each MKV-L drone symmetrically around the ring perimeter, pointing its coil radially inward
    const n = this.drones.length;
    let fluxIdx = 0;
    const pulse = swarm.pulseIntensity;

    for (let i = 0; i < n; i++) {
      const d = this.drones[i];
      const angle = (i / n) * Math.PI * 2 + this.animTime * 0.08;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      // Subtle micro-hover oscillation (just like active hover control!)
      const jitterR = Math.sin(this.animTime * 7.5 + d.phaseOffset) * 0.018;
      const jitterZ = Math.cos(this.animTime * 6.2 + d.phaseOffset * 1.4) * 0.022;
      const rPos = radius + jitterR;

      d.root.position.set(cosA * rPos, sinA * rPos, jitterZ);
      // Orient local +Y radially inward (-cosA, -sinA, 0) toward ring centerline
      d.root.rotation.set(0, 0, angle + Math.PI / 2);

      // Repulsor coil glow reacts strongly to active magnetic pulsing
      d.coilGlowMat.color.set(fieldColor);
      d.coilGlowMat.emissive.set(fieldColor);
      d.coilGlowMat.emissiveIntensity = config.enabled ? 0.55 + pulse * 2.8 : 0.12;

      // Iconic Lockheed MKV-L rapid-fire divert & RCS thruster flashes!
      for (let j = 0; j < d.divertFlames.length; j++) {
        const flicker = Math.sin(this.animTime * 42 + d.phaseOffset * 3 + j * 2.1);
        const burst = swarm.divertActivity > 0.05 && flicker > -0.15;
        const microHold = Math.sin(this.animTime * 29 + d.phaseOffset * 5 + j * 4.3) > 0.82;
        const mag = burst
          ? swarm.divertActivity * (0.7 + 0.5 * Math.abs(flicker))
          : microHold
            ? 0.35
            : 0.001;
        d.divertFlames[j].scale.set(0.6 + mag * 0.6, Math.max(0.01, mag * 1.4), 0.6 + mag * 0.6);
      }

      for (let j = 0; j < d.rcsFlames.length; j++) {
        const crackle = Math.sin(this.animTime * 58 + d.phaseOffset * 7 + j * 1.9);
        const active =
          (swarm.rcsActivity > 0.14 && crackle > 0.1) || (pulse > 0.35 && crackle > -0.1);
        const s = active ? 0.45 + swarm.rcsActivity * 0.9 + pulse * 0.5 : 0.001;
        d.rcsFlames[j].scale.set(0.5 + s * 0.4, Math.max(0.01, s), 0.5 + s * 0.4);
      }

      // Flux line from drone emitter coil inward toward ring core
      if (fluxIdx < 24) {
        const base = fluxIdx * 6;
        this.fluxPositions[base] = cosA * (rPos - 0.22);
        this.fluxPositions[base + 1] = sinA * (rPos - 0.22);
        this.fluxPositions[base + 2] = jitterZ;
        const innerR = Math.max(0.08, radius * (0.35 - pulse * 0.22));
        this.fluxPositions[base + 3] = cosA * innerR;
        this.fluxPositions[base + 4] = sinA * innerR;
        this.fluxPositions[base + 5] = jitterZ;
        fluxIdx++;
      }
    }

    // Zero unused flux segments
    for (let k = fluxIdx; k < 24; k++) {
      const base = k * 6;
      this.fluxPositions.fill(0, base, base + 6);
    }
    this.fluxLines.geometry.attributes.position.needsUpdate = true;
    (this.fluxLines.material as THREE.LineBasicMaterial).color.set(fieldColor);
    (this.fluxLines.material as THREE.LineBasicMaterial).opacity =
      showMagneticField && config.enabled ? 0.14 + pulse * 0.62 : 0;
    this.fluxLines.visible = showMagneticField && config.enabled;

    // Animated magnetic pulse wave rings (inward pinch + axial thrust!)
    for (const wave of this.pulseWaves) {
      if (!showMagneticField || !config.enabled) {
        wave.mesh.visible = false;
        continue;
      }
      wave.mesh.visible = true;
      const speed = 0.75 + pulse * 1.8;
      wave.phase = (wave.phase + dt * speed) % 1;

      wave.mat.color.set(fieldColor);
      if (config.disposalMode === 'solar') {
        // Prograde accelerator wave surging forward along +Z
        const zOff = (wave.phase - 0.3) * 1.4;
        const rad = radius * (0.92 - wave.phase * 0.25);
        wave.mesh.position.set(0, 0, zOff);
        wave.mesh.scale.setScalar(Math.max(0.1, rad));
      } else {
        // Radial collimation pinch wave compressing inward toward stream axis
        const rad = radius * (1.0 - wave.phase * 0.84);
        const zOff = (0.5 - wave.phase) * 0.35;
        wave.mesh.position.set(0, 0, zOff);
        wave.mesh.scale.setScalar(Math.max(0.08, rad));
      }

      const env = Math.sin(wave.phase * Math.PI);
      wave.mat.opacity = env * (0.14 + pulse * 0.65);
    }

    // Deployable Capture Net visuals
    const showNet =
      config.disposalMode === 'net' && (swarm.netOpenFactor > 0.02 || swarm.netBreachTimer > 0);
    this.netGroup.visible = showNet;

    if (showNet) {
      const netScale = Math.max(0.05, swarm.netOpenFactor) * (radius / 1.25);
      this.netGroup.position.z = 1.38 + (1 - swarm.netOpenFactor) * 0.2;

      if (swarm.netBreachTimer > 0) {
        // Rupture / breach shake visual when net is hit too fast!
        const shake = Math.sin(this.animTime * 48) * 0.12 * (swarm.netBreachTimer / 2.4);
        this.netGroup.scale.set(1.15 + shake, 1.15 - shake, 1.3);
        this.netMat.color.set('#ef4444');
        this.netWireMat.color.set('#fca5a5');
        this.netMat.opacity = 0.28;
        this.netWireMat.opacity = 0.85;
      } else {
        this.netGroup.scale.setScalar(netScale);
        const catching = swarm.netState === 'catching';
        this.netMat.color.set(catching ? '#34d399' : '#38bdf8');
        this.netWireMat.color.set(catching ? '#a7f3d0' : '#7dd3fc');
        this.netMat.opacity = catching ? 0.22 : 0.13;
        this.netWireMat.opacity = catching ? 0.68 : 0.45;
      }
    }
  }
}
