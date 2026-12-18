import * as THREE from 'three';
import { MATERIAL_SPECS } from '../sim/constants';
import { sampleNominalOrbit, sampleOsculatingOrbit } from '../sim/orbitalMath';
import type {
  DebrisParticle,
  IntersectionNode,
  SwarmRuntimeState,
  TrajectoryConfig,
  VisualConfig,
} from '../sim/types';

const MAX_INSTANCES = 512;

export class DebrisRenderer {
  public readonly group = new THREE.Group();

  private instancedMesh: THREE.InstancedMesh;
  private stageGroup = new THREE.Group();
  private stageBodyMat: THREE.MeshStandardMaterial;
  private stageSpinArrow: THREE.ArrowHelper;

  private nominalOrbitGroup = new THREE.Group();
  private osculatingLine: THREE.Line;
  private osculatingMat: THREE.LineBasicMaterial;
  private swarmOrbitLine: THREE.Line;
  private swarmOrbitMat: THREE.LineBasicMaterial;

  private velocityArrowsGroup = new THREE.Group();
  private velocityArrows: THREE.ArrowHelper[] = [];
  private trailGroup = new THREE.Group();
  private trailLines: THREE.Line[] = [];
  private intersectionGroup = new THREE.Group();
  private intersectionMarkers: THREE.Group[] = [];

  private _dummy = new THREE.Object3D();
  private _color = new THREE.Color();
  private _cPulse = new THREE.Color('#38bdf8');
  private _cBurn = new THREE.Color('#ff6a1a');
  private _cHotWhite = new THREE.Color('#fff4d6');
  private _cCaught = new THREE.Color('#34d399');
  private _cSpoua = new THREE.Color('#2dd4bf');
  private _cEscaped = new THREE.Color('#fde047');
  private _cImpact = new THREE.Color('#ef4444');
  private _cShrapnel = new THREE.Color('#fb7185');
  private _tmpDir = new THREE.Vector3();

  private lastTrajSignature = '';
  private animTime = 0;

  constructor() {
    // 1. Instanced metallic/composite debris fragments
    const geo = new THREE.DodecahedronGeometry(1, 0);
    const posAttr = geo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      posAttr.setXYZ(i, posAttr.getX(i) * 1.18, posAttr.getY(i) * 0.78, posAttr.getZ(i) * 0.94);
    }
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      metalness: 0.76,
      roughness: 0.3,
    });
    this.instancedMesh = new THREE.InstancedMesh(geo, mat, MAX_INSTANCES);
    this.instancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.instancedMesh.count = 0;
    this.instancedMesh.frustumCulled = false;
    this.group.add(this.instancedMesh);

    // 2. High-craft 3D Tumbling Upper Stage (Ariane-4 H10 / Zenit-2 SL-16 model)
    this.stageBodyMat = new THREE.MeshStandardMaterial({
      color: '#dbe5f1',
      metalness: 0.82,
      roughness: 0.28,
    });
    this.buildRocketStageMesh();
    this.stageGroup.visible = false;
    this.group.add(this.stageGroup);

    // Live 6-DOF angular velocity vector arrow (omega) for the tumbling upper stage!
    this.stageSpinArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(),
      1.6,
      0xfacc15,
      0.34,
      0.16
    );
    this.stageSpinArrow.visible = false;
    this.group.add(this.stageSpinArrow);

    this.group.add(this.nominalOrbitGroup);

    // Live osculating orbit preview line for lead target
    this.osculatingMat = new THREE.LineBasicMaterial({
      color: '#e2e8f0',
      transparent: true,
      opacity: 0.78,
    });
    this.osculatingLine = new THREE.Line(new THREE.BufferGeometry(), this.osculatingMat);
    this.osculatingLine.frustumCulled = false;
    this.group.add(this.osculatingLine);

    // Live osculating orbit line for the free-falling drone swarm (visibly shows J2 drift shell!)
    this.swarmOrbitMat = new THREE.LineBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.45,
    });
    this.swarmOrbitLine = new THREE.Line(new THREE.BufferGeometry(), this.swarmOrbitMat);
    this.swarmOrbitLine.frustumCulled = false;
    this.group.add(this.swarmOrbitLine);

    this.group.add(this.velocityArrowsGroup);
    this.group.add(this.trailGroup);
    this.group.add(this.intersectionGroup);

    for (let i = 0; i < 4; i++) {
      const arrow = new THREE.ArrowHelper(
        new THREE.Vector3(1, 0, 0),
        new THREE.Vector3(),
        2.0,
        0xef4444,
        0.46,
        0.24
      );
      arrow.visible = false;
      this.velocityArrows.push(arrow);
      this.velocityArrowsGroup.add(arrow);
    }

    for (let i = 0; i < 56; i++) {
      const line = new THREE.Line(
        new THREE.BufferGeometry(),
        new THREE.LineBasicMaterial({
          color: '#7dd3fc',
          transparent: true,
          opacity: 0.55,
        })
      );
      line.visible = false;
      line.frustumCulled = false;
      this.trailLines.push(line);
      this.trailGroup.add(line);
    }
  }

  private buildRocketStageMesh(): void {
    const matDark = new THREE.MeshStandardMaterial({
      color: '#273142',
      metalness: 0.75,
      roughness: 0.36,
    });
    const matGold = new THREE.MeshStandardMaterial({
      color: '#d99b26',
      metalness: 0.88,
      roughness: 0.3,
    });
    const matNozzle = new THREE.MeshStandardMaterial({
      color: '#475569',
      metalness: 0.85,
      roughness: 0.28,
      side: THREE.DoubleSide,
    });

    // Main aluminum cryogenic propellant tank
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.05, 20), this.stageBodyMat);
    this.stageGroup.add(tank);

    // Forward payload adapter cone & gold foil avionics ring
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.24, 16), matGold);
    collar.position.y = 0.64;
    this.stageGroup.add(collar);

    const payloadRing = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.03, 10, 24), matDark);
    payloadRing.rotation.x = Math.PI / 2;
    payloadRing.position.y = 0.77;
    this.stageGroup.add(payloadRing);

    // Aft thrust frame + bell nozzle
    const aftFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.26, 0.16, 16), matDark);
    aftFrame.position.y = -0.58;
    this.stageGroup.add(aftFrame);

    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.38, 16, 1, true), matNozzle);
    nozzle.position.y = -0.82;
    this.stageGroup.add(nozzle);

    // High-contrast orange/dark orientation stripe so tumble rotation is unmistakably clear!
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.12, 0.08),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.4, roughness: 0.4 })
    );
    stripe.position.set(0, 0.15, 0);
    this.stageGroup.add(stripe);

    // Asymmetric damaged solar/antenna stub for clear 3D spin cue
    const stub = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.22), matDark);
    stub.position.set(0.42, 0.42, 0);
    stub.rotation.z = 0.25;
    this.stageGroup.add(stub);
  }

  private rebuildNominalOrbits(trajectories: TrajectoryConfig[]): void {
    while (this.nominalOrbitGroup.children.length > 0) {
      const child = this.nominalOrbitGroup.children[0] as THREE.Line;
      child.geometry.dispose();
      (child.material as THREE.Material).dispose();
      this.nominalOrbitGroup.remove(child);
    }

    for (const traj of trajectories) {
      const pts = sampleNominalOrbit(traj, 160);
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: traj.color,
        transparent: true,
        opacity: 0.3,
      });
      this.nominalOrbitGroup.add(new THREE.Line(geo, mat));
    }
  }

  private createIntersectionReticle(): THREE.Group {
    const g = new THREE.Group();
    const outer = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.018, 10, 40),
      new THREE.MeshBasicMaterial({
        color: '#fbbf24',
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
      })
    );
    g.add(outer);
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.09, 0),
      new THREE.MeshBasicMaterial({ color: '#fef08a' })
    );
    g.add(core);
    return g;
  }

  public update(
    dt: number,
    trajectories: TrajectoryConfig[],
    particles: DebrisParticle[],
    swarm: SwarmRuntimeState,
    intersections: IntersectionNode[],
    visuals: VisualConfig
  ): void {
    this.animTime += dt;

    const sig = trajectories
      .map(
        (t) =>
          `${t.id}:${t.altitudeKm}:${t.eccentricity}:${t.inclinationDeg}:${t.raanDeg}:${t.argPeriapsisDeg}:${t.color}`
      )
      .join('|');
    if (sig !== this.lastTrajSignature) {
      this.lastTrajSignature = sig;
      this.rebuildNominalOrbits(trajectories);
    }
    this.nominalOrbitGroup.visible = visuals.showOrbitLines;

    let instIdx = 0;
    let stageRendered = false;
    const centroidPos = new Map<string, THREE.Vector3>();
    const centroidVel = new Map<string, THREE.Vector3>();
    const centroidCount = new Map<string, number>();

    for (const p of particles) {
      if (p.state === 'burned_up') continue;

      // Render dedicated 3D rocket stage mesh with live 6-DOF quaternion & yellow omega spin vector
      if (p.isStage && !stageRendered) {
        stageRendered = true;
        this.stageGroup.visible = true;
        this.stageGroup.position.copy(p.position);
        this.stageGroup.quaternion.copy(p.quaternion);
        this.stageGroup.scale.setScalar(p.scale * 1.45);

        const matSpec = MATERIAL_SPECS[p.material];
        if (p.state === 'burning' || p.heat > 0.15) {
          this.stageBodyMat.color.copy(this._cBurn).lerp(this._cHotWhite, Math.min(1, p.heat));
          this.stageBodyMat.emissive.set('#ea580c');
          this.stageBodyMat.emissiveIntensity = Math.min(1.5, p.heat * 1.2);
        } else if (p.state === 'captured') {
          this.stageBodyMat.color.set('#a7f3d0');
          this.stageBodyMat.emissive.set('#059669');
          this.stageBodyMat.emissiveIntensity = 0.25;
        } else {
          this.stageBodyMat.color.set(matSpec.colorHex);
          this.stageBodyMat.emissive.set('#38bdf8');
          this.stageBodyMat.emissiveIntensity = p.pulseGlow * 0.55;
        }

        const wMag = p.omega.length();
        const wDegS = THREE.MathUtils.radToDeg(wMag);
        if (wDegS > 0.4 && (p.state === 'orbiting' || p.state === 'captured')) {
          this._tmpDir.copy(p.omega).divideScalar(wMag);
          this.stageSpinArrow.position.copy(p.position);
          this.stageSpinArrow.setDirection(this._tmpDir);
          const spinLen = THREE.MathUtils.clamp(0.45 + (wDegS / 15) * 1.5, 0.45, 2.2);
          this.stageSpinArrow.setLength(spinLen, 0.3, 0.14);
          this.stageSpinArrow.visible = true;
        } else {
          this.stageSpinArrow.visible = false;
        }
      } else {
        if (instIdx < MAX_INSTANCES) {
          this._dummy.position.copy(p.position);
          this._dummy.quaternion.copy(p.quaternion);
          this._dummy.scale.setScalar(p.scale);
          this._dummy.updateMatrix();
          this.instancedMesh.setMatrixAt(instIdx, this._dummy.matrix);

          const matSpec = MATERIAL_SPECS[p.material];
          if (p.state === 'captured') {
            this._color.copy(this._cCaught);
          } else if (p.state === 'spoua_splash') {
            this._color.copy(this._cSpoua);
          } else if (p.state === 'ground_impact') {
            this._color.copy(this._cImpact);
          } else if (p.state === 'escaped_solar') {
            this._color.copy(this._cEscaped);
          } else if (p.state === 'burning' || p.heat > 0.15) {
            this._color.copy(this._cBurn).lerp(this._cHotWhite, Math.max(0, p.heat - 0.3));
          } else if (p.isSecondaryFragment) {
            this._color.copy(this._cShrapnel);
          } else {
            this._color.set(matSpec.colorHex);
            if (p.pulseGlow > 0.02) {
              this._color.lerp(this._cPulse, Math.min(1, p.pulseGlow * 0.85));
            }
          }

          this.instancedMesh.setColorAt(instIdx, this._color);
          instIdx++;
        }
      }

      if (p.state === 'orbiting' || p.state === 'burning') {
        const prevP = centroidPos.get(p.trajectoryId);
        if (prevP) {
          prevP.add(p.position);
          centroidVel.get(p.trajectoryId)!.add(p.velocity);
          centroidCount.set(p.trajectoryId, centroidCount.get(p.trajectoryId)! + 1);
        } else {
          centroidPos.set(p.trajectoryId, p.position.clone());
          centroidVel.set(p.trajectoryId, p.velocity.clone());
          centroidCount.set(p.trajectoryId, 1);
        }
      }
    }

    if (!stageRendered) {
      this.stageGroup.visible = false;
      this.stageSpinArrow.visible = false;
    }

    this.instancedMesh.count = instIdx;
    this.instancedMesh.instanceMatrix.needsUpdate = true;
    if (this.instancedMesh.instanceColor) {
      this.instancedMesh.instanceColor.needsUpdate = true;
    }

    // Velocity arrows
    let arrowIdx = 0;
    for (const traj of trajectories) {
      const arrow = this.velocityArrows[arrowIdx];
      if (!arrow) break;
      const cnt = centroidCount.get(traj.id) ?? 0;
      if (visuals.showVelocityVectors && cnt > 0) {
        const pos = centroidPos.get(traj.id)!.clone().divideScalar(cnt);
        const vel = centroidVel.get(traj.id)!.clone().divideScalar(cnt);
        const speed = vel.length();
        if (speed > 0.05) {
          this._tmpDir.copy(vel).divideScalar(speed);
          arrow.position.copy(pos);
          arrow.setDirection(this._tmpDir);
          const arrowLen = THREE.MathUtils.clamp(speed * 0.36, 0.9, 4.2);
          arrow.setLength(arrowLen, Math.min(0.52, arrowLen * 0.28), 0.21);
          arrow.visible = true;
        } else {
          arrow.visible = false;
        }
      } else {
        arrow.visible = false;
      }
      arrowIdx++;
    }
    for (let k = arrowIdx; k < this.velocityArrows.length; k++) {
      this.velocityArrows[k].visible = false;
    }

    // Live osculating orbit preview for lead debris
    const oscCandidate =
      particles.find(
        (p) =>
          (p.state === 'orbiting' || p.state === 'burning' || p.state === 'escaped_solar') &&
          (!swarm.activeTrajectoryId || p.trajectoryId === swarm.activeTrajectoryId)
      ) ?? particles.find((p) => p.state === 'orbiting' || p.state === 'escaped_solar');

    if (visuals.showOrbitLines && oscCandidate) {
      const osc = sampleOsculatingOrbit(oscCandidate.position, oscCandidate.velocity, 130);
      if (osc.points.length > 2) {
        this.osculatingLine.geometry.dispose();
        this.osculatingLine.geometry = new THREE.BufferGeometry().setFromPoints(osc.points);
        if (osc.isHyperbolic) {
          this.osculatingMat.color.set('#fde047');
          this.osculatingMat.opacity = 0.92;
        } else if (osc.periapsis < 5.65) {
          this.osculatingMat.color.set('#fb923c');
          this.osculatingMat.opacity = 0.85;
        } else {
          this.osculatingMat.color.set('#e2e8f0');
          this.osculatingMat.opacity = 0.65;
        }
        this.osculatingLine.visible = true;
      } else {
        this.osculatingLine.visible = false;
      }
    } else {
      this.osculatingLine.visible = false;
    }

    // Live osculating orbit for the free-falling drone swarm (clearly shows J2 drift orbit!)
    if (visuals.showOrbitLines && swarm.velocity.lengthSq() > 0.5) {
      const swOsc = sampleOsculatingOrbit(swarm.position, swarm.velocity, 110);
      if (swOsc.points.length > 2) {
        this.swarmOrbitLine.geometry.dispose();
        this.swarmOrbitLine.geometry = new THREE.BufferGeometry().setFromPoints(swOsc.points);
        this.swarmOrbitLine.visible = true;
      } else {
        this.swarmOrbitLine.visible = false;
      }
    } else {
      this.swarmOrbitLine.visible = false;
    }

    // Trails
    let trailIdx = 0;
    if (visuals.showTrails) {
      for (const p of particles) {
        if (trailIdx >= this.trailLines.length) break;
        if (
          p.trail.length < 3 ||
          p.state === 'captured' ||
          p.state === 'burned_up' ||
          p.state === 'ground_impact' ||
          p.state === 'spoua_splash'
        ) {
          continue;
        }
        const line = this.trailLines[trailIdx];
        line.geometry.dispose();
        line.geometry = new THREE.BufferGeometry().setFromPoints(p.trail);
        const mat = line.material as THREE.LineBasicMaterial;
        if (p.state === 'burning' || p.heat > 0.15) {
          mat.color.set('#fb923c');
          mat.opacity = 0.88;
        } else if (p.isSecondaryFragment) {
          mat.color.set('#fb7185');
          mat.opacity = 0.7;
        } else if (p.state === 'escaped_solar') {
          mat.color.set('#fde047');
          mat.opacity = 0.85;
        } else {
          mat.color.set('#7dd3fc');
          mat.opacity = 0.42;
        }
        line.visible = true;
        trailIdx++;
      }
    }
    for (let k = trailIdx; k < this.trailLines.length; k++) {
      this.trailLines[k].visible = false;
    }

    // Intersection reticles
    while (this.intersectionMarkers.length < intersections.length) {
      const m = this.createIntersectionReticle();
      this.intersectionMarkers.push(m);
      this.intersectionGroup.add(m);
    }
    for (let i = 0; i < this.intersectionMarkers.length; i++) {
      const marker = this.intersectionMarkers[i];
      if (i < intersections.length) {
        marker.visible = true;
        marker.position.copy(intersections[i].position);
        marker.rotation.y = this.animTime * 0.9;
      } else {
        marker.visible = false;
      }
    }
  }
}
