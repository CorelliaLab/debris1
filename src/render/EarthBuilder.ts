import * as THREE from 'three';
import { R_ATMO_BURN, R_ATMO_HALO, R_PLANET, SUN_DIRECTION } from '../sim/constants';
import type { GlobeStyle } from '../sim/types';

/**
 * Deterministic 2D value noise for procedural continents and cloud cover.
 */
function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm3D(nx: number, ny: number, nz: number, octaves = 5): number {
  // Seamless spherical domain mapping via trig projection
  let value = 0;
  let amp = 0.5;
  let freq = 2.2;
  for (let o = 0; o < octaves; o++) {
    const px = nx * freq + nz * freq * 0.61;
    const py = ny * freq + nx * freq * 0.43;
    const pz = nz * freq - ny * freq * 0.57;
    const n1 = smoothNoise(px + 13.7, py + 7.3);
    const n2 = smoothNoise(pz + 29.1, px - 19.4);
    value += amp * (0.5 * (n1 + n2));
    freq *= 2.07;
    amp *= 0.5;
  }
  return value;
}

function generateEarthTextures(): {
  albedoMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  cloudMap: THREE.CanvasTexture;
} {
  const width = 1024;
  const height = 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(width, height);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(width, height);

  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = width;
  cloudCanvas.height = height;
  const cCtx = cloudCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(width, height);

  for (let y = 0; y < height; y++) {
    const v = y / (height - 1);
    const lat = (0.5 - v) * Math.PI;
    const cosLat = Math.cos(lat);
    const sinLat = Math.sin(lat);

    for (let x = 0; x < width; x++) {
      const u = x / width;
      const lon = u * Math.PI * 2;
      const nx = cosLat * Math.cos(lon);
      const ny = sinLat;
      const nz = cosLat * Math.sin(lon);

      const elev = fbm3D(nx, ny, nz, 5);
      const detail = fbm3D(nx * 2.1 + 4.0, ny * 2.1, nz * 2.1 - 3.0, 3);
      const latAbs = Math.abs(sinLat);

      const idx = (y * width + x) * 4;

      let r = 0;
      let g = 0;
      let b = 0;
      let rough = 200;

      const seaLevel = 0.515;
      const isPolarIce = latAbs > 0.86 + (detail - 0.5) * 0.08;

      if (isPolarIce) {
        r = 218;
        g = 229;
        b = 240;
        rough = 175;
      } else if (elev < seaLevel) {
        // Deep oceanic bathymetry to coastal shelf
        const depth = Math.min(1, (seaLevel - elev) / 0.24);
        const shelf = Math.pow(1 - depth, 2.6);
        r = Math.round(10 + shelf * 24);
        g = Math.round(32 + shelf * 76);
        b = Math.round(68 + shelf * 88);
        rough = 72; // Specular ocean sheen
      } else {
        // Landmasses: temperate forests, arid interiors, high mountains
        const h = Math.min(1, (elev - seaLevel) / 0.26);
        const arid = Math.max(0, 1 - Math.abs(latAbs - 0.36) * 3.8) * detail;
        if (h > 0.7) {
          // Alpine ridges
          r = 128 + h * 50;
          g = 126 + h * 50;
          b = 124 + h * 52;
        } else if (arid > 0.44) {
          // Desert / warm ochre plateau
          r = 148 + detail * 28;
          g = 124 + detail * 22;
          b = 88 + detail * 15;
        } else {
          // Deep aerospace olive/emerald vegetation
          r = 34 + h * 46;
          g = 68 + h * 40 + (1 - latAbs) * 14;
          b = 44 + h * 26;
        }
        rough = 228;
      }

      aImg.data[idx] = Math.min(255, Math.max(0, Math.round(r)));
      aImg.data[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
      aImg.data[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
      aImg.data[idx + 3] = 255;

      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;

      // Subtle atmospheric cloud swirls
      const cloudN = fbm3D(nx * 1.45 + 9.2, ny * 1.65 - 2.1, nz * 1.45 + 5.7, 4);
      const cloudAlpha = Math.max(0, Math.min(1, (cloudN - 0.54) * 4.2));
      cImg.data[idx] = 235;
      cImg.data[idx + 1] = 244;
      cImg.data[idx + 2] = 255;
      cImg.data[idx + 3] = Math.round(cloudAlpha * 145);
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  cCtx.putImageData(cImg, 0, 0);

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  const cloudMap = new THREE.CanvasTexture(cloudCanvas);
  cloudMap.colorSpace = THREE.SRGBColorSpace;

  return { albedoMap, roughnessMap, cloudMap };
}

export class EarthObject {
  public readonly group = new THREE.Group();
  private earthMesh: THREE.Mesh;
  private cloudMesh: THREE.Mesh;
  private blueprintMesh: THREE.Mesh;
  private blueprintGrid: THREE.LineSegments;
  private blueprintBand: THREE.Mesh;
  private atmosphereHalo: THREE.Mesh;
  private burnShell: THREE.Mesh;
  private burnShellWire: THREE.LineSegments;

  constructor() {
    const { albedoMap, roughnessMap, cloudMap } = generateEarthTextures();

    // 1. Realistic Earth sphere
    const earthGeo = new THREE.SphereGeometry(R_PLANET, 64, 48);
    const earthMat = new THREE.MeshStandardMaterial({
      map: albedoMap,
      roughnessMap,
      roughness: 0.92,
      metalness: 0.08,
    });
    this.earthMesh = new THREE.Mesh(earthGeo, earthMat);
    this.group.add(this.earthMesh);

    // 2. Elevated dynamic cloud sphere
    const cloudGeo = new THREE.SphereGeometry(R_PLANET + 0.06, 48, 36);
    const cloudMat = new THREE.MeshStandardMaterial({
      map: cloudMap,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      roughness: 0.9,
    });
    this.cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    this.group.add(this.cloudMesh);

    // 3. Blueprint / Sketch Glossy Blue Globe (tribute to user's attached drawing!)
    const bpMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#0ea5e9'),
      emissive: new THREE.Color('#0369a1'),
      emissiveIntensity: 0.28,
      roughness: 0.16,
      metalness: 0.1,
      clearcoat: 0.95,
      clearcoatRoughness: 0.1,
    });
    this.blueprintMesh = new THREE.Mesh(earthGeo, bpMat);
    this.blueprintMesh.visible = false;
    this.group.add(this.blueprintMesh);

    const bpWireGeo = new THREE.WireframeGeometry(new THREE.SphereGeometry(R_PLANET + 0.025, 24, 16));
    this.blueprintGrid = new THREE.LineSegments(
      bpWireGeo,
      new THREE.LineBasicMaterial({ color: '#bae6fd', transparent: true, opacity: 0.16 })
    );
    this.blueprintGrid.visible = false;
    this.group.add(this.blueprintGrid);

    // Subtle cyan equatorial reference band like the user's sketch
    const bandGeo = new THREE.TorusGeometry(R_PLANET + 0.05, 0.055, 12, 96);
    bandGeo.rotateX(Math.PI / 2);
    this.blueprintBand = new THREE.Mesh(
      bandGeo,
      new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.7 })
    );
    this.blueprintBand.visible = false;
    this.group.add(this.blueprintBand);

    // 4. Fresnel Rayleigh Atmosphere Rim Glow
    const atmoGeo = new THREE.SphereGeometry(R_ATMO_HALO, 64, 48);
    const atmoMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      uniforms: {
        uSunDir: { value: SUN_DIRECTION.clone() },
        uColor: { value: new THREE.Color('#38bdf8') },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform vec3 uColor;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float rim = pow(clamp(1.0 + dot(viewDir, vNormal), 0.0, 1.0), 3.1);
          float sunSide = smoothstep(-0.35, 0.6, dot(vNormal, uSunDir));
          float intensity = rim * (0.35 + 0.65 * sunSide);
          gl_FragColor = vec4(uColor, intensity * 0.72);
        }
      `,
    });
    this.atmosphereHalo = new THREE.Mesh(atmoGeo, atmoMat);
    this.group.add(this.atmosphereHalo);

    // 5. Atmospheric Re-Entry Thermal Interface Shell (Karman / 120 km burn-up boundary)
    const burnGeo = new THREE.SphereGeometry(R_ATMO_BURN, 40, 28);
    this.burnShell = new THREE.Mesh(
      burnGeo,
      new THREE.MeshBasicMaterial({
        color: '#f97316',
        transparent: true,
        opacity: 0.07,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.group.add(this.burnShell);

    this.burnShellWire = new THREE.LineSegments(
      new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(R_ATMO_BURN, 2)),
      new THREE.LineBasicMaterial({
        color: '#fb923c',
        transparent: true,
        opacity: 0.16,
      })
    );
    this.group.add(this.burnShellWire);
  }

  public setStyle(style: GlobeStyle): void {
    const isEarth = style === 'earth';
    this.earthMesh.visible = isEarth;
    this.cloudMesh.visible = isEarth;
    this.blueprintMesh.visible = !isEarth;
    this.blueprintGrid.visible = !isEarth;
    this.blueprintBand.visible = !isEarth;
  }

  public setAtmosphereShell(visible: boolean, emphasize: boolean): void {
    this.burnShell.visible = visible;
    this.burnShellWire.visible = visible;
    (this.burnShell.material as THREE.MeshBasicMaterial).opacity = emphasize ? 0.11 : 0.045;
    (this.burnShellWire.material as THREE.LineBasicMaterial).opacity = emphasize ? 0.24 : 0.09;
  }

  public update(dt: number): void {
    this.earthMesh.rotation.y += dt * 0.025;
    this.cloudMesh.rotation.y += dt * 0.036;
  }
}
