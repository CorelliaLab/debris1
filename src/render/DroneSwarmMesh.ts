import * as THREE from 'three';
import type { SwarmConfig, SwarmRuntimeState } from '../sim/types';

interface DroneVisual {
  root: THREE.Group;
  divertFlames: THREE.Mesh[];
  rcsFlames: THREE.Mesh[];
  coilGlowMat: THREE.MeshStandardMaterial;
  ibsForwardPlume: THREE.Mesh;
  ibsRearPlume: THREE.Mesh;
  phaseOffset: number;
}

/**
 * Procedural 3D rendering of the v2 Drone Swarm:
 * - Lockheed Martin MKV-L / ReBCO HTS coil propulsion bus
 * - Pulsed hydrazine divert & RCS thrusters (flame out cleanly when fuelExhausted!)
 * - Switchable visual payloads:
 *   1) HTS Eddy-Current / Rotating-Dipole Ring (concentric field waves & radial flux)
 *   2) Ion Beam Shepherd (translucent collimated xenon plasma plume + opposing balance thruster)
 *   3) 355 nm Pulsed UV Laser Ablator (crisp pulsed beam & target ablation flash)
 * - Downstream deployable woven RemoveDEBRIS capture net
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

  // Pulsed 355 nm UV Laser beam (world-space line + ablation flash orb)
  private laserLine: THREE.Line;
  private laserMat: THREE.LineBasicMaterial;
  private laserFlash: THREE.Mesh;
  private laserFlashMat: THREE.MeshBasicMaterial;

  // Deployable Capture Net
  private netGroup = new THREE.Group();
  private netConeMesh: THREE.Mesh;
  private netWireMesh: THREE.Mesh;
  private netRimTorus: THREE.Mesh;
  private netMat: THREE.MeshBasicMaterial;
  private netWireMat: THREE.MeshBasicMaterial;

  // Shared materials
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
  private matIbsPlume = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  private animTime = 0;
  private _quat = new THREE.Quaternion();
  private _zAxis = new THREE.Vector3(0, 0, 1);
  private _worldLaserStart = new THREE.Vector3();

  constructor() {
    this.group.add(this.ringGroup);

    this.apertureMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.apertureTorus = new THREE.Mesh(new THREE.TorusGeometry(1, 0.016, 12, 72), this.apertureMat);
    this.ringGroup.add(this.apertureTorus);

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

    // 355 nm UV Pulsed Laser Beam (world space)
    const laserGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(0, 0, 1),
    ]);
    this.laserMat = new THREE.LineBasicMaterial({
      color: '#60a5fa',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.laserLine = new THREE.Line(laserGeo, this.laserMat);
    this.laserLine.frustumCulled = false;
    this.group.add(this.laserLine);

    this.laserFlashMat = new THREE.MeshBasicMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.laserFlash = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), this.laserFlashMat);
    this.laserFlash.visible = false;
    this.group.add(this.laserFlash);

    // Deployable RemoveDEBRIS Capture Net
    const netGeo = new THREE.ConeGeometry(0.84, 1.55, 16, 6, true);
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
      opacity: 0.54,
      depthWrite: false,
    });
    this.netWireMesh = new THREE.Mesh(netGeo, this.netWireMat);
    this.netGroup.add(this.netWireMesh);

    const rimGeo = new THREE.TorusGeometry(0.84, 0.024, 10, 32);
    this.netRimTorus = new THREE.Mesh(
      rimGeo,
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8, roughness: 0.3 })
    );
    this.netRimTorus.position.z = -0.77;
    this.netGroup.add(this.netRimTorus);

    const podGeo = new THREE.BoxGeometry(0.09, 0.09, 0.14);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const pod = new THREE.Mesh(podGeo, this.matGoldFoil);
      pod.position.set(Math.cos(a) * 0.84, Math.sin(a) * 0.84, -0.77);
      this.netGroup.add(pod);
    }

    this.netGroup.position.z = 1.25;
    this.netGroup.visible = false;
    this.ringGroup.add(this.netGroup);

    this.rebuildDrones(6);
  }

  private createMkvDrone(index: number): DroneVisual {
    const root = new THREE.Group();

    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.32, 12), this.matHullDark);
    root.add(core);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.085, 0.08, 8), this.matGoldFoil);
    cap.position.y = -0.19;
    root.add(cap);

    const tankGeo = new THREE.SphereGeometry(0.056, 12, 10);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const tank = new THREE.Mesh(tankGeo, this.matTitanium);
      tank.position.set(Math.cos(ang) * 0.095, -0.02, Math.sin(ang) * 0.095);
      root.add(tank);
    }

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
      nozzleHolder.add(new THREE.Mesh(nozzleGeo, this.matTitanium));

      const flame = new THREE.Mesh(flameGeo, this.matFlameOuter);
      flame.position.y = -0.03;
      flame.scale.set(0.01, 0.01, 0.01);
      nozzleHolder.add(flame);
      divertFlames.push(flame);
      root.add(nozzleHolder);
    }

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

    // Inward ReBCO HTS coil emitter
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

    const strutGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.1, 6);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const strut = new THREE.Mesh(strutGeo, this.matTitanium);
      strut.position.set(Math.cos(a) * 0.075, 0.15, Math.sin(a) * 0.075);
      root.add(strut);
    }

    // Ion Beam Shepherd dual collimated Xenon plasma plumes (+Y inward toward target, -Y rearward recoil cancel)
    const ibsFwdGeo = new THREE.ConeGeometry(0.32, 1.35, 16, 1, true);
    ibsFwdGeo.rotateX(Math.PI); // Apex at emitter, flaring inward toward target
    ibsFwdGeo.translate(0, 0.88, 0);
    const ibsForwardPlume = new THREE.Mesh(ibsFwdGeo, this.matIbsPlume);
    ibsForwardPlume.visible = false;
    root.add(ibsForwardPlume);

    const ibsRearGeo = new THREE.ConeGeometry(0.16, 0.65, 12, 1, true);
    ibsRearGeo.translate(0, -0.55, 0);
    const ibsRearPlume = new THREE.Mesh(ibsRearGeo, this.matIbsPlume);
    ibsRearPlume.visible = false;
    root.add(ibsRearPlume);

    return {
      root,
      divertFlames,
      rcsFlames,
      coilGlowMat: coilMat,
      ibsForwardPlume,
      ibsRearPlume,
      phaseOffset: index * 1.731,
    };
  }

  private rebuildDrones(count: number): void {
    for (const d of this.drones) this.ringGroup.remove(d.root);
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

    this.ringGroup.position.copy(swarm.position);
    this._quat.setFromUnitVectors(this._zAxis, swarm.normal);
    this.ringGroup.quaternion.copy(this._quat);

    const radius = config.ringRadius;
    const isHts = config.actuator === 'hts_eddy';
    const isIbs = config.actuator === 'ion_shepherd';
    const isLaser = config.actuator === 'uv_laser';

    this.apertureTorus.scale.setScalar(radius);
    this.apertureTorus.visible = showMagneticField && config.enabled && isHts;

    const fieldColor =
      isLaser
        ? '#60a5fa'
        : isIbs
          ? '#22d3ee'
          : config.disposalMode === 'solar'
            ? '#facc15'
            : config.disposalMode === 'atmosphere'
              ? '#fb923c'
              : '#38bdf8';

    this.apertureMat.color.set(fieldColor);
    this.apertureMat.opacity = 0.24 + swarm.pulseIntensity * 0.55;

    const n = this.drones.length;
    let fluxIdx = 0;
    const pulse = swarm.pulseIntensity;
    const fueled = !swarm.fuelExhausted;

    for (let i = 0; i < n; i++) {
      const d = this.drones[i];
      const angle = (i / n) * Math.PI * 2 + this.animTime * (isHts ? 0.14 : 0.05);
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      const jitterR = fueled ? Math.sin(this.animTime * 7.5 + d.phaseOffset) * 0.015 : 0;
      const jitterZ = fueled ? Math.cos(this.animTime * 6.2 + d.phaseOffset * 1.4) * 0.018 : 0;
      const rPos = radius + jitterR;

      d.root.position.set(cosA * rPos, sinA * rPos, jitterZ);
      d.root.rotation.set(0, 0, angle + Math.PI / 2);

      // Antisymmetric dipole visual cue: alternating blue/teal coils when dipole cancellation is ON!
      const coilColor =
        isHts && config.antisymmetricCoils && i % 2 === 1 ? '#2dd4bf' : fieldColor;
      d.coilGlowMat.color.set(coilColor);
      d.coilGlowMat.emissive.set(coilColor);
      d.coilGlowMat.emissiveIntensity = config.enabled ? 0.55 + pulse * 2.6 : 0.1;

      // Ion Beam Shepherd dual xenon plasma plumes
      const showIbs = isIbs && config.enabled && fueled && showMagneticField;
      d.ibsForwardPlume.visible = showIbs;
      d.ibsRearPlume.visible = showIbs;
      if (showIbs) {
        const flicker = 0.88 + 0.18 * Math.sin(this.animTime * 28 + d.phaseOffset);
        d.ibsForwardPlume.scale.set(1, flicker * (radius / 1.4), 1);
        d.ibsRearPlume.scale.set(1, flicker, 1);
      }

      // Divert & RCS flames (strictly OFF if fuelExhausted!)
      for (let j = 0; j < d.divertFlames.length; j++) {
        if (!fueled) {
          d.divertFlames[j].scale.set(0.001, 0.001, 0.001);
          continue;
        }
        const flicker = Math.sin(this.animTime * 42 + d.phaseOffset * 3 + j * 2.1);
        const burst = swarm.divertActivity > 0.05 && flicker > -0.15;
        const microHold = Math.sin(this.animTime * 29 + d.phaseOffset * 5 + j * 4.3) > 0.85;
        const mag = burst
          ? swarm.divertActivity * (0.75 + 0.5 * Math.abs(flicker))
          : microHold
            ? 0.3
            : 0.001;
        d.divertFlames[j].scale.set(0.6 + mag * 0.6, Math.max(0.01, mag * 1.45), 0.6 + mag * 0.6);
      }

      for (let j = 0; j < d.rcsFlames.length; j++) {
        if (!fueled) {
          d.rcsFlames[j].scale.set(0.001, 0.001, 0.001);
          continue;
        }
        const crackle = Math.sin(this.animTime * 58 + d.phaseOffset * 7 + j * 1.9);
        const active =
          (swarm.rcsActivity > 0.14 && crackle > 0.1) || (pulse > 0.35 && crackle > -0.1);
        const s = active ? 0.45 + swarm.rcsActivity * 0.9 + pulse * 0.45 : 0.001;
        d.rcsFlames[j].scale.set(0.5 + s * 0.4, Math.max(0.01, s), 0.5 + s * 0.4);
      }

      if (fluxIdx < 24 && isHts) {
        const base = fluxIdx * 6;
        this.fluxPositions[base] = cosA * (rPos - 0.22);
        this.fluxPositions[base + 1] = sinA * (rPos - 0.22);
        this.fluxPositions[base + 2] = jitterZ;
        const innerR = Math.max(0.1, radius * (0.35 - pulse * 0.2));
        this.fluxPositions[base + 3] = cosA * innerR;
        this.fluxPositions[base + 4] = sinA * innerR;
        this.fluxPositions[base + 5] = jitterZ;
        fluxIdx++;
      }
    }

    for (let k = fluxIdx; k < 24; k++) {
      this.fluxPositions.fill(0, k * 6, k * 6 + 6);
    }
    this.fluxLines.geometry.attributes.position.needsUpdate = true;
    (this.fluxLines.material as THREE.LineBasicMaterial).color.set(fieldColor);
    (this.fluxLines.material as THREE.LineBasicMaterial).opacity =
      showMagneticField && config.enabled && isHts ? 0.15 + pulse * 0.6 : 0;
    this.fluxLines.visible = showMagneticField && config.enabled && isHts;

    // Animated magnetic pinch/detumble waves (HTS mode)
    for (const wave of this.pulseWaves) {
      if (!showMagneticField || !config.enabled || !isHts) {
        wave.mesh.visible = false;
        continue;
      }
      wave.mesh.visible = true;
      const speed = 0.75 + pulse * 1.7;
      wave.phase = (wave.phase + dt * speed) % 1;
      wave.mat.color.set(fieldColor);

      const rad = radius * (1.0 - wave.phase * 0.82);
      const zOff = (0.5 - wave.phase) * 0.35;
      wave.mesh.position.set(0, 0, zOff);
      wave.mesh.scale.setScalar(Math.max(0.08, rad));
      wave.mat.opacity = Math.sin(wave.phase * Math.PI) * (0.14 + pulse * 0.65);
    }

    // 355 nm Pulsed UV Laser beam
    if (isLaser && config.enabled && swarm.laserTargetPos && swarm.laserBeamAlpha > 0.02) {
      this.drones[0].root.getWorldPosition(this._worldLaserStart);
      const pts = [this._worldLaserStart.clone(), swarm.laserTargetPos.clone()];
      this.laserLine.geometry.dispose();
      this.laserLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
      this.laserMat.opacity = swarm.laserBeamAlpha;
      this.laserLine.visible = true;

      this.laserFlash.position.copy(swarm.laserTargetPos);
      this.laserFlash.scale.setScalar(0.6 + swarm.laserBeamAlpha * 0.9);
      this.laserFlashMat.opacity = swarm.laserBeamAlpha * 0.9;
      this.laserFlash.visible = true;
    } else {
      this.laserLine.visible = false;
      this.laserFlash.visible = false;
    }

    // Capture net visuals
    const showNet =
      config.disposalMode === 'net' && (swarm.netOpenFactor > 0.02 || swarm.netBreachTimer > 0);
    this.netGroup.visible = showNet;

    if (showNet) {
      const netScale = Math.max(0.05, swarm.netOpenFactor) * (radius / 1.25);
      this.netGroup.position.z = 1.05 + (1 - swarm.netOpenFactor) * 0.2;

      if (swarm.netBreachTimer > 0) {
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
        this.netMat.opacity = catching ? 0.24 : 0.14;
        this.netWireMat.opacity = catching ? 0.72 : 0.48;
      }
    }
  }
}
