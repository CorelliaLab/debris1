import * as THREE from 'three';
import { sampleNominalOrbit, sampleOsculatingOrbit } from '../sim/orbitalMath';
import type {
  DebrisParticle,
  IntersectionNode,
  TrajectoryConfig,
  VisualConfig,
} from '../sim/types';

const MAX_INSTANCES = 512;

export class DebrisRenderer {
  public readonly group = new THREE.Group();

  private instancedMesh: THREE.InstancedMesh;
  private nominalOrbitGroup = new THREE.Group();
  private osculatingLine: THREE.Line;
  private osculatingMat: THREE.LineBasicMaterial;
  private velocityArrowsGroup = new THREE.Group();
  private velocityArrows: THREE.ArrowHelper[] = [];
  private trailGroup = new THREE.Group();
  private trailLines: THREE.Line[] = [];
  private intersectionGroup = new THREE.Group();
  private intersectionMarkers: THREE.Group[] = [];

  private _dummy = new THREE.Object3D();
  private _color = new THREE.Color();
  private _cMag = new THREE.Color('#dce6f2');
  private _cNonMag = new THREE.Color('#6b5a52');
  private _cPulse = new THREE.Color('#38bdf8');
  private _cBurn = new THREE.Color('#ff6a1a');
  private _cHotWhite = new THREE.Color('#fff4d6');
  private _cCaught = new THREE.Color('#34d399');
  private _cEscaped = new THREE.Color('#fde047');
  private _cImpact = new THREE.Color('#ef4444');
  private _tmpDir = new THREE.Vector3();

  private lastTrajSignature = '';
  private animTime = 0;

  constructor() {
    // Slightly irregular metallic aerospace fragment geometry
    const geo = new THREE.DodecahedronGeometry(1, 0);
    const posAttr = geo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      // Slight faceted anisotropy so debris looks like metallic hull fragments, not plain marbles
      posAttr.setXYZ(i, vx * 1.18, vy * 0.78, vz * 0.94);
    }
    geo.computeVertexNormals();

    // Base color MUST be white (#ffffff) so InstancedMesh per-instance colors multiply cleanly
    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      metalness: 0.78,
      roughness: 0.28,
    });

    this.instancedMesh = new THREE.InstancedMesh(geo, mat, MAX_INSTANCES);
    this.instancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.instancedMesh.count = 0;
    this.instancedMesh.frustumCulled = false;
    this.group.add(this.instancedMesh);

    this.group.add(this.nominalOrbitGroup);

    // Live osculating orbit preview line (shows real-time perigee collapse or hyperbolic escape!)
    const oscGeo = new THREE.BufferGeometry();
    this.osculatingMat = new THREE.LineBasicMaterial({
      color: '#e2e8f0',
      transparent: true,
      opacity: 0.78,
    });
    this.osculatingLine = new THREE.Line(oscGeo, this.osculatingMat);
    this.osculatingLine.frustumCulled = false;
    this.group.add(this.osculatingLine);

    this.group.add(this.velocityArrowsGroup);
    this.group.add(this.trailGroup);
    this.group.add(this.intersectionGroup);

    // Pre-allocate up to 4 crisp red velocity arrows (one per trajectory centroid, matching user sketch)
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

    // Pre-allocate up to 48 trail ribbons for single pieces, burn-up streaks, and solar escapees
    for (let i = 0; i < 48; i++) {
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
        opacity: 0.34,
      });
      const line = new THREE.Line(geo, mat);
      this.nominalOrbitGroup.add(line);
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

    const inner = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.012, 8, 32),
      new THREE.MeshBasicMaterial({
        color: '#fef08a',
        transparent: true,
        opacity: 0.7,
        blending: THREE.AdditiveBlending,
      })
    );
    inner.rotation.x = Math.PI / 2;
    g.add(inner);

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
    intersections: IntersectionNode[],
    activeTrajectoryId: string | null,
    visuals: VisualConfig
  ): void {
    this.animTime += dt;

    // 1. Rebuild nominal reference orbit lines only when orbital elements change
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

    // 2. Update instanced metallic debris particles
    let instIdx = 0;
    const centroidPos = new Map<string, THREE.Vector3>();
    const centroidVel = new Map<string, THREE.Vector3>();
    const centroidCount = new Map<string, number>();

    for (const p of particles) {
      if (p.state === 'burned_up') continue;
      if (instIdx >= MAX_INSTANCES) break;

      this._dummy.position.copy(p.position);
      this._dummy.quaternion.setFromAxisAngle(p.spinAxis, p.spinAngle);

      const scaleFactor = p.state === 'ground_impact' ? p.scale * 1.1 : p.scale;
      this._dummy.scale.setScalar(scaleFactor);
      this._dummy.updateMatrix();
      this.instancedMesh.setMatrixAt(instIdx, this._dummy.matrix);

      // Compute material tint based on physical state
      if (p.state === 'captured') {
        this._color.copy(this._cCaught);
      } else if (p.state === 'ground_impact') {
        this._color.copy(this._cImpact);
      } else if (p.state === 'escaped_solar') {
        this._color.copy(this._cEscaped);
      } else if (p.state === 'burning' || p.heat > 0.05) {
        const h = Math.min(1, p.heat);
        this._color.copy(this._cBurn).lerp(this._cHotWhite, Math.max(0, h - 0.35) * 1.3);
      } else {
        this._color.copy(p.isMagnetic ? this._cMag : this._cNonMag);
        if (p.pulseGlow > 0.01) {
          this._color.lerp(this._cPulse, Math.min(1, p.pulseGlow * 0.85));
        }
      }

      this.instancedMesh.setColorAt(instIdx, this._color);
      instIdx++;

      // Track per-trajectory centroid for velocity arrow & osculating orbit preview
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

    this.instancedMesh.count = instIdx;
    this.instancedMesh.instanceMatrix.needsUpdate = true;
    if (this.instancedMesh.instanceColor) {
      this.instancedMesh.instanceColor.needsUpdate = true;
    }

    // 3. Update crisp red tangent velocity vector arrows (matching the user's sketch!)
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
          arrow.setLength(arrowLen, Math.min(0.55, arrowLen * 0.28), 0.22);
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

    // 4. Update live osculating orbit preview for the active trajectory's magnetic debris
    let oscCandidate: DebrisParticle | null = null;
    for (const p of particles) {
      if (
        (p.state === 'orbiting' || p.state === 'burning' || p.state === 'escaped_solar') &&
        p.isMagnetic &&
        (!activeTrajectoryId || p.trajectoryId === activeTrajectoryId)
      ) {
        oscCandidate = p;
        break;
      }
    }
    if (!oscCandidate) {
      oscCandidate = particles.find((p) => p.state === 'orbiting' || p.state === 'escaped_solar') ?? null;
    }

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

    // 5. Update particle streak trails (single debris, re-entry burn streaks, solar escape tails)
    let trailIdx = 0;
    if (visuals.showTrails) {
      for (const p of particles) {
        if (trailIdx >= this.trailLines.length) break;
        if (
          p.trail.length < 3 ||
          p.state === 'captured' ||
          p.state === 'burned_up' ||
          p.state === 'ground_impact'
        ) {
          continue;
        }
        const line = this.trailLines[trailIdx];
        line.geometry.dispose();
        line.geometry = new THREE.BufferGeometry().setFromPoints(p.trail);
        const mat = line.material as THREE.LineBasicMaterial;
        if (p.state === 'burning' || p.heat > 0.1) {
          mat.color.set('#fb923c');
          mat.opacity = 0.88;
        } else if (p.state === 'escaped_solar') {
          mat.color.set('#fde047');
          mat.opacity = 0.82;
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

    // 6. Update detected Shared Orbital Intersection Node reticles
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
        marker.rotation.x = Math.sin(this.animTime * 0.7) * 0.4;
      } else {
        marker.visible = false;
      }
    }
  }
}
