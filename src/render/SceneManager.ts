import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { SUN_DIRECTION, SUN_DISTANCE } from '../sim/constants';
import type { CameraMode, DisposalMode } from '../sim/types';

export class SceneManager {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly controls: OrbitControls;

  private sunGroup = new THREE.Group();
  private solarCorridorLine: THREE.Line;
  private solarCorridorArrow: THREE.ArrowHelper;
  private cameraMode: CameraMode = 'global';
  private lastFocusTarget = new THREE.Vector3(0, 0, 0);
  private desiredTarget = new THREE.Vector3(0, 0, 0);
  private transitionAlpha = 1;
  private transitionTargetPos = new THREE.Vector3(0, 10, 21);

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#05080f');

    this.camera = new THREE.PerspectiveCamera(
      44,
      window.innerWidth / window.innerHeight,
      0.1,
      450
    );
    this.camera.position.set(2.5, 9.5, 22.5);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 2.4;
    this.controls.maxDistance = 85;

    this.setupLights();
    this.setupStarfield();

    const { line, arrow } = this.setupSolarBeacon();
    this.solarCorridorLine = line;
    this.solarCorridorArrow = arrow;

    window.addEventListener('resize', this.handleResize);
  }

  private setupLights(): void {
    // Realistic orbital key sunlight
    const sunLight = new THREE.DirectionalLight('#fff8eb', 2.85);
    sunLight.position.copy(SUN_DIRECTION).multiplyScalar(60);
    this.scene.add(sunLight);

    // Subtle cool space ambient & earthshine fill so dark-side drones/debris stay legible
    const hemi = new THREE.HemisphereLight('#93c5fd', '#0f172a', 0.65);
    this.scene.add(hemi);

    const rim = new THREE.DirectionalLight('#38bdf8', 0.55);
    rim.position.set(-25, -14, -20);
    this.scene.add(rim);
  }

  private setupStarfield(): void {
    const count = 2200;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    const starPalette = [
      new THREE.Color('#f8fafc'),
      new THREE.Color('#bae6fd'),
      new THREE.Color('#fde68a'),
      new THREE.Color('#cbd5e1'),
    ];

    for (let i = 0; i < count; i++) {
      // Uniform distribution on far celestial sphere
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2 * Math.PI;
      const phi = Math.acos(2 * v - 1);
      const r = 135 + Math.random() * 85;

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const c = starPalette[i % starPalette.length];
      const brightness = 0.45 + Math.random() * 0.55;
      colors[i * 3] = c.r * brightness;
      colors[i * 3 + 1] = c.g * brightness;
      colors[i * 3 + 2] = c.b * brightness;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.42,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      sizeAttenuation: true,
      depthWrite: false,
    });

    const stars = new THREE.Points(geo, mat);
    this.scene.add(stars);
  }

  private setupSolarBeacon(): { line: THREE.Line; arrow: THREE.ArrowHelper } {
    const sunPos = SUN_DIRECTION.clone().multiplyScalar(SUN_DISTANCE);

    // Core glowing solar sphere far in the distance
    const sunCore = new THREE.Mesh(
      new THREE.SphereGeometry(2.8, 24, 24),
      new THREE.MeshBasicMaterial({ color: '#fef9c3' })
    );
    sunCore.position.copy(sunPos);
    this.sunGroup.add(sunCore);

    // Soft additive solar halo sprite via canvas radial gradient
    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = 256;
    haloCanvas.height = 256;
    const ctx = haloCanvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
    grad.addColorStop(0, 'rgba(254, 249, 195, 1)');
    grad.addColorStop(0.24, 'rgba(253, 224, 71, 0.55)');
    grad.addColorStop(0.6, 'rgba(251, 146, 60, 0.14)');
    grad.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    const haloTex = new THREE.CanvasTexture(haloCanvas);
    const haloSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: haloTex,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      })
    );
    haloSprite.position.copy(sunPos);
    haloSprite.scale.set(22, 22, 1);
    this.sunGroup.add(haloSprite);

    // Subtle directional line & vector arrow toward the Sun for Solar Ejection mode
    const linePts = [
      SUN_DIRECTION.clone().multiplyScalar(11),
      SUN_DIRECTION.clone().multiplyScalar(42),
    ];
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(linePts),
      new THREE.LineBasicMaterial({
        color: '#fde047',
        transparent: true,
        opacity: 0.35,
      })
    );
    this.sunGroup.add(line);

    const arrow = new THREE.ArrowHelper(
      SUN_DIRECTION,
      SUN_DIRECTION.clone().multiplyScalar(11.5),
      6.5,
      0xfde047,
      1.1,
      0.55
    );
    this.sunGroup.add(arrow);

    this.scene.add(this.sunGroup);
    return { line, arrow };
  }

  public setSolarGuideVisibility(mode: DisposalMode): void {
    const isSolar = mode === 'solar';
    this.solarCorridorLine.visible = isSolar;
    this.solarCorridorArrow.visible = isSolar;
  }

  public setCameraMode(
    mode: CameraMode,
    ringPos: THREE.Vector3,
    ringNormal: THREE.Vector3,
    debrisPos: THREE.Vector3 | null,
    nodePos: THREE.Vector3 | null,
    disposalMode?: DisposalMode,
    instant = false
  ): void {
    this.cameraMode = mode;
    this.transitionAlpha = instant ? 1 : 0;

    if (mode === 'global') {
      this.desiredTarget.set(0, 0, 0);
      if (disposalMode === 'solar') {
        this.transitionTargetPos.set(6.5, 13.5, 31.5);
      } else {
        this.transitionTargetPos.set(2.5, 9.5, 22.5);
      }
    } else if (mode === 'ring') {
      this.desiredTarget.copy(ringPos);
      const radialOut = ringPos.clone().normalize();
      const side = new THREE.Vector3().crossVectors(radialOut, ringNormal);
      if (side.lengthSq() < 1e-4) side.set(0, 1, 0);
      side.normalize();
      this.transitionTargetPos
        .copy(ringPos)
        .addScaledVector(radialOut, 3.3)
        .addScaledVector(side, 2.7)
        .addScaledVector(ringNormal, -2.8);
    } else if (mode === 'chase' && debrisPos) {
      this.desiredTarget.copy(debrisPos);
      const out = debrisPos.clone().normalize();
      this.transitionTargetPos
        .copy(debrisPos)
        .addScaledVector(out, 4.2)
        .add(new THREE.Vector3(0, 2.0, 2.2));
    } else if (mode === 'node') {
      const target = nodePos ?? ringPos;
      this.desiredTarget.copy(target);
      const out = target.clone().normalize();
      this.transitionTargetPos
        .copy(target)
        .addScaledVector(out, 5.2)
        .add(new THREE.Vector3(0, 2.6, 3.4));
    }

    if (instant) {
      this.camera.position.copy(this.transitionTargetPos);
      this.controls.target.copy(this.desiredTarget);
    }
    this.lastFocusTarget.copy(this.desiredTarget);
  }

  public updateCamera(
    dt: number,
    ringPos: THREE.Vector3,
    debrisPos: THREE.Vector3 | null,
    nodePos: THREE.Vector3 | null
  ): void {
    const prevDesired = this.desiredTarget.clone();

    if (this.cameraMode === 'global') {
      this.desiredTarget.set(0, 0, 0);
    } else if (this.cameraMode === 'ring') {
      this.desiredTarget.copy(ringPos);
    } else if (this.cameraMode === 'chase' && debrisPos) {
      this.desiredTarget.copy(debrisPos);
    } else if (this.cameraMode === 'node') {
      this.desiredTarget.copy(nodePos ?? ringPos);
    }

    const targetMotion = this.desiredTarget.clone().sub(prevDesired);

    // Smooth camera preset fly-to on mode switch (while co-moving with orbiting targets)
    if (this.transitionAlpha < 1) {
      if (this.cameraMode !== 'global') {
        this.transitionTargetPos.add(targetMotion);
        this.camera.position.add(targetMotion);
        this.controls.target.add(targetMotion);
      }
      this.transitionAlpha = Math.min(1, this.transitionAlpha + dt * 2.4);
      const k = 1 - Math.pow(1 - this.transitionAlpha, 3);
      this.camera.position.lerp(this.transitionTargetPos, k * 0.2 + 0.05);
      this.controls.target.lerp(this.desiredTarget, k * 0.24 + 0.06);
      this.lastFocusTarget.copy(this.controls.target);
    } else if (this.cameraMode !== 'global') {
      // Maintain user's manual OrbitControls offset while staying locked to co-orbital velocity
      const delta = this.desiredTarget.clone().sub(this.lastFocusTarget);
      this.controls.target.add(delta);
      this.camera.position.add(delta);
      this.lastFocusTarget.copy(this.desiredTarget);
    }

    this.controls.update();
  }

  public render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  private handleResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };
}
